import { randomUUID } from "node:crypto";
import type { PluginHandlerContext, PluginTurnOutcome } from "@getpaseo/plugin/server";
import { execCommand } from "@getpaseo/plugin/server";
import type { PaseoAgentSendOptions as SendMessageOptions } from "@getpaseo/client";
import {
  DEFAULT_MAX_NUDGES,
  GOAL_ITEM_KIND,
  GOAL_ITEM_VERSION,
  MAX_CONSECUTIVE_FAILURES,
  type Goal,
  type GoalItemData,
  type ScheduleSpec,
} from "../shared/goal";
import { latestOutputText } from "./inspect";
import { buildContinueMessage, buildGoalInstructions, buildScheduledPrompt } from "./messages";
import { getGoal, listGoals, putGoal, removeGoal } from "./state";
import type { PluginSettings } from "@getpaseo/plugin/server";
import { z } from "zod";
import type { goalSettingsSchema } from "../shared/settings";

const LOG_PREFIX = "[goal-command]";
const OBJECTIVE_LIMIT = 4000;

let settingsHandle: PluginSettings<typeof goalSettingsSchema> | null = null;

/** Called once from index.server.ts after registerSettings. */
let settingsSnapshot: z.infer<typeof goalSettingsSchema> | null = null;

export function initEngine(settings: PluginSettings<typeof goalSettingsSchema>): void {
  settingsHandle = settings;
  settings.subscribe((state) => {
    if (state.status === "ready") {
      settingsSnapshot = state.values;
    }
  });
  void settings.read().then((state) => {
    if (state.status === "ready") {
      settingsSnapshot = state.values;
    }
  });
}


type Paseo = PluginHandlerContext["paseo"];

export async function appendGoalItem(paseo: Paseo, agentId: string, data: GoalItemData): Promise<void> {
  try {
    await paseo.agents.ref(agentId).timeline.append({
      type: "plugin",
      id: randomUUID(),
      kind: GOAL_ITEM_KIND,
      version: GOAL_ITEM_VERSION,
      data: JSON.parse(JSON.stringify(data)),
    });
  } catch (error) {
    console.error(`${LOG_PREFIX} timeline append failed: ${String(error)}`);
  }
}

async function sendToAgent(paseo: Paseo, agentId: string, text: string, options?: SendMessageOptions): Promise<boolean> {
  try {
    await paseo.agents.ref(agentId).send(text, { activeTurnBehavior: "steer", ...options });
    return true;
  } catch (error) {
    console.error(`${LOG_PREFIX} send failed agent=${agentId}: ${String(error)}`);
    return false;
  }
}

/**
 * Kickoff send: the user's verbatim text is the message body; the full goal
 * instructions always travel as a text/plain attachment (the agent input —
 * attachments render no bubble UI). `instructionsDisplay` only controls how
 * the timeline transformer renders the row, never what is sent. The send
 * carries `messageId: goal-kickoff:<agentId>` so the transformer matches the
 * row synchronously, without any client-side index.
 */
async function sendKickoff(paseo: Paseo, agentId: string, goal: Goal, sourceText: string): Promise<boolean> {
  const instructions = buildGoalInstructions(goal);
  const messageId = `goal-kickoff:${agentId}:${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  try {
    await paseo.agents.ref(agentId).send(sourceText, {
      activeTurnBehavior: "steer",
      messageId,
      attachments: [
        {
          type: "text",
          mimeType: "text/plain",
          text: instructions,
          title: "Goal instructions",
          contextKind: "chat_history",
        },
      ],
    });
    return true;
  } catch (error) {
    console.error(
      `${LOG_PREFIX} attachment send rejected agent=${agentId}: ${String(error)}; falling back to plain message`,
    );
    return sendToAgent(paseo, agentId, sourceText, { messageId });
  }
}

export interface SetGoalInput {
  agentId: string;
  agentTitle?: string;
  objective: string;
  maxNudges?: number;
  /** Verbatim user input including the `/goal` prefix. */
  sourceText: string;
  /** Tool-originated goals skip the kickoff user message — the agent is already mid-turn with context. */
  skipKickoff?: boolean;
}

export async function setGoal(paseo: Paseo, input: SetGoalInput): Promise<Goal | null> {
  const objective = input.objective.trim().slice(0, OBJECTIVE_LIMIT);
  if (objective.length === 0) {
    await appendGoalItem(paseo, input.agentId, {
      phase: "notice",
      reason: "用法：/goal <目标描述> · usage: /goal <objective>",
    });
    return null;
  }
  const now = new Date().toISOString();
  const previous = await getGoal(input.agentId);
  const goal: Goal = {
    agentId: input.agentId,
    ...(input.agentTitle?.trim() ? { agentTitle: input.agentTitle.trim().slice(0, 120) } : {}),
    objective,
    status: "active",
    createdAt: previous?.createdAt ?? now,
    updatedAt: now,
    nudges: 0,
    maxNudges: input.maxNudges ?? settingsSnapshot?.defaultMaxNudges ?? DEFAULT_MAX_NUDGES,
    consecutiveFailures: 0,
    ...(input.sourceText ? { kickoffText: input.sourceText } : {}),
  };
  await putGoal(goal);
  await appendGoalItem(paseo, goal.agentId, {
    phase: "set",
    objective,
    status: "active",
    nudges: 0,
    maxNudges: goal.maxNudges,
  });
  const sent = input.skipKickoff
    ? true
    : await sendKickoff(paseo, goal.agentId, goal, input.sourceText);
  if (!sent) {
    await appendGoalItem(paseo, goal.agentId, {
      phase: "notice",
      reason:
        "目标已保存，但启动消息发送失败；可执行 /goal resume 重试。 · Goal saved, but the kickoff message failed; run /goal resume to retry.",
    });
  }
  console.log(`${LOG_PREFIX} goal set agent=${goal.agentId} maxNudges=${goal.maxNudges}`);
  return goal;
}

export async function showStatus(paseo: Paseo, agentId: string): Promise<Goal | null> {
  const goal = await getGoal(agentId);
  if (!goal) {
    await appendGoalItem(paseo, agentId, {
      phase: "notice",
      reason: "当前 agent 没有目标。 · No goal for this agent.",
    });
    return null;
  }
  await appendGoalItem(paseo, agentId, {
    phase: "status",
    objective: goal.objective,
    status: goal.status,
    nudges: goal.nudges,
    maxNudges: goal.maxNudges,
    reason: goal.blockedReason ?? goal.pausedReason,
  });
  return goal;
}

export async function clearGoal(paseo: Paseo, agentId: string): Promise<Goal | null> {
  const previous = await removeGoal(agentId);
  if (!previous) {
    await appendGoalItem(paseo, agentId, {
      phase: "notice",
      reason: "没有可清除的目标。 · No goal to clear.",
    });
    return null;
  }
  await appendGoalItem(paseo, agentId, {
    phase: "cleared",
    objective: previous.objective,
    status: previous.status,
  });
  console.log(`${LOG_PREFIX} goal cleared agent=${agentId}`);
  return previous;
}

export async function pauseGoal(paseo: Paseo, agentId: string): Promise<Goal | null> {
  const goal = await getGoal(agentId);
  if (!goal) {
    await appendGoalItem(paseo, agentId, {
      phase: "notice",
      reason: "当前 agent 没有目标。 · No goal for this agent.",
    });
    return null;
  }
  if (goal.status !== "active") {
    await appendGoalItem(paseo, agentId, {
      phase: "notice",
      reason: `目标当前状态为 ${goal.status}，无需暂停。 · Goal is already ${goal.status}.`,
    });
    return goal;
  }
  const updated: Goal = {
    ...goal,
    status: "paused",
    pausedReason: "manual",
    updatedAt: new Date().toISOString(),
  };
  await putGoal(updated);
  await appendGoalItem(paseo, agentId, {
    phase: "paused",
    objective: goal.objective,
    reason: "手动暂停 · paused manually",
  });
  console.log(`${LOG_PREFIX} goal paused agent=${agentId}`);
  return updated;
}

export async function resumeGoal(paseo: Paseo, agentId: string): Promise<Goal | null> {
  const goal = await getGoal(agentId);
  if (!goal) {
    await appendGoalItem(paseo, agentId, {
      phase: "notice",
      reason: "当前 agent 没有目标。 · No goal for this agent.",
    });
    return null;
  }
  if (goal.status === "active") {
    await appendGoalItem(paseo, agentId, {
      phase: "notice",
      reason: "目标已在进行中。 · Goal is already active.",
    });
    return goal;
  }
  const nudges = goal.maxNudges === 0 ? goal.nudges + 1 : Math.min(goal.nudges + 1, goal.maxNudges);
  const updated: Goal = {
    ...goal,
    status: "active",
    nudges,
    pausedReason: undefined,
    consecutiveFailures: 0,
    updatedAt: new Date().toISOString(),
  };
  delete (updated as { completedAt?: string }).completedAt;
  await putGoal(updated);
  await appendGoalItem(paseo, agentId, {
    phase: "resumed",
    objective: updated.objective,
    nudges: updated.nudges,
    maxNudges: updated.maxNudges,
  });
  await sendToAgent(paseo, agentId, "", nudgeOptions(agentId, updated.nudges, buildContinueMessage(updated, updated.nudges)));
  console.log(`${LOG_PREFIX} goal resumed agent=${agentId}`);
  return updated;
}

function nudgeOptions(agentId: string, n: number, text: string) {
  return {
    messageId: `goal-nudge:${agentId}:${n}:${Math.random().toString(36).slice(2, 8)}`,
    attachments: [
      {
        type: "text" as const,
        mimeType: "text/plain" as const,
        text,
        title: "Goal auto-continue",
        contextKind: "chat_history",
      },
    ],
  };
}

export async function listAllGoals(): Promise<Goal[]> {
  return listGoals();
}

export async function updateGoal(
  paseo: Paseo,
  agentId: string,
  rawObjective: string,
  rawMaxNudges?: number,
): Promise<Goal | null> {
  const objective = rawObjective.trim().slice(0, OBJECTIVE_LIMIT);
  if (objective.length === 0) {
    await appendGoalItem(paseo, agentId, {
      phase: "notice",
      reason: "目标不能为空。 · Objective must not be empty.",
    });
    return null;
  }
  const goal = await getGoal(agentId);
  if (!goal) {
    await appendGoalItem(paseo, agentId, {
      phase: "notice",
      reason: "当前 agent 没有目标。 · No goal for this agent.",
    });
    return null;
  }
  const maxNudges =
    rawMaxNudges !== undefined && Number.isInteger(rawMaxNudges) && rawMaxNudges >= 0
      ? rawMaxNudges
      : goal.maxNudges;
  if (objective === goal.objective && maxNudges === goal.maxNudges) {
    return goal;
  }
  const updated: Goal = { ...goal, objective, maxNudges, updatedAt: new Date().toISOString() };
  await putGoal(updated);
  const changes: string[] = [];
  if (objective !== goal.objective) {
    changes.push("目标已更新 · objective updated");
  }
  if (maxNudges !== goal.maxNudges) {
    changes.push(
      maxNudges === 0
        ? `上限改为无限 · limit set to unlimited`
        : `上限改为 ${maxNudges} · limit set to ${maxNudges}`,
    );
  }
  await appendGoalItem(paseo, agentId, {
    phase: "edited",
    objective,
    maxNudges,
    reason: changes.join("；"),
  });
  console.log(`${LOG_PREFIX} goal edited agent=${agentId}`);
  return updated;
}

export interface ScheduleGoalInput {
  agentId: string;
  spec: ScheduleSpec;
  objective: string;
}

export interface ScheduleGoalResult {
  ok: boolean;
  id: string | null;
  name: string | null;
  error: string | null;
}

export async function scheduleGoal(paseo: Paseo, input: ScheduleGoalInput): Promise<ScheduleGoalResult> {
  const objective = input.objective.trim().slice(0, OBJECTIVE_LIMIT);
  const spec = input.spec;
  const fail = async (error: string): Promise<ScheduleGoalResult> => {
    await appendGoalItem(paseo, input.agentId, { phase: "notice", reason: error });
    return { ok: false, id: null, name: null, error };
  };

  if (objective.length === 0) {
    return fail("Missing objective · 缺少目标内容");
  }
  if (!spec.every && !spec.cron) {
    return fail("Scheduled goals need --every or --cron · 定时目标需要 --every 或 --cron");
  }
  if (spec.every && spec.cron) {
    return fail("Use either --every or --cron, not both · --every 与 --cron 只能选一个");
  }

  const args = ["schedule", "create"];
  if (spec.every) args.push("--every", spec.every);
  if (spec.cron) args.push("--cron", spec.cron);
  if (spec.timezone) args.push("--timezone", spec.timezone);
  if (spec.name) args.push("--name", spec.name);
  if (spec.provider) args.push("--provider", spec.provider);
  if (spec.mode) args.push("--mode", spec.mode);
  if (spec.cwd) args.push("--cwd", spec.cwd);
  if (spec.maxRuns !== undefined) args.push("--max-runs", String(spec.maxRuns));
  if (spec.expiresIn) args.push("--expires-in", spec.expiresIn);
  args.push("--json", buildScheduledPrompt(objective));

  let stdout: string;
  try {
    ({ stdout } = await execCommand("paseo", args));
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return fail(`paseo schedule create failed: ${message} · 定时创建失败：需要 paseo CLI 在 PATH 中`);
  }

  let id: string | null = null;
  let name: string | null = null;
  try {
    const parsed = JSON.parse(stdout) as { id?: string; name?: string };
    id = parsed.id ?? null;
    name = parsed.name ?? null;
  } catch {
    // Non-JSON output: the schedule was still created; report without ids.
  }

  await appendGoalItem(paseo, input.agentId, {
    phase: "scheduled",
    objective,
    reason: [name, id].filter(Boolean).join(" · ") || "schedule created · 定时任务已创建",
  });
  console.log(`${LOG_PREFIX} schedule created agent=${input.agentId} id=${id ?? "?"}`);
  return { ok: true, id, name, error: null };
}

export type GoalMarker = { kind: "complete" } | { kind: "blocked"; reason: string } | null;

function normalizeLine(line: string): string {
  return line
    .replace(/^>\s*/, "")
    .replace(/[*_`~]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function scanGoalMarkers(output: string): GoalMarker {
  const lines = output
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
    .slice(-3);
  for (const line of lines.reverse()) {
    const normalized = normalizeLine(line);
    const blocked = /<goal-blocked>([\s\S]*?)<\/goal-blocked>\s*$/i.exec(normalized);
    if (blocked) {
      const reason = blocked[1]!.trim() || "no reason given";
      return { kind: "blocked", reason: reason.slice(0, 300) };
    }
    if (/(^|\s)<goal-complete\s*\/?>$/.test(normalized)) {
      return { kind: "complete" };
    }
  }
  return null;
}

async function fetchTurnOutput(paseo: Paseo, agentId: string, turnId: string | null): Promise<string> {
  try {
    const page = await paseo.agents.ref(agentId).timeline.refetch({
      direction: "tail",
      limit: 1,
      wholeTurns: true,
    });
    const entries = turnId ? page.entries.filter((entry) => entry.turnId === turnId) : page.entries;
    return latestOutputText(entries);
  } catch (error) {
    console.error(`${LOG_PREFIX} timeline refetch failed agent=${agentId}: ${String(error)}`);
    return "";
  }
}

export async function handleTurnEnded(
  agentId: string,
  turnId: string | null,
  outcome: PluginTurnOutcome,
  paseo: Paseo,
): Promise<void> {
  const goal = await getGoal(agentId);
  if (!goal || goal.status !== "active") {
    return;
  }
  const now = new Date().toISOString();

  if (outcome.kind === "canceled") {
    const updated: Goal = {
      ...goal,
      status: "paused",
      pausedReason: "turn canceled",
      updatedAt: now,
    };
    await putGoal(updated);
    await appendGoalItem(paseo, agentId, {
      phase: "paused",
      objective: goal.objective,
      reason: "轮次被中断，已自动暂停 · turn canceled, paused",
    });
    console.log(`${LOG_PREFIX} goal paused after cancel agent=${agentId}`);
    return;
  }

  if (outcome.kind === "failed") {
    const failures = goal.consecutiveFailures + 1;
    if (failures >= MAX_CONSECUTIVE_FAILURES) {
      const updated: Goal = {
        ...goal,
        status: "paused",
        pausedReason: `failed ${failures} turns in a row`,
        consecutiveFailures: failures,
        updatedAt: now,
      };
      await putGoal(updated);
      await appendGoalItem(paseo, agentId, {
        phase: "paused",
        objective: goal.objective,
        reason: `连续 ${failures} 轮失败，已自动暂停：${outcome.error.message} · paused after ${failures} consecutive failures`,
      });
      console.log(`${LOG_PREFIX} goal paused after ${failures} failures agent=${agentId}`);
    } else {
      const updated: Goal = { ...goal, consecutiveFailures: failures, updatedAt: now };
      await putGoal(updated);
      await appendGoalItem(paseo, agentId, {
        phase: "failed",
        objective: goal.objective,
        reason: `轮次失败 (${failures}/${MAX_CONSECUTIVE_FAILURES})：${outcome.error.message} · turn failed`,
      });
    }
    return;
  }

  const reset: Goal = { ...goal, consecutiveFailures: 0, updatedAt: now };
  const marker = scanGoalMarkers(await fetchTurnOutput(paseo, agentId, turnId));

  if (marker?.kind === "complete") {
    const completed: Goal = { ...reset, status: "completed", completedAt: now };
    await putGoal(completed);
    await appendGoalItem(paseo, agentId, {
      phase: "complete",
      objective: goal.objective,
      nudges: completed.nudges,
      maxNudges: completed.maxNudges,
    });
    console.log(`${LOG_PREFIX} goal completed agent=${agentId}`);
    return;
  }

  if (marker?.kind === "blocked") {
    const blocked: Goal = { ...reset, status: "blocked", blockedReason: marker.reason };
    await putGoal(blocked);
    await appendGoalItem(paseo, agentId, {
      phase: "blocked",
      objective: goal.objective,
      status: "blocked",
      reason: marker.reason,
    });
    console.log(`${LOG_PREFIX} goal blocked agent=${agentId} reason="${marker.reason}"`);
    return;
  }

  if (reset.maxNudges > 0 && reset.nudges >= reset.maxNudges) {
    const exhausted: Goal = {
      ...reset,
      status: "blocked",
      blockedReason: "auto-continue limit reached",
    };
    await putGoal(exhausted);
    await appendGoalItem(paseo, agentId, {
      phase: "limit",
      objective: goal.objective,
      status: "blocked",
      nudges: reset.nudges,
      maxNudges: reset.maxNudges,
      reason: `已达到自动续跑上限 ${reset.maxNudges} 次 · auto-continue limit reached`,
    });
    console.log(`${LOG_PREFIX} goal hit nudge limit agent=${agentId}`);
    return;
  }

  const nudged: Goal = { ...reset, nudges: reset.nudges + 1 };
  await putGoal(nudged);
  await appendGoalItem(paseo, agentId, {
    phase: "nudge",
    objective: goal.objective,
    nudges: nudged.nudges,
    maxNudges: nudged.maxNudges,
  });
  const sent = await sendToAgent(paseo, agentId, "", nudgeOptions(agentId, nudged.nudges, buildContinueMessage(nudged, nudged.nudges)));
  if (!sent) {
    const paused: Goal = { ...nudged, status: "paused", pausedReason: "auto-continue send failed" };
    await putGoal(paused);
    await appendGoalItem(paseo, agentId, {
      phase: "paused",
      objective: goal.objective,
      reason: "自动续跑发送失败，已暂停 · auto-continue send failed; paused",
    });
  }
  console.log(`${LOG_PREFIX} auto-continue ${nudged.nudges}/${nudged.maxNudges} agent=${agentId}`);
}

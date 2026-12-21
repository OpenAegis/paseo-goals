import { randomUUID } from "node:crypto";
import type { PluginHandlerContext, PluginNotifications, PluginTurnOutcome } from "@getpaseo/plugin/server";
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

let notificationsHandle: PluginNotifications | null = null;

/**
 * User-visible terminal notification: the chat gets a native notification
 * row AND the OS notification center gets a card with the status/reason —
 * without it the user never learns the goal finished (nudge messages are
 * invisible by design, and the status card sits quietly above the composer).
 * Fires exactly once per terminal transition.
 */
async function notifyTerminal(agentId: string, kind: "completed" | "blocked", objective: string, reason?: string): Promise<void> {
  if (!notificationsHandle) {
    return;
  }
  try {
    await notificationsHandle.send({
      title: kind === "completed" ? "Goal completed" : "Goal blocked",
      body: kind === "completed" ? objective : `${objective}
Reason: ${reason ?? "no reason given"}`,
      key: `goal-terminal:${agentId}:${objective.slice(0, 48)}:${kind}`,
      open: { type: "agent", agentId },
    });
  } catch (error) {
    console.error(`${LOG_PREFIX} terminal notification failed agent=${agentId}: ${String(error)}`);
  }
}

export function initEngine(settings: PluginSettings<typeof goalSettingsSchema>, notifications?: PluginNotifications): void {
  settingsHandle = settings;
  notificationsHandle = notifications ?? null;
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
 * Kickoff send: the user's verbatim text IS the message body — the bubble
 * renders as a 100% native user row, never transformed. The client-side DOM
 * injector rewrites it in place: strips the `/goal` command text and injects
 * the goal indicator. The `goal-kickoff:` messageId gives the injector a
 * stripping-proof row identity (the host stamps rows with the message id),
 * which is why no emoji marker is needed anywhere. The full goal instructions
 * travel as a text/plain attachment in chip mode.
 */
async function sendKickoff(paseo: Paseo, agentId: string, goal: Goal, sourceText: string): Promise<boolean> {
  const instructions = buildGoalInstructions(goal);
  const messageId = `goal-kickoff:${agentId}:${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  const displayText = sourceText;
  // instructionsDisplay is a DELIVERY setting, as the settings UI describes:
  // chip → instructions ride as a chat-history attachment (verbatim bubble);
  // hidden → nothing extra (the agent picks the protocol up from the first
  // auto-continue message, which always carries it); inline → appended into
  // the message text itself.
  const delivery = settingsSnapshot?.instructionsDisplay ?? "chip";
  if (delivery === "hidden") {
    return sendToAgent(paseo, agentId, displayText, { messageId });
  }
  if (delivery === "inline") {
    return sendToAgent(paseo, agentId, `${displayText}\n\n${instructions}`, { messageId });
  }
  try {
    await paseo.agents.ref(agentId).send(displayText, {
      activeTurnBehavior: "steer",
      messageId,
      attachments: [
        {
          type: "text",
          mimeType: "text/plain",
          text: instructions,
          title: "Goal instructions",
        },
      ],
    });
    return true;
  } catch (error) {
    console.error(
      `${LOG_PREFIX} attachment send rejected agent=${agentId}: ${String(error)}; falling back to plain message`,
    );
    return sendToAgent(paseo, agentId, displayText, { messageId });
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
    return null;
  }
  const now = new Date().toISOString();
  const previous = await getGoal(input.agentId);
  const goal: Goal = {
    agentId: input.agentId,
    ...(input.agentTitle?.trim() ? { agentTitle: input.agentTitle.trim().slice(0, 120) } : {}),
    objective,
    status: "active",
    // A fresh goal gets a fresh birth time — inheriting the replaced goal's
    // createdAt would misreport age in the Goals screen and confuse the
    // lost-update guards that compare updatedAt ordering.
    createdAt: now,
    updatedAt: now,
    nudges: 0,
    maxNudges: input.maxNudges ?? settingsSnapshot?.defaultMaxNudges ?? DEFAULT_MAX_NUDGES,
    consecutiveFailures: 0,
    ...(input.sourceText ? { kickoffText: input.sourceText } : {}),
  };
  await putGoal(goal);
  const sent = input.skipKickoff
    ? true
    : await sendKickoff(paseo, goal.agentId, goal, input.sourceText);
  if (!sent) {
    // A failed kickoff leaves the agent untouched — the goal would sit
    // "active" forever with no turn ever happening, indistinguishable from a
    // working one. Pause it honestly; resume re-sends when the host recovers.
    const paused: Goal = { ...goal, status: "paused", pausedReason: "kickoff send failed" };
    await putGoal(paused);
    console.error(`${LOG_PREFIX} kickoff send failed agent=${goal.agentId}; goal paused, resume to retry`);
    return paused;
  }
  console.log(`${LOG_PREFIX} goal set agent=${goal.agentId} maxNudges=${goal.maxNudges}`);
  return goal;
}

export async function showStatus(paseo: Paseo, agentId: string): Promise<Goal | null> {
  const goal = await getGoal(agentId);
  if (!goal) {
    return null;
  }
  return goal;
}

export async function clearGoal(paseo: Paseo, agentId: string): Promise<Goal | null> {
  const previous = await removeGoal(agentId);
  if (!previous) {
    return null;
  }
  console.log(`${LOG_PREFIX} goal cleared agent=${agentId}`);
  return previous;
}

export async function pauseGoal(paseo: Paseo, agentId: string): Promise<Goal | null> {
  const goal = await getGoal(agentId);
  if (!goal) {
    return null;
  }
  if (goal.status !== "active") {
    return goal;
  }
  const updated: Goal = {
    ...goal,
    status: "paused",
    pausedReason: "manual",
    updatedAt: new Date().toISOString(),
  };
  await putGoal(updated);
  console.log(`${LOG_PREFIX} goal paused agent=${agentId}`);
  return updated;
}

export async function resumeGoal(paseo: Paseo, agentId: string): Promise<Goal | null> {
  const goal = await getGoal(agentId);
  if (!goal) {
    return null;
  }
  if (goal.status === "active") {
    return goal;
  }
  // Resume grants a fresh continuation budget: a goal blocked at its cap is
  // otherwise un-resumable (one turn later it re-blocks on the same count).
  // The resume send itself is NOT a nudge — the turn-end handler counts the
  // continuation that follows.
  const wasCapped = goal.maxNudges > 0 && goal.nudges >= goal.maxNudges;
  const updated: Goal = {
    ...goal,
    status: "active",
    nudges: wasCapped ? 0 : goal.nudges,
    pausedReason: undefined,
    consecutiveFailures: 0,
    updatedAt: new Date().toISOString(),
  };
  delete updated.completedAt;
  // blockedReason survives the spread otherwise — a resumed goal would carry
  // "auto-continue limit reached" next to its ACTIVE status forever.
  delete updated.blockedReason;
  await putGoal(updated);
  const sent = await sendToAgent(paseo, agentId, "", nudgeOptions(agentId, updated.nudges + 1, buildContinueMessage(updated, updated.nudges + 1)));
  if (!sent) {
    // Don't blind-revert: a clear/edit landing during the send would be
    // resurrected by the revert write.
    const current = await getGoal(agentId);
    if (current && current.status === "active" && current.updatedAt === updated.updatedAt) {
      const reverted: Goal = { ...goal, updatedAt: new Date().toISOString() };
      await putGoal(reverted);
      return reverted;
    }
    return null;
  }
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
    return null;
  }
  const goal = await getGoal(agentId);
  if (!goal) {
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
    return { ok: false, id: null, name: null, error };
  };

  if (objective.length === 0) {
    return fail("Missing objective");
  }
  if (!spec.every && !spec.cron) {
    return fail("Scheduled goals need --every or --cron");
  }
  if (spec.every && spec.cron) {
    return fail("Use either --every or --cron, not both");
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
    return fail(`paseo schedule create failed: ${message}`);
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

  console.log(`${LOG_PREFIX} schedule created agent=${input.agentId} id=${id ?? "?"}`);
  return { ok: true, id, name, error: null };
}

/**
 * Direct lifecycle hooks for the agent-facing tools — the REAL completion
 * channel. Tools beat text markers: a tool call is structured, unambiguous,
 * and can never be misquoted or embedded mid-message. The text scanner
 * remains only as a legacy fallback for goals set before the tools existed.
 */
export async function completeGoalByAgent(paseo: Paseo, agentId: string): Promise<Goal | null> {
  const goal = await getGoal(agentId);
  // Paused counts as finishable: pausing stops future nudges but in-flight
  // work can still legitimately complete or stall — terminal truth wins.
  if (!goal || (goal.status !== "active" && goal.status !== "paused")) {
    return null;
  }
  const completed: Goal = { ...goal, status: "completed", completedAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
  await putGoal(completed);
  void appendGoalItem(paseo, agentId, {
    phase: "complete",
    objective: goal.objective,
    status: "completed",
    nudges: goal.nudges,
    maxNudges: goal.maxNudges,
  });
  void notifyTerminal(agentId, "completed", goal.objective);
  console.log(`${LOG_PREFIX} goal completed via tool agent=${agentId}`);
  return completed;
}

export async function blockGoalByAgent(paseo: Paseo, agentId: string, reason: string): Promise<Goal | null> {
  const goal = await getGoal(agentId);
  if (!goal || (goal.status !== "active" && goal.status !== "paused")) {
    return null;
  }
  const blocked: Goal = {
    ...goal,
    status: "blocked",
    blockedReason: reason.slice(0, 300) || "no reason given",
    updatedAt: new Date().toISOString(),
  };
  await putGoal(blocked);
  void appendGoalItem(paseo, agentId, {
    phase: "blocked",
    objective: goal.objective,
    status: "blocked",
    nudges: goal.nudges,
    maxNudges: goal.maxNudges,
    reason: reason.slice(0, 300) || "no reason given",
  });
  void notifyTerminal(agentId, "blocked", goal.objective, reason);
  console.log(`${LOG_PREFIX} goal blocked via tool agent=${agentId} reason="${reason.slice(0, 120)}"`);
  return blocked;
}

export type GoalMarker = { kind: "complete" } | { kind: "blocked"; reason: string } | null;

function normalizeMarkerLine(line: string): string {
  return line
    .replace(/^>\s*/, "")
    .replace(/[*_`~]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * True when the marker opening tag sits inside a COMPLETE inline code span
 * on this line. The naive "any backtick before the marker" test false-hits
 * legitimate endings like "written to `result.txt`. <goal-complete/>" where
 * the closing backtick of an unrelated span precedes the marker.
 */
function markerInsideCodeSpan(line: string): boolean {
  let inSpan = false;
  let spanStart = 0;
  for (let i = 0; i < line.length; i++) {
    if (line[i] !== "`") {
      continue;
    }
    if (!inSpan) {
      inSpan = true;
      spanStart = i;
    } else {
      const content = line.slice(spanStart, i + 1);
      if (/<goal-(complete|blocked)/.test(content)) {
        return true;
      }
      inSpan = false;
    }
  }
  return inSpan && /<goal-(complete|blocked)/.test(line.slice(spanStart));
}

export function scanGoalMarkers(output: string): GoalMarker {
  // Fenced code blocks never count — agents quoting the protocol back (very
  // common, the instructions themselves mention the markers) must not
  // self-complete the goal.
  const unfenced = output.replace(/```[\s\S]*?(```|$)/g, "\n");
  const lines = unfenced
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
    .slice(-3);
  for (const line of lines.reverse()) {
    // A marker inside an inline code span is a quote, not a completion.
    if (markerInsideCodeSpan(line)) {
      continue;
    }
    // Strict tail semantics, matching the protocol exactly: the marker must
    // END the line — text after the closing tag means the agent embedded it
    // mid-message, which is a protocol violation and must NOT trigger the
    // hook. Field evidence: an agent wrote <goal-blocked> in the middle of
    // a status paragraph and continued with work items; treating that as a
    // real block would pause work the agent never intended to stop.
    // Capture the reason from the RAW line: normalization strips every
    // underscore and backtick, which corrupts exactly what technical reasons
    // carry (API_KEY, config_prod.yaml, file paths). Trailing emphasis
    // (**<goal-blocked>…</goal-blocked>**) is tolerated via the normalized
    // fallback but never corrupts the raw capture.
    const rawBlocked = /<goal-blocked>([\s\S]*?)<\/goal-blocked>\s*[*_`~]*\s*$/i.exec(line);
    const normalized = normalizeMarkerLine(line);
    const blocked = rawBlocked ?? /<goal-blocked>([\s\S]*?)<\/goal-blocked>\s*$/i.exec(normalized);
    if (blocked) {
      const reason = blocked[1]!.replace(/^[*_`~\s]+|[*_`~\s]+$/g, "").trim() || "no reason given";
      return { kind: "blocked", reason: reason.slice(0, 300) };
    }
    if (/(^|\s)<goal-complete\s*\/?>\s*$/.test(normalized)) {
      return { kind: "complete" };
    }
  }
  return null;
}

async function fetchTurnOutput(paseo: Paseo, agentId: string, turnId: string | null): Promise<string> {
  try {
    // Depth 2, not 1: if any newer turn started while end-of-turn processing
    // was still in flight, the 1-turn tail window drops the ended turn
    // entirely — and with it a genuine <goal-complete/> the agent will never
    // repeat. The turnId filter keeps the extra depth from leaking other
    // turns' text into the scan.
    const page = await paseo.agents.ref(agentId).timeline.refetch({
      direction: "tail",
      limit: 2,
      wholeTurns: true,
    });
    let entries = turnId ? page.entries.filter((entry) => entry.turnId === turnId) : page.entries;
    if (!turnId) {
      // Mixed turns with no turn identity: a newer turn's steering user
      // message would wipe the ended turn's output in latestOutputText. The
      // ended turn is the OLDER one — restrict to the first distinct turnId.
      const firstTurn = entries.find((entry) => entry.turnId)?.turnId;
      if (firstTurn) {
        entries = entries.filter((entry) => !entry.turnId || entry.turnId === firstTurn);
      }
    }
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
      console.log(`${LOG_PREFIX} goal paused after ${failures} failures agent=${agentId}`);
      return;
    }
    // A failed turn must not silently kill the goal: without a continuation
    // send no further turn ever happens, the failure counter can never reach
    // the cap, and the goal would sit "active" forever with no indication it
    // died. Retry the continuation; only the repeated-failure cap pauses.
    // The retry is not a nudge — no budget is burned for turns the agent
    // never got to run.
    // The failure counter is written BEFORE the retry send: if the send
    // itself fails, the counter still must land — otherwise consecutive
    // failures never accumulate across send outages and the pause-at-3
    // safety never engages (the goal would retry-flap forever). The write
    // uses the pre-send state as its baseline, so a concurrent user action
    // is not clobbered: putGoal replaces the whole entry, and any clear or
    // edit that landed since `goal` was read would be lost. Guard first.
    const preWrite = await getGoal(agentId);
    if (!preWrite || preWrite.status !== "active" || preWrite.objective !== goal.objective || preWrite.updatedAt !== goal.updatedAt) {
      console.log(`${LOG_PREFIX} retry dropped: goal changed concurrently agent=${agentId}`);
      return;
    }
    const retried: Goal = { ...goal, consecutiveFailures: failures, updatedAt: now };
    await putGoal(retried);
    const sent = await sendToAgent(paseo, agentId, "", nudgeOptions(agentId, goal.nudges, buildContinueMessage(retried, goal.nudges)));
    if (!sent) {
      const afterFailedSend = await getGoal(agentId);
      if (afterFailedSend && afterFailedSend.status === "active" && afterFailedSend.updatedAt === retried.updatedAt) {
        const paused: Goal = { ...retried, status: "paused", pausedReason: "auto-continue send failed", updatedAt: new Date().toISOString() };
        await putGoal(paused);
      }
      return;
    }
    console.log(`${LOG_PREFIX} continuation retried after failed turn agent=${agentId} failures=${failures}`);
    return;
  }

  // Lost-update guard: the timeline refetch is a slow network call. If the
  // user cleared or replaced the goal while we were fetching, every write
  // below would resurrect or clobber their action. Re-read and bail.
  const output = await fetchTurnOutput(paseo, agentId, turnId);
  const current = await getGoal(agentId);
  if (!current || current.status !== "active" || current.objective !== goal.objective || current.updatedAt !== goal.updatedAt) {
    console.log(`${LOG_PREFIX} turn-end processing dropped: goal changed concurrently agent=${agentId}`);
    return;
  }
  const reset: Goal = { ...goal, consecutiveFailures: 0, updatedAt: now };
  const marker = scanGoalMarkers(output);

  if (marker?.kind === "complete") {
    const completed: Goal = { ...reset, status: "completed", completedAt: now };
    await putGoal(completed);
    void appendGoalItem(paseo, agentId, {
      phase: "complete",
      objective: goal.objective,
      status: "completed",
      nudges: reset.nudges,
      maxNudges: reset.maxNudges,
    });
    void notifyTerminal(agentId, "completed", goal.objective);
    console.log(`${LOG_PREFIX} goal completed agent=${agentId}`);
    return;
  }

  if (marker?.kind === "blocked") {
    const blocked: Goal = { ...reset, status: "blocked", blockedReason: marker.reason };
    await putGoal(blocked);
    void appendGoalItem(paseo, agentId, {
      phase: "blocked",
      objective: goal.objective,
      status: "blocked",
      nudges: reset.nudges,
      maxNudges: reset.maxNudges,
      reason: marker.reason,
    });
    void notifyTerminal(agentId, "blocked", goal.objective, marker.reason);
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
    void appendGoalItem(paseo, agentId, {
      phase: "blocked",
      objective: goal.objective,
      status: "blocked",
      nudges: reset.nudges,
      maxNudges: reset.maxNudges,
      reason: "auto-continue limit reached",
    });
    void notifyTerminal(agentId, "blocked", goal.objective, "auto-continue limit reached");
    console.log(`${LOG_PREFIX} goal hit nudge limit agent=${agentId}`);
    return;
  }

  // Increment after a successful send — a failed send must not burn the
  // continuation budget (a capped goal would lose nudges to network flakes).
  const nextNudge = reset.nudges + 1;
  const sent = await sendToAgent(paseo, agentId, "", nudgeOptions(agentId, nextNudge, buildContinueMessage(reset, nextNudge)));
  // The send itself is a slow network call: a user clear/pause/edit landing
  // during it must not be clobbered by either write below — the goal would
  // resurrect and keep nudging after the user explicitly killed it. Same
  // guard as the pre-fetch one, second checkpoint.
  const afterSend = await getGoal(agentId);
  if (!afterSend || afterSend.status !== "active" || afterSend.objective !== goal.objective || afterSend.updatedAt !== goal.updatedAt) {
    console.log(`${LOG_PREFIX} post-send write dropped: goal changed concurrently agent=${agentId}`);
    return;
  }
  if (!sent) {
    const paused: Goal = { ...reset, status: "paused", pausedReason: "auto-continue send failed" };
    await putGoal(paused);
    return;
  }
  const nudged: Goal = { ...reset, nudges: nextNudge };
  await putGoal(nudged);
  // No timeline row per nudge — unlimited goals would spam one full row per
  // turn forever. Progress lives in the composer card/pill; only milestone
  // events (set/complete/blocked/paused/resumed/limit) earn timeline rows.
  console.log(`${LOG_PREFIX} auto-continue ${nudged.nudges}/${nudged.maxNudges} agent=${agentId}`);
}

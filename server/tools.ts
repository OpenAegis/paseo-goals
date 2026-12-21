import { z } from "zod";
import { defineAgentTool, type PluginHandlerContext } from "@getpaseo/plugin/server";
import { clearGoal, pauseGoal, resumeGoal, setGoal, showStatus, updateGoal } from "./engine";

type Paseo = PluginHandlerContext["paseo"];

function toolResult(ok: boolean, text: string, data?: unknown): { text: string; structuredContent?: unknown; isError?: boolean } {
  return {
    text,
    ...(data !== undefined ? { structuredContent: data } : {}),
    ...(ok ? {} : { isError: true }),
  };
}

/**
 * Agent-facing tools. The tool path deliberately does NOT send a kickoff
 * user message: the agent is already mid-turn with the user's natural
 * language in context, the tool description teaches the marker protocol,
 * and every auto-continue message carries it again. Goal creation only
 * persists state and appends the timeline item.
 */
// Named set_goal, NOT add_goal: the host ships its own native add_goal tool
// and plugin tools shadow host tools by name — registering add_goal here
// silently replaced the native tool's semantics for every agent on the
// installation. The rest of the family (update/clear/pause/resume) already
// uses set-consistent verbs.
export const setGoalTool = defineAgentTool({
  name: "set_goal",
  title: "Set goal",
  description:
    "Set a persistent goal for yourself: you will be auto-continued across turns until you finish it with <goal-complete/> or report <goal-blocked>reason</goal-blocked>. Use when the user asks you to pursue, monitor or complete an objective persistently. · 为自己设定持续目标：之后每轮结束会被自动催续，直到你完成（输出 <goal-complete/>）或报告受阻（<goal-blocked>原因</goal-blocked>）。用户让你持续跟进/盯着/完成某个目标时使用。",
  input: z.object({
    objective: z.string().min(1).describe("The objective to pursue persistently · 要持续完成的目标"),
    maxNudges: z
      .number()
      .int()
      .min(0)
      .optional()
      .describe("Auto-continue limit; 0 or omit for unlimited · 自动续跑上限，0 或省略为不限"),
  }),
  async execute(input, { agent, paseo }) {
    const goal = await setGoalNoKickoff(paseo as Paseo, {
      agentId: agent.id,
      agentTitle: agent.title ?? undefined,
      objective: input.objective,
      maxNudges: input.maxNudges,
    });
    if (!goal) {
      return toolResult(false, "Goal not set: objective was empty · 目标为空，未设置");
    }
    return toolResult(
      true,
      `Goal set (${goal.maxNudges === 0 ? "unlimited" : `limit ${goal.maxNudges}`} auto-continues). Finish with <goal-complete/> or <goal-blocked>reason</goal-blocked>. · 目标已设定，完成后输出 <goal-complete/>，受阻输出 <goal-blocked>原因</goal-blocked>。`,
      goal,
    );
  },
});

export const updateGoalTool = defineAgentTool({
  name: "update_goal",
  title: "Update goal",
  description:
    "Change your persistent goal's objective and/or auto-continue limit (0 = unlimited). Does not reset progress. · 修改当前持续目标的内容或续跑上限（0=不限），不重置进度。",
  input: z.object({
    objective: z.string().min(1).describe("New objective text · 新的目标内容"),
    maxNudges: z.number().int().min(0).optional().describe("New limit; 0 = unlimited · 新上限，0=不限"),
  }),
  async execute(input, { agent, paseo }) {
    const goal = await updateGoal(paseo as Paseo, agent.id, input.objective, input.maxNudges);
    if (!goal) {
      return toolResult(false, "No goal to update for this agent · 当前没有可更新的目标");
    }
    return toolResult(true, "Goal updated · 目标已更新", goal);
  },
});

export const clearGoalTool = defineAgentTool({
  name: "clear_goal",
  title: "Clear goal",
  description:
    "Remove your persistent goal and stop auto-continue. Prefer finishing with <goal-complete/> instead when the objective is actually done. · 清除持续目标并停止自动续跑。若目标已完成，优先用 <goal-complete/> 结束。",
  input: z.object({}),
  async execute(_input, { agent, paseo }) {
    const goal = await clearGoal(paseo as Paseo, agent.id);
    if (!goal) {
      return toolResult(false, "No goal to clear · 没有可清除的目标");
    }
    return toolResult(true, "Goal cleared · 目标已清除", goal);
  },
});

export const goalStatusTool = defineAgentTool({
  name: "goal_status",
  title: "Goal status",
  description: "Read your current persistent goal: objective, status, progress. · 查看当前持续目标的状态与进度。",
  input: z.object({}),
  async execute(_input, { agent, paseo }) {
    const goal = await showStatus(paseo as Paseo, agent.id);
    if (!goal) {
      return toolResult(true, "No goal for this agent · 当前没有目标");
    }
    return toolResult(true, `Goal ${goal.status}: ${goal.objective}`, goal);
  },
});

export const pauseGoalTool = defineAgentTool({
  name: "pause_goal",
  title: "Pause goal",
  description: "Pause auto-continue for your persistent goal. · 暂停持续目标的自动续跑。",
  input: z.object({}),
  async execute(_input, { agent, paseo }) {
    const goal = await pauseGoal(paseo as Paseo, agent.id);
    if (!goal) {
      return toolResult(false, "No goal to pause · 没有可暂停的目标");
    }
    return toolResult(true, `Goal ${goal.status} · 目标已暂停`, goal);
  },
});

export const resumeGoalTool = defineAgentTool({
  name: "resume_goal",
  title: "Resume goal",
  description: "Resume auto-continue for a paused, completed or blocked persistent goal — progress is kept. · 恢复已暂停/已完成/已受阻目标的自动续跑，进度保留。",
  input: z.object({}),
  async execute(_input, { agent, paseo }) {
    const goal = await resumeGoal(paseo as Paseo, agent.id);
    if (!goal) {
      return toolResult(false, "No goal to resume · 没有可恢复的目标");
    }
    return toolResult(true, `Goal ${goal.status} · 目标已恢复`, goal);
  },
});

export const GOAL_AGENT_TOOLS = [setGoalTool, updateGoalTool, clearGoalTool, goalStatusTool, pauseGoalTool, resumeGoalTool];

import { setGoal as engineSetGoal } from "./engine";

function setGoalNoKickoff(
  paseo: Paseo,
  input: { agentId: string; agentTitle?: string; objective: string; maxNudges?: number },
) {
  return engineSetGoal(paseo, { ...input, sourceText: "", skipKickoff: true });
}

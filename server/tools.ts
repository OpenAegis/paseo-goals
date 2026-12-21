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
export const setGoalTool = defineAgentTool({
  name: "add_goal",
  title: "Set goal",
  description:
    "Set a persistent goal for yourself: you will be auto-continued across turns until you finish it with <goal-complete/> or report <goal-blocked>reason</goal-blocked>. Use when the user asks you to pursue, monitor or complete an objective persistently.",
  input: z.object({
    objective: z.string().min(1).describe("The objective to pursue persistently"),
    maxNudges: z
      .number()
      .int()
      .min(0)
      .optional()
      .describe("Auto-continue limit; 0 or omit for unlimited"),
  }),
  async execute(input, { agent, paseo }) {
    const goal = await setGoalNoKickoff(paseo as Paseo, {
      agentId: agent.id,
      agentTitle: agent.title ?? undefined,
      objective: input.objective,
      maxNudges: input.maxNudges,
    });
    if (!goal) {
      return toolResult(false, "Goal not set: objective was empty");
    }
    return toolResult(
      true,
      `Goal set (${goal.maxNudges === 0 ? "unlimited" : `limit ${goal.maxNudges}`} auto-continues). Finish with <goal-complete/> or <goal-blocked>reason</goal-blocked>.`,
      goal,
    );
  },
});

export const updateGoalTool = defineAgentTool({
  name: "update_goal",
  title: "Update goal",
  description:
    "Change your persistent goal's objective and/or auto-continue limit (0 = unlimited). Does not reset progress.",
  input: z.object({
    objective: z.string().min(1).describe("New objective text"),
    maxNudges: z.number().int().min(0).optional().describe("New limit; 0 = unlimited"),
  }),
  async execute(input, { agent, paseo }) {
    const goal = await updateGoal(paseo as Paseo, agent.id, input.objective, input.maxNudges);
    if (!goal) {
      return toolResult(false, "No goal to update for this agent");
    }
    return toolResult(true, "Goal updated", goal);
  },
});

export const clearGoalTool = defineAgentTool({
  name: "clear_goal",
  title: "Clear goal",
  description:
    "Remove your persistent goal and stop auto-continue. Prefer finishing with <goal-complete/> instead when the objective is actually done.",
  input: z.object({}),
  async execute(_input, { agent, paseo }) {
    const goal = await clearGoal(paseo as Paseo, agent.id);
    if (!goal) {
      return toolResult(false, "No goal to clear");
    }
    return toolResult(true, "Goal cleared", goal);
  },
});

export const goalStatusTool = defineAgentTool({
  name: "goal_status",
  title: "Goal status",
  description: "Read your current persistent goal: objective, status, progress.",
  input: z.object({}),
  async execute(_input, { agent, paseo }) {
    const goal = await showStatus(paseo as Paseo, agent.id);
    if (!goal) {
      return toolResult(true, "No goal for this agent");
    }
    return toolResult(true, `Goal ${goal.status}: ${goal.objective}`, goal);
  },
});

export const pauseGoalTool = defineAgentTool({
  name: "pause_goal",
  title: "Pause goal",
  description: "Pause auto-continue for your persistent goal.",
  input: z.object({}),
  async execute(_input, { agent, paseo }) {
    const goal = await pauseGoal(paseo as Paseo, agent.id);
    if (!goal) {
      return toolResult(false, "No goal to pause");
    }
    return toolResult(true, `Goal ${goal.status}`, goal);
  },
});

export const resumeGoalTool = defineAgentTool({
  name: "resume_goal",
  title: "Resume goal",
  description: "Resume auto-continue for a paused, completed or blocked persistent goal — progress is kept.",
  input: z.object({}),
  async execute(_input, { agent, paseo }) {
    const goal = await resumeGoal(paseo as Paseo, agent.id);
    if (!goal) {
      return toolResult(false, "No goal to resume");
    }
    return toolResult(true, `Goal ${goal.status}`, goal);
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

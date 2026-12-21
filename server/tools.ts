import { z } from "zod";
import { defineAgentTool, type PluginHandlerContext } from "@getpaseo/plugin/server";
import { blockGoalByAgent, clearGoal, completeGoalByAgent, pauseGoal, resumeGoal, setGoal, showStatus, updateGoal } from "./engine";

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
    "Set a persistent goal for yourself: you will be auto-continued across turns until you complete it with the complete_goal tool or report blocked with the block_goal tool. Use when the user asks you to pursue, monitor or complete an objective persistently.",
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
      `Goal set (${goal.maxNudges === 0 ? "unlimited" : `limit ${goal.maxNudges}`} auto-continues). When fully done, call complete_goal. If truly stuck overall, call block_goal with the reason.`,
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
    "Remove your persistent goal and stop auto-continue. Prefer finishing with the complete_goal tool instead when the objective is actually done.",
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

import { setGoal as engineSetGoal } from "./engine";

function setGoalNoKickoff(
  paseo: Paseo,
  input: { agentId: string; agentTitle?: string; objective: string; maxNudges?: number },
) {
  return engineSetGoal(paseo, { ...input, sourceText: "", skipKickoff: true });
}

export const completeGoalTool = defineAgentTool({
  name: "complete_goal",
  title: "Complete goal",
  description:
    "Mark your persistent goal as fully achieved. Call ONLY when everything in the objective is done — never for partial progress. This is the hook that ends auto-continuation; do not also write completion tags in your message text.",
  input: z.object({}),
  async execute(_input, { agent, paseo }) {
    const goal = await completeGoalByAgent(paseo as Paseo, agent.id);
    if (!goal) {
      return toolResult(false, "No active or paused goal to complete");
    }
    return toolResult(true, "Goal completed", goal);
  },
});

export const blockGoalTool = defineAgentTool({
  name: "block_goal",
  title: "Block goal",
  description:
    "Report your persistent goal as blocked: completely stuck, no progress possible without the user. Call ONLY when truly stuck overall — never for items that are merely waiting while other work continues. This is the hook that pauses auto-continuation; do not also write blocked tags in your message text.",
  input: z.object({
    reason: z.string().min(1).describe("Why you cannot proceed — what you need from the user"),
  }),
  async execute(input, { agent, paseo }) {
    const goal = await blockGoalByAgent(paseo as Paseo, agent.id, input.reason);
    if (!goal) {
      return toolResult(false, "No active or paused goal to block");
    }
    return toolResult(true, "Goal blocked", goal);
  },
});

export const GOAL_AGENT_TOOLS = [
  setGoalTool,
  updateGoalTool,
  clearGoalTool,
  goalStatusTool,
  pauseGoalTool,
  resumeGoalTool,
  completeGoalTool,
  blockGoalTool,
];

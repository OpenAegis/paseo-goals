import type { PluginServerContext } from "@getpaseo/plugin/server";
import {
  clearGoal,
  handleTurnEnded,
  initEngine,
  listAllGoals,
  pauseGoal,
  resumeGoal,
  scheduleGoal,
  setGoal,
  showStatus,
  updateGoal,
} from "./server/engine";
import {
  goalClearRpc,
  goalListRpc,
  goalPauseRpc,
  goalResumeRpc,
  goalScheduleRpc,
  goalSetRpc,
  goalStatusRpc,
  goalUpdateRpc,
} from "./shared/goal";
import { goalSettings } from "./shared/settings";
import { goalSearchRpc } from "./shared/attachment";
import { GOAL_AGENT_TOOLS } from "./server/tools";

const LOG_PREFIX = "[goal-command]";

export default function contribute(server: PluginServerContext) {
  initEngine(server.registerSettings(goalSettings));

  server.handle(goalSetRpc, async (input, { paseo }) => {
    const goal = await setGoal(paseo, input);
    return { ok: goal !== null, goal };
  });

  server.handle(goalStatusRpc, async ({ agentId }, { paseo }) => {
    const goal = await showStatus(paseo, agentId);
    return { ok: goal !== null, goal };
  });

  server.handle(goalClearRpc, async ({ agentId }, { paseo }) => {
    const goal = await clearGoal(paseo, agentId);
    return { ok: goal !== null, goal };
  });

  server.handle(goalPauseRpc, async ({ agentId }, { paseo }) => {
    const goal = await pauseGoal(paseo, agentId);
    return { ok: goal !== null, goal };
  });

  server.handle(goalResumeRpc, async ({ agentId }, { paseo }) => {
    const goal = await resumeGoal(paseo, agentId);
    return { ok: goal !== null, goal };
  });

  server.handle(goalUpdateRpc, async ({ agentId, objective, maxNudges }, { paseo }) => {
    const goal = await updateGoal(paseo, agentId, objective, maxNudges);
    return { ok: goal !== null, goal };
  });

  server.handle(goalListRpc, async () => {
    return { goals: await listAllGoals() };
  });

  server.handle(goalSearchRpc, async ({ query }) => {
    const goals = await listAllGoals();
    const needle = query.trim().toLowerCase();
    const matched = needle
      ? goals.filter(
          (goal) =>
            goal.objective.toLowerCase().includes(needle) ||
            (goal.agentTitle ?? "").toLowerCase().includes(needle),
        )
      : goals;
    const rank = (goal: (typeof matched)[number]) => (goal.status === "active" ? 0 : 1);
    // A non-empty query doubles as goal creation: the first item instructs the
    // receiving agent to call its add_goal tool. Picker UI strings are
    // bilingual — the server cannot know the client locale.
    const createItem = needle
      ? [
          {
            id: "goal-create",
            identifier: "new",
            title: `创建目标：${query.trim()} · Create goal: ${query.trim()}`,
            subtitle: "add_goal",
            url: "paseo://goal/new",
            text: [
              `[goal-command] The user wants you to pursue this objective persistently: "${query.trim()}".`,
              `Call your add_goal tool with this exact objective now, then start working toward it.`,
              `用户希望你持续完成这个目标："${query.trim()}"。请立即用 add_goal 工具按原文设定目标，然后开始推进。`,
            ].join("\n"),
            resourceType: "goal",
          },
        ]
      : [];
    return {
      items: [
        ...createItem,
        ...matched
        .sort((a, b) => rank(a) - rank(b) || b.updatedAt.localeCompare(a.updatedAt))
        .map((goal) => {
          const agent = goal.agentTitle ?? goal.agentId.slice(0, 8);
          return {
            id: goal.agentId,
            identifier: agent,
            title: goal.objective.length > 80 ? `${goal.objective.slice(0, 80)}…` : goal.objective,
            subtitle: `${goal.status} · ${goal.nudges}/${goal.maxNudges}`,
            url: `paseo://agent/${goal.agentId}`,
            text: [
              `Goal for agent ${agent} (${goal.agentId}):`,
              `objective: ${goal.objective}`,
              `status: ${goal.status}`,
              `progress: auto-continue ${goal.nudges}/${goal.maxNudges}`,
            ].join("\n"),
            resourceType: "goal",
          };
        }),
      ],
    };
  });

  server.handle(goalScheduleRpc, async (input, { paseo }) => {
    return scheduleGoal(paseo, input);
  });

  server.addHook("agent.open.before", async ({ request }) => {
    return { ...request, tools: [...request.tools, ...GOAL_AGENT_TOOLS] };
  });

  server.on("agent.turn_ended", async (event, { paseo }) => {
    try {
      await handleTurnEnded(event.agent.id, event.turnId, event.outcome, paseo);
    } catch (error) {
      console.error(`${LOG_PREFIX} turn_ended handler failed: ${String(error)}`);
    }
  });

  console.log(`${LOG_PREFIX} server ready`);
  return () => {};
}

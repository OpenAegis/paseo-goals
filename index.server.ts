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

  server.handle(goalUpdateRpc, async ({ agentId, objective }, { paseo }) => {
    const goal = await updateGoal(paseo, agentId, objective);
    return { ok: goal !== null, goal };
  });

  server.handle(goalListRpc, async () => {
    return { goals: await listAllGoals() };
  });

  server.handle(goalScheduleRpc, async (input, { paseo }) => {
    return scheduleGoal(paseo, input);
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

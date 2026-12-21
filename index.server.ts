import type { PluginHandlerContext, PluginServerContext } from "@getpaseo/plugin/server";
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
  goalLocaleRpc,
} from "./shared/goal";
import { goalSettings } from "./shared/settings";
import { goalSearchRpc } from "./shared/attachment";
import { GOAL_AGENT_TOOLS } from "./server/tools";

const LOG_PREFIX = "[goal-command]";

// Server-rendered picker rows need a language, but the RPC context carries no
// locale. Clients report theirs once; `auto` mode persists the first report,
// a forced zh/en in settings always wins.
let autoLocale: "zh" | "en" | null = null;
let settingsLang: "auto" | "zh" | "en" = "auto";
const zh = () => (settingsLang === "auto" ? (autoLocale ?? "en") : settingsLang) === "zh";

export default function contribute(server: PluginServerContext) {
  const settings = server.registerSettings(goalSettings);
  initEngine(settings);
  settings.subscribe((state) => {
    if (state.status === "ready") {
      settingsLang = state.values.language;
    }
  });
  void settings.read().then((state) => {
    if (state.status === "ready") {
      settingsLang = state.values.language;
    }
  });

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

  server.handle(goalListRpc, async (_input: unknown, { paseo }: PluginHandlerContext) => {
    const goals = await listAllGoals();
    // Agent titles in state are snapshots from goal-set time — a fresh agent
    // shows its first prompt ("2026-12-18T… Initializing build enviro…")
    // forever. Reconcile against the live agent list so screens and pickers
    // show what the user actually renamed their agents to.
    try {
      const result = await paseo.agents.list();
      const titles = new Map(result.entries.map((entry) => [entry.agent.id, entry.agent.title] as const));
      return {
        goals: goals.map((goal) => {
          const live = titles.get(goal.agentId);
          return live && live !== goal.agentTitle ? { ...goal, agentTitle: live } : goal;
        }),
      };
    } catch {
      return { goals };
    }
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
    // receiving agent to call its set_goal tool. Picker UI strings are
    // bilingual — the server cannot know the client locale.
    // Always-on first row: "add a new goal". The objective is NOT captured
    // here — the user types it in the composer input; this attachment only
    // instructs the agent to read it from the message and call set_goal.
    // The picker search query IS the objective: typing in the search box
    // offers a creation row whose chip already carries the full goal text.
    // Duplicate picks then attach identical content — no conflicting
    // instructions, and no "type the objective in the composer" hop. The
    // generic compose-then-send flow stays available via /goal.
    const queryObjective = needle.length >= 2 ? query.trim() : null;
    const createItem = queryObjective
      ? [
          {
            id: `goal-create-${queryObjective}`,
            identifier: "new",
            title: zh() ? `创建目标：${queryObjective}` : `Create goal: ${queryObjective}`,
            subtitle: zh() ? "发送后接收者立即开始推进" : "the receiving agent starts on send",
            url: "paseo://goal/new",
            text: [
              `[goal-command] This message carries a NEW GOAL: "${queryObjective}"`,
              "Call your set_goal tool now with exactly this objective, then start working toward it.",
              `本条消息附带新目标：「${queryObjective}」。请立即用 set_goal 工具按此目标设定，然后开始推进。`,
            ].join("\n"),
            resourceType: "goal",
            contextKind: "chat_history",
          } as never,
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
            subtitle: `${goal.status} · ${goal.nudges}/${goal.maxNudges === 0 ? "∞" : goal.maxNudges}`,
            url: `paseo://agent/${goal.agentId}`,
            text: [
              `Goal for agent ${agent} (${goal.agentId}):`,
              `objective: ${goal.objective}`,
              `status: ${goal.status}`,
              // 0 means unlimited — the subtitle already renders ∞, the
              // machine payload must not contradict it with a literal /0.
              `progress: auto-continue ${goal.nudges}/${goal.maxNudges === 0 ? "∞" : goal.maxNudges}`,
            ].join("\n"),
            resourceType: "goal",
            contextKind: "chat_history",
          } as never;
        }),
      ],
    };
  });

  server.handle(goalLocaleRpc, async ({ locale }) => {
    // Detect once, then persist — later reports don't churn the picker language.
    if (autoLocale === null) {
      autoLocale = typeof locale === "string" && locale.toLowerCase().startsWith("zh") ? "zh" : "en";
    }
    return { ok: true };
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

import { useRpc, useTranslation } from "@getpaseo/plugin/client";
import { useEffect, useRef, useState } from "react";
import {
  goalClearRpc,
  goalListRpc,
  goalLocaleRpc,
  goalPauseRpc,
  goalResumeRpc,
  goalUpdateRpc,
  type Goal,
} from "../shared/goal";
import { goalText } from "./i18n";

export const GOAL_POLL_INTERVAL_MS = 4000;

export interface AgentGoalState {
  /** Undefined while the first poll is pending. */
  goal: Goal | null | undefined;
  busy: boolean;
  pause(): void;
  resume(): void;
  clear(): void;
  edit(objective: string, maxNudges?: number): Promise<boolean>;
}

type ListFn = (input: Record<string, never>) => Promise<{ goals: Goal[] }>;

/**
 * One poller per agentId, reference-counted across every mounted surface
 * (composer pill, footer card, popover). Before this cache each hook instance
 * ran its own 4s RPC loop — three surfaces on one agent tripled the traffic.
 * The poll function is captured from the first subscriber's useRpc instance;
 * they all call the same host endpoint, so sharing is behavior-identical.
 */
interface GoalCacheEntry {
  goal: Goal | null | undefined;
  subscribers: Set<(goal: Goal | null | undefined) => void>;
  timer: ReturnType<typeof setInterval> | null;
  list: ListFn | null;
  /** Monotonic per response; publications older than the latest seen are dropped. */
  epoch: number;
}

const cache = new Map<string, GoalCacheEntry>();

function entryFor(agentId: string): GoalCacheEntry {
  let entry = cache.get(agentId);
  if (!entry) {
    entry = { goal: undefined, subscribers: new Set(), timer: null, list: null, epoch: 0 };
    cache.set(agentId, entry);
  }
  return entry;
}

function publish(agentId: string, goals: Goal[], epoch: number): void {
  const entry = cache.get(agentId);
  if (!entry) {
    return;
  }
  // Drop stale responses: a poll in flight while the user cleared the goal
  // resolves after the action's refresh and would resurrect it for a full
  // interval. RPC responses carry no timestamps, so order is tracked locally.
  if (epoch < entry.epoch) {
    return;
  }
  entry.epoch = epoch;
  entry.goal = goals.find((g) => g.agentId === agentId) ?? null;
  for (const notify of entry.subscribers) {
    notify(entry.goal);
  }
}

let nextEpoch = 1;

async function pollNow(agentId: string): Promise<void> {
  const entry = cache.get(agentId);
  if (!entry?.list) {
    return;
  }
  const epoch = nextEpoch++;
  try {
    const result = await entry.list({});
    publish(agentId, result.goals, epoch);
  } catch {
    // Poll again next tick; the host may still be connecting.
  }
}

function subscribe(agentId: string, list: ListFn, notify: (goal: Goal | null | undefined) => void): () => void {
  const entry = entryFor(agentId);
  entry.list = list;
  entry.subscribers.add(notify);
  if (entry.goal !== undefined) {
    notify(entry.goal);
  }
  if (!entry.timer) {
    void pollNow(agentId);
    entry.timer = setInterval(() => void pollNow(agentId), GOAL_POLL_INTERVAL_MS);
  }
  return () => {
    entry.subscribers.delete(notify);
    if (entry.subscribers.size === 0) {
      if (entry.timer) {
        clearInterval(entry.timer);
        entry.timer = null;
      }
      // Drop the cached value with the last subscriber: remounting hours
      // later must not flash a goal that was cleared in the meantime with
      // live pause/resume buttons until the first poll corrects it.
      entry.goal = undefined;
      // Delete the entry itself: the Map is keyed per agentId and agents are
      // unbounded in a long session (archived agents, workspaces browsed
      // once). Without removal every agent ever viewed leaks a permanent
      // entry. entryFor re-creates on demand — deletion is free.
      cache.delete(agentId);
    }
  };
}

/** Push a fresh goal list into every subscriber of every agent — actions call this after mutating. */
function republishAll(goals: Goal[]): void {
  const epoch = nextEpoch++;
  for (const agentId of cache.keys()) {
    publish(agentId, goals, epoch);
  }
}

/** Live goal for one agent, plus lifecycle actions. Shared per-agent polling; refreshes after every action. */
export function useAgentGoal(agentId: string): AgentGoalState {
  const list = useRpc(goalListRpc);
  const localeRpc = useRpc(goalLocaleRpc);
  const { locale } = useTranslation(goalText);
  const pauseRpc = useRpc(goalPauseRpc);
  const resumeRpc = useRpc(goalResumeRpc);
  const clearRpc = useRpc(goalClearRpc);
  const updateRpc = useRpc(goalUpdateRpc);
  const listRef = useRef(list);
  listRef.current = list;
  const [goal, setGoal] = useState<Goal | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void localeRpc({ locale }).catch(() => {});
  }, [locale]);

  useEffect(() => subscribe(agentId, (input) => listRef.current(input), setGoal), [agentId]);

  const refresh = async () => {
    try {
      const result = await listRef.current({});
      republishAll(result.goals);
    } catch {
      // Ignore transient failures.
    }
  };

  const run = (action: (input: { agentId: string }) => Promise<unknown>) => {
    setBusy(true);
    void action({ agentId })
      .catch(() => {
        // Failure surfaces on the next poll.
      })
      .finally(async () => {
        await refresh();
        setBusy(false);
      });
  };

  return {
    goal,
    busy,
    pause: () => run(pauseRpc),
    resume: () => run(resumeRpc),
    clear: () => run(clearRpc),
    edit: async (objective: string, maxNudges?: number) => {
      setBusy(true);
      try {
        await updateRpc({ agentId, objective, ...(maxNudges !== undefined ? { maxNudges } : {}) });
        await refresh();
        return true;
      } catch {
        return false;
      } finally {
        setBusy(false);
      }
    },
  };
}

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

/** Live goal for one agent, plus lifecycle actions. Refreshes after every action. */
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

  useEffect(() => {
    let cancelled = false;
    const tick = async () => {
      try {
        const result = await listRef.current({});
        if (!cancelled) {
          setGoal(result.goals.find((entry) => entry.agentId === agentId) ?? null);
        }
      } catch {
        // Poll again; the host may still be connecting.
      }
    };
    void tick();
    const timer = setInterval(tick, GOAL_POLL_INTERVAL_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [agentId]);

  const run = (action: (input: { agentId: string }) => Promise<unknown>) => {
    setBusy(true);
    void action({ agentId })
      .catch(() => {
        // Server-side notices already explain failures in the timeline.
      })
      .finally(async () => {
        try {
          const result = await listRef.current({});
          setGoal(result.goals.find((entry) => entry.agentId === agentId) ?? null);
        } catch {
          // Ignore transient failures.
        }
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
        const result = await listRef.current({});
        setGoal(result.goals.find((entry) => entry.agentId === agentId) ?? null);
        return true;
      } catch {
        return false;
      } finally {
        setBusy(false);
      }
    },
  };
}

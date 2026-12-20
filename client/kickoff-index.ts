import { useRpc } from "@getpaseo/plugin/client";
import { useEffect, useRef } from "react";
import { goalListRpc } from "../shared/goal";
import { GOAL_POLL_INTERVAL_MS } from "./use-agent-goal";

/**
 * Kickoff text index for the timeline transformer: maps exact user-message
 * text → agentId. Transformers must be synchronous, so a background poll
 * (mounted in every contributed component) keeps this index warm. A user
 * message may arrive before the first poll; it renders unbadged until the
 * timeline rebuilds — acceptable one-time cost.
 */
const index = new Map<string, string>();

export function lookupKickoff(text: string): string | null {
  const trimmed = text.trim();
  return index.get(trimmed) ?? null;
}

export function useKickoffIndex(): void {
  const list = useRpc(goalListRpc);
  const listRef = useRef(list);
  listRef.current = list;

  useEffect(() => {
    let cancelled = false;
    const tick = async () => {
      try {
        const result = await listRef.current({});
        if (cancelled) {
          return;
        }
        const next = new Map<string, string>();
        for (const goal of result.goals) {
          if (goal.kickoffText) {
            next.set(goal.kickoffText.trim(), goal.agentId);
          }
        }
        index.clear();
        for (const [text, agentId] of next) {
          index.set(text, agentId);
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
  }, []);
}

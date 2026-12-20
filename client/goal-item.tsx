import type { PluginTimelineItemProps } from "@getpaseo/plugin/client";
import type { GoalItemData } from "../shared/goal";

/**
 * Legacy rows render nothing. The server no longer appends lifecycle rows —
 * goal state lives in the composer card/pill — but timelines written before
 * that change still carry goal-item entries. Without a registered renderer
 * the host shows an unknown-item fallback, so the kind stays registered and
 * collapses to zero height here.
 */
export function GoalItem(_props: PluginTimelineItemProps<GoalItemData>) {
  return null;
}

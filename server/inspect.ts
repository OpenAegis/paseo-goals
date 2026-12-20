import type { AgentTimelineItem } from "@getpaseo/protocol/agent-types";

interface TimelineEntry {
  item: AgentTimelineItem;
}

/**
 * Extracts the assistant's latest output text from a set of timeline entries:
 * everything after the last user message. Non-text items (tool calls, plugin
 * rows) contribute nothing — serializing them as JSON noise pushes a real
 * completion marker out of the scan window when the agent ends its turn with
 * a tool call after printing the marker.
 */
export function latestOutputText(entries: readonly TimelineEntry[]): string {
  let output = "";
  for (const entry of entries) {
    const item = entry.item;
    if (item.type === "user_message") {
      output = "";
    } else if ("text" in item && typeof item.text === "string") {
      output += item.text;
    }
  }
  return output;
}

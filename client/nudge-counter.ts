/** Counter text for a goal, per the counterStyle setting. */
export function formatNudgeCounter(nudges: number, maxNudges: number, style: "fraction" | "compact" | "hidden" = "fraction"): string | null {
  if (style === "hidden") {
    return null;
  }
  if (style === "compact") {
    return `${nudges}${maxNudges === 0 ? "" : `/${maxNudges}`}`;
  }
  return maxNudges === 0 ? `${nudges}/∞` : `${nudges}/${maxNudges}`;
}

/** Objective truncation per the objectiveLength setting (compact surfaces). */
export function truncateObjective(objective: string, length: "short" | "medium" | "long" = "short"): string {
  const limit = length === "short" ? 32 : length === "medium" ? 64 : 140;
  return [...objective].length > limit ? `${[...objective].slice(0, limit).join("")}…` : objective;
}

/** Counter text for a goal: `4/20` for finite limits, `4/∞` for unlimited (maxNudges 0). */
export function formatNudgeCounter(nudges: number, maxNudges: number): string {
  return maxNudges === 0 ? `${nudges}/∞` : `${nudges}/${maxNudges}`;
}

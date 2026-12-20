import type { Goal } from "../shared/goal";

const CJK_PATTERN = /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/;

function usesCJK(text: string): boolean {
  return CJK_PATTERN.test(text);
}

function markerInstructions(zh: boolean): string {
  if (zh) {
    return [
      "目标完全达成时，请在最后一行输出：",
      "<goal-complete/>",
      "确实受阻、需要用户介入时，请在最后一行输出：",
      "<goal-blocked>简短原因</goal-blocked>",
    ].join("\n");
  }
  return [
    "When the objective is fully achieved, end your final message with a line containing exactly:",
    "<goal-complete/>",
    "If you are genuinely stuck and need the user, end with:",
    "<goal-blocked>short reason</goal-blocked>",
  ].join("\n");
}

export function buildContinueMessage(goal: Goal, nudgeNumber: number): string {
  // The kickoff is the user's own `/goal ...` text, so the marker protocol is
  // taught here on every nudge — agents learn it from the first continue.
  if (usesCJK(goal.objective)) {
    return [
      `继续推进目标："${goal.objective}"`,
      `（自动续跑 ${nudgeNumber}/${goal.maxNudges}）`,
      "",
      "目标完全达成时，请在最后一行输出：",
      "<goal-complete/>",
      "确实受阻、需要用户介入时，请在最后一行输出：",
      "<goal-blocked>简短原因</goal-blocked>",
    ].join("\n");
  }
  return [
    `Continue toward the goal: "${goal.objective}"`,
    `(auto-continue ${nudgeNumber}/${goal.maxNudges})`,
    "",
    "When the objective is fully achieved, end your final message with a line containing exactly:",
    "<goal-complete/>",
    "If you are genuinely stuck and need the user, end with:",
    "<goal-blocked>short reason</goal-blocked>",
  ].join("\n");
}

/**
 * Prompt handed to `paseo schedule create`: the objective plus the marker
 * protocol. Scheduled runs are independent of the goal state file — the
 * markers document completion for the run's own transcript.
 */
export function buildScheduledPrompt(objective: string): string {
  const zh = usesCJK(objective);
  const head = zh
    ? [`目标：${objective}`, "", "请完成这个目标。"]
    : [`Objective: ${objective}`, "", "Work toward this objective."];
  return [...head, "", markerInstructions(zh)].join("\n");
}

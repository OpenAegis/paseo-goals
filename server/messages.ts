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

/**
 * Instructions for a new goal, delivered as a text/plain attachment on the
 * user's verbatim `/goal ...` message — the bubble shows only what they
 * typed; the attachment renders as a small chip but still reaches the agent.
 */
export function buildGoalInstructions(goal: Goal): string {
  const body = usesCJK(goal.objective)
    ? [
        "🎯 已进入目标模式（goal mode）。",
        "",
        `目标：${goal.objective}`,
        "",
        goal.maxNudges === 0
          ? `请持续朝这个目标推进。每一轮结束后，我会自动发送"继续"，直到你完成目标（不限次数）。`
          : `请持续朝这个目标推进。每一轮结束后，我会自动发送"继续"，直到你完成目标或达到自动续跑上限（${goal.maxNudges} 次）。`,
        "",
        "注意：用户消息开头可能带有一个 🎯 表情前缀，那是目标模式的显示标记，不属于目标内容；设定目标时忽略它。",
        "",
        markerInstructions(true),
      ].join("\n")
    : [
        "🎯 Goal mode engaged.",
        "",
        `Objective: ${goal.objective}`,
        "",
        goal.maxNudges === 0
          ? `Keep working toward this objective. After each of your turns I will automatically send "continue" until you finish (no limit).`
          : `Keep working toward this objective. After each of your turns I will automatically send "continue" until you finish, or until the auto-continue limit (${goal.maxNudges} times) is reached.`,
        "",
        "Note: the user message may start with a 🎯 emoji prefix. It is a display marker for goal mode, not part of the objective — ignore it when adopting the objective.",
        "",
        markerInstructions(false),
      ].join("\n");
  return body;
}

export function buildContinueMessage(goal: Goal, nudgeNumber: number): string {
  if (usesCJK(goal.objective)) {
    return [
      `继续推进目标："${goal.objective}"`,
      `（自动续跑 ${nudgeNumber}${goal.maxNudges === 0 ? "" : `/${goal.maxNudges}`}）`,
      "",
      "目标完全达成时，请在最后一行输出：",
      "<goal-complete/>",
      "确实受阻、需要用户介入时，请在最后一行输出：",
      "<goal-blocked>简短原因</goal-blocked>",
    ].join("\n");
  }
  return [
    `Continue toward the goal: "${goal.objective}"`,
    `(auto-continue ${nudgeNumber}${goal.maxNudges === 0 ? "" : `/${goal.maxNudges}`})`,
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

import type { Goal } from "../shared/goal";

/**
 * All goal-mode prompts are English-only by design. Bilingual prompts caused
 * real behavioral ambiguity in the field: agents misapplied the markers
 * (emitting <goal-blocked> for partial waits instead of true stalls). One
 * precise English protocol, regardless of the objective's language.
 */

const MARKER_INSTRUCTIONS = [
  "Completion protocol, exactly:",
  "- When the objective is completely finished, call your complete_goal tool. NEVER write <goal-complete/> or any similar tag in your message text — tool calls are the only valid hook.",
  "- Call complete_goal ONLY when everything is done, never for partial progress.",
  "- When you are completely blocked and cannot make any progress without the user, call your block_goal tool with the reason. NEVER write <goal-blocked> tags in your message text.",
  "- Call block_goal ONLY when truly stuck overall — never for items that are merely waiting while other work continues.",
  "- Your visible messages should never contain goal protocol tags of any kind.",
].join("\n");

/**
 * Instructions for a new goal, delivered as a text/plain attachment on the
 * user's verbatim `/goal ...` message — the bubble shows only what they
 * typed; the attachment renders as a small chip but still reaches the agent.
 */
export function buildGoalInstructions(goal: Goal): string {
  return [
    "Goal mode engaged.",
    "",
    `Objective: ${goal.objective}`,
    "",
    goal.maxNudges === 0
      ? `Keep working toward this objective. After each of your turns, a continuation message is sent automatically until you finish (no limit).`
      : `Keep working toward this objective. After each of your turns, a continuation message is sent automatically until you finish or the limit (${goal.maxNudges} continuations) is reached.`,
    "",
    MARKER_INSTRUCTIONS,
  ].join("\n");
}

export function buildContinueMessage(goal: Goal, nudgeNumber: number): string {
  return [
    `Continue toward the goal: "${goal.objective}"`,
    `(auto-continue ${nudgeNumber}${goal.maxNudges === 0 ? "" : `/${goal.maxNudges}`})`,
    "",
    MARKER_INSTRUCTIONS,
  ].join("\n");
}

/**
 * Prompt handed to `paseo schedule create`: the objective plus the marker
 * protocol. Scheduled runs are independent of the goal state file — the
 * markers document completion for the run's own transcript.
 */
export function buildScheduledPrompt(objective: string): string {
  return [`Objective: ${objective}`, "", "Work toward this objective.", "", MARKER_INSTRUCTIONS].join("\n");
}

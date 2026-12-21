import { defineSettings } from "@getpaseo/plugin";
import { z } from "zod";

export const goalSettingsSchema = z.object({
  /**
   * How the goal-mode instructions reach the agent:
   * - `chip`: text/plain attachment on the user's verbatim `/goal ...` message (default)
   * - `hidden`: nothing extra on the kickoff; the agent learns the marker protocol from the first continue message
   * - `inline`: legacy behavior — instructions appended to the message text after the verbatim line
   */
  instructionsDisplay: z.enum(["chip", "hidden", "inline"]).default("chip"),
  /**
   * Where per-agent goal status surfaces in the chat. `pill` (default) anchors
   * in the composer track at every scroll position; `pinned` overlays the
   * single-line card fixed just below the composer pill track (web only, DOM
   * measurement hack; native falls back to the footer placement); `footer`
   * renders at the tail of the scrolling transcript.
   */
  statusPosition: z.enum(["footer", "pill", "pinned"]).default("pill"),
  /**
   * Strip the `🎯 /goal` command text from kickoff bubbles (DOM injection on
   * the native row). false = the verbatim command stays visible.
   */
  hideGoalPrefix: z.boolean().default(true),
  /**
   * How kickoff bubbles are marked as goals: a small caption line below the
   * bubble, a badge chip inside it, or nothing at all.
   */
  sentIndicatorStyle: z.enum(["caption", "badge", "none"]).default("caption"),
  /**
   * Language for server-rendered picker rows: `auto` follows the first
   * client-reported locale (persisted), or force Chinese/English.
   */
  language: z.enum(["auto", "zh", "en"]).default("auto"),
  /** Nudge counter style on the status card: full `n/total`, compact `n`, or hidden. */
  counterStyle: z.enum(["fraction", "compact", "hidden"]).default("fraction"),
  /** Show the uppercase status text next to the status icon (false = icon only). */
  showStatusText: z.boolean().default(true),
  /** Objective truncation length on compact surfaces (pill). */
  objectiveLength: z.enum(["short", "medium", "long"]).default("short"),
  /** Action buttons render text labels instead of icon-only glyphs. */
  buttonLabels: z.boolean().default(false),
  /** Default auto-continue limit for newly created goals without an explicit limit; 0 = unlimited. */
  defaultMaxNudges: z.number().int().min(0).default(0),
});

export const goalSettings = defineSettings({
  id: "display",
  scope: "host",
  version: 2,
  schema: goalSettingsSchema,
  // v1 → v2: the boolean `showSentCaption` became the tri-state
  // `sentIndicatorStyle`. true maps to "caption", false to "none".
  migrate: (stored) => {
    const values = { ...((stored ?? {}) as Record<string, unknown>) };
    if ("showSentCaption" in values && !("sentIndicatorStyle" in values)) {
      values.sentIndicatorStyle = values.showSentCaption ? "caption" : "none";
    }
    delete values.showSentCaption;
    return values;
  },
});

export type GoalSettings = z.infer<typeof goalSettingsSchema>;
export type InstructionsDisplay = GoalSettings["instructionsDisplay"];

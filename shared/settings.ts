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
   * Hide the `/goal` command prefix in the kickoff bubble. true = args verbatim
   * (no prefix); false = full `/goal <args>` text.
   */
  hideGoalPrefix: z.boolean().default(true),
  /**
   * How the "sent as goal" indicator shows: `badge` prepends a compact badge to
   * the kickoff message itself (timeline transformer); `caption` renders the
   * small caption line below the bubble.
   */
  sentIndicatorStyle: z.enum(["badge", "caption"]).default("badge"),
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
  version: 1,
  schema: goalSettingsSchema,
});

export type GoalSettings = z.infer<typeof goalSettingsSchema>;
export type InstructionsDisplay = GoalSettings["instructionsDisplay"];

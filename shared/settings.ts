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
  /** Where per-agent goal status surfaces in the chat: footer card or composer pill. */
  statusPosition: z.enum(["footer", "pill"]).default("footer"),
});

export const goalSettings = defineSettings({
  id: "display",
  scope: "host",
  version: 1,
  schema: goalSettingsSchema,
});

export type GoalSettings = z.infer<typeof goalSettingsSchema>;
export type InstructionsDisplay = GoalSettings["instructionsDisplay"];

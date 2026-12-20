import { defineRpc } from "@getpaseo/plugin";
import { z } from "zod";

// /goal <objective> in the composer → deliver the objective to the agent as a
// queued prompt. Queue (not interrupt) so a running turn is never hijacked.
export const goalSend = defineRpc({
  name: "goal.send",
  input: z.object({
    agentId: z.string(),
    text: z.string().min(1),
  }),
  output: z.object({ sent: z.boolean() }),
});

// /goal --every 30m <objective> (or --cron) → register a Paseo schedule that
// starts a fresh agent run with the objective on a cadence.
export const scheduleSpec = z.object({
  every: z.string().optional(),
  cron: z.string().optional(),
  timezone: z.string().optional(),
  name: z.string().optional(),
  provider: z.string().optional(),
  mode: z.string().optional(),
  cwd: z.string().optional(),
  maxRuns: z.number().int().positive().optional(),
  expiresIn: z.string().optional(),
  runNow: z.boolean().optional(),
  archiveOnFinish: z.boolean().optional(),
});

export type ScheduleSpec = z.infer<typeof scheduleSpec>;

export const goalSchedule = defineRpc({
  name: "goal.schedule",
  input: z.object({
    spec: scheduleSpec,
    prompt: z.string().min(1),
  }),
  output: z.object({
    id: z.string().nullable(),
    name: z.string().nullable(),
  }),
});

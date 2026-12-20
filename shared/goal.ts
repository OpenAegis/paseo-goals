import { defineRpc } from "@getpaseo/plugin";
import { z } from "zod";

export const GOAL_ITEM_KIND = "goal-command";
export const GOAL_ITEM_VERSION = 1;
/** 0 means unlimited auto-continue. */
export const DEFAULT_MAX_NUDGES = 0;
export const MAX_CONSECUTIVE_FAILURES = 3;

export const goalStatusSchema = z.enum(["active", "paused", "completed", "blocked"]);
export type GoalStatus = z.infer<typeof goalStatusSchema>;

export const goalSchema = z.object({
  agentId: z.string(),
  agentTitle: z.string().optional(),
  objective: z.string(),
  status: goalStatusSchema,
  createdAt: z.string(),
  updatedAt: z.string(),
  nudges: z.number().int().min(0),
  maxNudges: z.number().int().min(0),
  consecutiveFailures: z.number().int().min(0),
  completedAt: z.string().optional(),
  blockedReason: z.string().optional(),
  pausedReason: z.string().optional(),
  /** Exact text of the kickoff user message; the timeline transformer matches it for the badge indicator. */
  kickoffText: z.string().optional(),
});
export type Goal = z.infer<typeof goalSchema>;

export const goalItemPhaseSchema = z.enum([
  "set",
  "status",
  "nudge",
  "complete",
  "blocked",
  "paused",
  "resumed",
  "cleared",
  "failed",
  "limit",
  "scheduled",
  "edited",
  "notice",
]);
export type GoalItemPhase = z.infer<typeof goalItemPhaseSchema>;

export const goalItemDataSchema = z.object({
  phase: goalItemPhaseSchema,
  objective: z.string().optional(),
  status: goalStatusSchema.optional(),
  nudges: z.number().optional(),
  maxNudges: z.number().optional(),
  reason: z.string().optional(),
});
export type GoalItemData = z.infer<typeof goalItemDataSchema>;

const goalResultSchema = z.object({
  ok: z.boolean(),
  goal: goalSchema.nullable(),
});

export const goalSetRpc = defineRpc({
  name: "goal.set",
  input: z.object({
    agentId: z.string(),
    agentTitle: z.string().optional(),
    objective: z.string(),
    maxNudges: z.number().int().min(0).optional(),
    /** The user's verbatim input including the `/goal` prefix — stored and rendered as-is in the native bubble. */
    sourceText: z.string().min(1),
  }),
  output: goalResultSchema,
});

export const goalStatusRpc = defineRpc({
  name: "goal.status",
  input: z.object({ agentId: z.string() }),
  output: goalResultSchema,
});

export const goalClearRpc = defineRpc({
  name: "goal.clear",
  input: z.object({ agentId: z.string() }),
  output: goalResultSchema,
});

export const goalPauseRpc = defineRpc({
  name: "goal.pause",
  input: z.object({ agentId: z.string() }),
  output: goalResultSchema,
});

export const goalUpdateRpc = defineRpc({
  name: "goal.update",
  input: z.object({
    agentId: z.string(),
    objective: z.string().min(1),
    /** Optional new auto-continue limit; 0 = unlimited. */
    maxNudges: z.number().int().min(0).optional(),
  }),
  output: goalResultSchema,
});

export const goalResumeRpc = defineRpc({
  name: "goal.resume",
  input: z.object({ agentId: z.string() }),
  output: goalResultSchema,
});

export const goalListRpc = defineRpc({
  name: "goal.list",
  input: z.object({}),
  output: z.object({ goals: z.array(goalSchema) }),
});

export const scheduleSpecSchema = z.object({
  every: z.string().optional(),
  cron: z.string().optional(),
  timezone: z.string().optional(),
  name: z.string().optional(),
  provider: z.string().optional(),
  mode: z.string().optional(),
  cwd: z.string().optional(),
  maxRuns: z.number().int().positive().optional(),
  expiresIn: z.string().optional(),
});
export type ScheduleSpec = z.infer<typeof scheduleSpecSchema>;

export const goalScheduleRpc = defineRpc({
  name: "goal.schedule",
  input: z.object({
    agentId: z.string(),
    agentTitle: z.string().optional(),
    spec: scheduleSpecSchema,
    objective: z.string(),
  }),
  output: z.object({
    ok: z.boolean(),
    id: z.string().nullable(),
    name: z.string().nullable(),
    error: z.string().nullable(),
  }),
});

export const goalLocaleRpc = defineRpc({
  name: "goal.locale",
  input: z.object({ locale: z.string() }),
  output: z.object({ ok: z.boolean() }),
});

import type { ScheduleSpec } from "./goal";

export type GoalCommand =
  | { action: "set"; objective: string; maxNudges?: number }
  | { action: "schedule"; spec: ScheduleSpec; objective: string }
  | { action: "status" | "pause" | "resume" | "clear" };

const SUBCOMMANDS: Record<string, "status" | "pause" | "resume" | "clear"> = {
  status: "status",
  pause: "pause",
  resume: "resume",
  clear: "clear",
  stop: "clear",
  off: "clear",
  cancel: "clear",
};

const VALUE_FLAGS: Record<string, true> = {
  every: true,
  cron: true,
  timezone: true,
  name: true,
  provider: true,
  mode: true,
  cwd: true,
  "max-runs": true,
  "expires-in": true,
  max: true,
};

function camelFlag(flag: string): string {
  return flag.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase());
}

/**
 * Parses the `/goal` argument string.
 *
 *   /goal <objective>                      → set a persistent goal
 *   /goal --max=20 <objective>             → set with a custom nudge limit (0 = unlimited, the default)
 *   /goal status|pause|resume|clear        → lifecycle subcommands
 *   /goal --every 30m [flags] <objective>  → recurring scheduled goal
 *   /goal --cron "0 9 * * *" <objective>   → cron scheduled goal
 */
/**
 * Quote-aware tokenization: cron expressions contain spaces (`0 9 * * *`)
 * and only survive as a single token when quoted. Double quotes are stripped;
 * unquoted input splits on whitespace as before.
 */
function tokenize(raw: string): string[] {
  const tokens: string[] = [];
  const pattern = /"([^"]*)"|(\S+)/g;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(raw)) !== null) {
    tokens.push(match[1] ?? match[2]!);
  }
  return tokens;
}

export function parseGoalCommand(raw: string): GoalCommand {
  const tokens = tokenize(raw.trim()).filter(Boolean);
  const spec: Record<string, unknown> = {};
  const words: string[] = [];
  let maxNudges: number | undefined;

  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i]!;
    const eq = token.startsWith("--") ? token.indexOf("=") : -1;
    const flag = eq > 0 ? token.slice(2, eq) : token.startsWith("--") ? token.slice(2) : "";
    if (flag && VALUE_FLAGS[flag]) {
      const value = eq > 0 ? token.slice(eq + 1) : tokens[++i] ?? "";
      if (value === "") {
        throw new Error(`Missing value for --${flag}`);
      }
      if (flag === "max") {
        const n = Number(value);
        if (!Number.isInteger(n) || n < 0) {
          throw new Error("--max must be a non-negative integer (0 = unlimited)");
        }
        maxNudges = n;
      } else if (flag === "max-runs") {
        const n = Number(value);
        if (!Number.isInteger(n) || n <= 0) {
          throw new Error("--max-runs must be a positive integer");
        }
        spec[camelFlag(flag)] = n;
      } else {
        spec[camelFlag(flag)] = value;
      }
      continue;
    }
    if (token.startsWith("--")) {
      throw new Error(`Unknown flag: ${token}`);
    }
    words.push(token);
  }

  const text = words.join(" ").trim();
  const lower = text.toLowerCase();

  // Bare subcommand or empty input (flags turn the text into an objective).
  const subcommand = SUBCOMMANDS[lower];
  if (subcommand && Object.keys(spec).length === 0 && maxNudges === undefined) {
    return { action: subcommand };
  }
  if (text === "") {
    if (spec.every || spec.cron) throw new Error("Missing objective for scheduled goal");
    if (Object.keys(spec).length > 0 || maxNudges !== undefined) {
      throw new Error("Usage: /goal <objective> · /goal status|pause|resume|clear · /goal --every 30m <objective>");
    }
    return { action: "status" };
  }

  if (spec.every || spec.cron) {
    if (spec.every && spec.cron) {
      throw new Error("Use either --every or --cron, not both.");
    }
    // Fail at parse time, not after send: the CLI rejects garbage cadences,
    // but the user only sees that error after the message is already posted.
    // Compound durations are valid syntax (1h30m); whether the cadence is
    // cron-representable is the CLI's own validation, not ours.
    if (spec.every && !/^(\d+[smhd])+$/.test(spec.every as string)) {
      throw new Error("--every needs a duration like 30m, 2h, 1d, 45s, 1h30m");
    }
    if (spec.every) {
      // The CLI converts --every to five-field cron, which can only represent
      // divisors of the hour or the day (measured against real CLI behavior:
      // 20m/30m/2h/1d pass, 45m/90m/40m/7h/3d are UNREPRESENTABLE). Catching
      // it here keeps the failure before the kickoff sends.
      const unitMs: Record<string, number> = { s: 1000, m: 60000, h: 3600000, d: 86400000 };
      let minutes = 0;
      let seconds = 0;
      for (const match of (spec.every as string).matchAll(/(\d+)([smhd])/g)) {
        const n = Number(match[1]);
        if (match[2] === "s") seconds += n;
        else minutes += (n * unitMs[match[2]!]!) / 60000;
      }
      // Measured rule: minutes must divide 60 (minute-field stepping) or be a
      // whole number of hours dividing 24 (hour-field stepping). 90m fails
      // despite dividing 1440 — cron has no 90-minute field.
      const asHours = minutes / 60;
      const representable =
        seconds === 0 &&
        minutes > 0 &&
        (60 % minutes === 0 || (Number.isInteger(asHours) && 24 % asHours === 0));
      if (!representable) {
        throw new Error(
          `--every ${spec.every} cannot be represented as a cron schedule — use a divisor of the hour/day (20m, 30m, 1h, 2h, 6h, 1d) or pass --cron directly`,
        );
      }
    }
    if (spec.cron && (spec.cron as string).trim().split(/\s+/).length !== 5) {
      throw new Error('--cron needs a 5-field expression, e.g. "0 9 * * *"');
    }
    if (maxNudges !== undefined) {
      throw new Error("--max does not apply to scheduled goals (each run starts a fresh goal).");
    }
    return { action: "schedule", spec: spec as ScheduleSpec, objective: text };
  }

  // No `set` prefix stripping: "/goal set up the deployment" is natural
  // English for an objective, and hijacking the leading verb corrupts it
  // into "up the deployment". Everything after /goal IS the objective.
  // (text is non-empty here — the empty case returned `status` above.)
  return { action: "set", objective: text, maxNudges };
}

import type { PluginClientContext } from "@getpaseo/plugin/client";
import { goalSchedule, goalSend } from "./shared/goal";
import type { ScheduleSpec } from "./shared/goal";

// Flags that take a value; everything else is part of the objective prompt.
const VALUE_FLAGS = new Set([
  "every", "cron", "timezone", "name", "provider", "mode", "cwd",
  "max-runs", "expires-in",
]);
const BOOL_FLAGS = new Set(["run-now", "no-archive-on-finish"]);

interface ParsedArgs {
  spec: ScheduleSpec
  prompt: string
}

function parseArgs(args: string): ParsedArgs {
  const tokens = args.trim().split(/\s+/).filter(Boolean);
  const spec: Record<string, unknown> = {};
  const promptParts: string[] = [];
  let i = 0;
  while (i < tokens.length) {
    const tok = tokens[i]!;
    if (tok.startsWith("--")) {
      const flag = tok.slice(2);
      if (VALUE_FLAGS.has(flag)) {
        const value = tokens[++i];
        if (value === undefined) throw new Error(`Missing value for --${flag}`);
        spec[flag === "max-runs" ? "maxRuns" : flag.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase())] =
          flag === "max-runs" ? Number(value) : value;
        i++;
        continue;
      }
      if (BOOL_FLAGS.has(flag)) {
        spec[flag === "no-archive-on-finish" ? "archiveOnFinish" : flag.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase())] =
          flag === "no-archive-on-finish" ? false : true;
        i++;
        continue;
      }
      throw new Error(`Unknown flag: --${flag}`);
    }
    promptParts.push(tok);
    i++;
  }
  const prompt = promptParts.join(" ");
  if (!prompt) throw new Error("Usage: /goal [--every 30m|--cron <expr>] [--name n] [--provider p] [--cwd d] [--max-runs n] <objective>");
  if (spec.every && spec.cron) throw new Error("Use either --every or --cron, not both.");
  return { spec: spec as ScheduleSpec, prompt };
}

export default function contribute(client: PluginClientContext) {
  client.addSlashCommand({
    name: "goal",
    description: "Send an objective to this agent, or schedule recurring agent runs with --every/--cron",
    argumentHint: "[--every 30m|--cron <expr>] [--name n] [--provider p] [--cwd d] [--max-runs n] <objective>",
    context: "agent",
    async onSubmit({ args, agent, rpc }) {
      const { spec, prompt } = parseArgs(args);
      if (spec.every || spec.cron) {
        // `paseo schedule create` requires a provider; default to the current
        // agent's so /goal --every inherits whatever is running this session.
        await rpc(goalSchedule, { spec: { provider: agent.provider, ...spec }, prompt });
        return;
      }
      await rpc(goalSend, { agentId: agent.id, text: prompt });
    },
  });
  return () => {};
}

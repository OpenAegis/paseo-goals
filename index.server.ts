import type { PluginServerContext } from "@getpaseo/plugin/server";
import { execCommand } from "@getpaseo/plugin/server";
import { goalSchedule, goalSend } from "./shared/goal";

export default function contribute(server: PluginServerContext) {
  server.handle(goalSend, async ({ agentId, text }, { paseo }) => {
    await paseo.agents.ref(agentId).send(text, { activeTurnBehavior: "queue" });
    return { sent: true };
  });

  server.handle(goalSchedule, async ({ spec, prompt }) => {
    const args = ["schedule", "create"];
    if (spec.every) args.push("--every", spec.every);
    if (spec.cron) args.push("--cron", spec.cron);
    if (spec.timezone) args.push("--timezone", spec.timezone);
    if (spec.name) args.push("--name", spec.name);
    if (spec.provider) args.push("--provider", spec.provider);
    if (spec.mode) args.push("--mode", spec.mode);
    if (spec.cwd) args.push("--cwd", spec.cwd);
    if (spec.maxRuns !== undefined) args.push("--max-runs", String(spec.maxRuns));
    if (spec.expiresIn) args.push("--expires-in", spec.expiresIn);
    if (spec.runNow) args.push("--run-now");
    if (spec.archiveOnFinish === false) args.push("--no-archive-on-finish");
    args.push("--json", prompt);

    const { stdout } = await execCommand("paseo", args);
    let id: string | null = null;
    let name: string | null = null;
    try {
      const parsed = JSON.parse(stdout) as { id?: string, name?: string };
      id = parsed.id ?? null;
      name = parsed.name ?? null;
    }
    catch {
      // Non-JSON output: the schedule was still created; report without ids.
    }
    return { id, name };
  });

  return () => {};
}

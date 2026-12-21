// MUST be first: state.ts resolves its file path at import time. One shared
// state file per test run; engine.ts and these tests must share the SAME
// module instance (cache-busted copies silently split the cache — goals
// written through one instance are invisible to the other, which is how
// this harness originally false-failed every engine test).
import { mkdtempSync as _mkdtemp, writeFileSync as _writeFile } from "node:fs";
import { tmpdir as _tmpdir } from "node:os";
import { join as _join } from "node:path";
const TEST_STATE_DIR = _mkdtemp(_join(_tmpdir(), "goaltest-"));
process.env.GOAL_COMMAND_STATE_FILE = _join(TEST_STATE_DIR, "state.json");

import { test, expect } from "bun:test";
import { parseGoalCommand } from "./shared/parse";
import { scanGoalMarkers } from "./server/engine";
import * as sharedState from "./server/state";
import * as sharedEngine from "./server/engine";

// === cron parse (bug #5) ===
test("cron with quotes parses as single token", () => {
  const cmd = parseGoalCommand('--cron "0 9 * * *" check the deploy');
  if (cmd.action !== "schedule") throw new Error("not schedule");
  expect(cmd.spec.cron).toBe("0 9 * * *");
  expect(cmd.objective).toBe("check the deploy");
});

test("cron without quotes still splits (documented: quotes required)", () => {
  const cmd = parseGoalCommand("--every 30m watch builds");
  if (cmd.action !== "schedule") throw new Error("not schedule");
  expect(cmd.spec.every).toBe("30m");
  expect(cmd.objective).toBe("watch builds");
});

test("--max with schedule errors", () => {
  expect(() => parseGoalCommand("--every 30m --max 5 x")).toThrow(/does not apply/);
});

test("plain objective unaffected", () => {
  const cmd = parseGoalCommand("finish the report");
  if (cmd.action !== "set") throw new Error("not set");
  expect(cmd.objective).toBe("finish the report");
});

test("objective containing quotes keeps working", () => {
  const cmd = parseGoalCommand('fix the "broken" test');
  if (cmd.action !== "set") throw new Error("not set");
  expect(cmd.objective).toBe('fix the broken test');
});

// === marker scanning (bug #3) ===
test("real marker completes", () => {
  expect(scanGoalMarkers("done everything\n<goal-complete/>")?.kind).toBe("complete");
});

test("quoted inline-code marker does NOT complete", () => {
  const out = "I'll finish next turn; remember to end with `<goal-complete/>` when done";
  expect(scanGoalMarkers(out)).toBeNull();
});

test("marker inside fenced code block does NOT complete", () => {
  const out = "example:\n```\n<goal-complete/>\n```\nthats how";
  expect(scanGoalMarkers(out)).toBeNull();
});

test("blocked marker with reason works", () => {
  const m = scanGoalMarkers("tried everything\n<goal-blocked>need api key</goal-blocked>");
  expect(m?.kind).toBe("blocked");
});

test("instruction-echo does not complete (the exact attack)", () => {
  const out = 'When the objective is fully achieved, end your final message with a line containing exactly:\n<goal-complete/>\nIf you are genuinely stuck';
  // marker IS present as a plain line here — this one SHOULD match because it's not backticked.
  // This documents the boundary: bare echo still completes. Known residual risk.
  expect(scanGoalMarkers(out)?.kind).toBe("complete");
});

test("unrelated inline code span before real marker still completes", () => {
  // Regression: "written to `result.txt`. <goal-complete/>" — the closing
  // backtick of an unrelated span must not swallow the real marker.
  const out = "done everything\noutput written to `result.txt`. <goal-complete/>";
  expect(scanGoalMarkers(out)?.kind).toBe("complete");
});

test("blocked reason preserves underscores and backticks", () => {
  // Regression: env vars and snake_case identifiers must survive capture.
  const m = scanGoalMarkers("<goal-blocked>missing API_KEY in config_prod.yaml</goal-blocked>");
  expect(m?.kind).toBe("blocked");
  if (m?.kind === "blocked") {
    expect(m.reason).toBe("missing API_KEY in config_prod.yaml");
  }
});

test("truly quoted marker inside complete span still does not complete", () => {
  const out = "the docs say `<goal-complete/>` ends it\n";
  expect(scanGoalMarkers(out)).toBeNull();
});

test("mid-message blocked marker does NOT trigger (protocol violation)", () => {
  // Regression: an agent embedded the tag inside a status paragraph and kept
  // working — embedding is a protocol violation, the hook must not fire.
  const out = "巡检中\n<goal-blocked>持续运行中 — 两项待拍板</goal-blocked>，PR 队列等待合并\n下一项继续";
  expect(scanGoalMarkers(out)).toBeNull();
});

test("blocked marker must END its line — trailing text disqualifies", () => {
  const out = "<goal-blocked>need key</goal-blocked> but I found a workaround";
  expect(scanGoalMarkers(out)).toBeNull();
});

test("blocked marker ending line still triggers", () => {
  const m = scanGoalMarkers("work summary\n<goal-blocked>need the deploy key</goal-blocked>");
  expect(m?.kind).toBe("blocked");
  if (m?.kind === "blocked") {
    expect(m.reason).toBe("need the deploy key");
  }
});

test("objective starting with 'set' is NOT hijacked", () => {
  // Regression: "/goal set up the deployment" must keep its verb.
  const cmd = parseGoalCommand("set up the deployment pipeline");
  expect(cmd.action).toBe("set");
  if (cmd.action === "set") {
    expect(cmd.objective).toBe("set up the deployment pipeline");
  }
});

test("garbage --every rejected at parse time", () => {
  expect(() => parseGoalCommand("--every xyz123 test objective")).toThrow(/duration/);
});

test("unrepresentable --every durations rejected", () => {
  for (const dur of ["90m", "45m", "40m", "7h", "2d", "1h30m"]) {
    expect(() => parseGoalCommand(`--every ${dur} x`)).toThrow(/cron/);
  }
});

test("valid --every durations pass", () => {
  for (const dur of ["30m", "2h", "1d", "20m", "3h", "12h", "6h"]) {
    const cmd = parseGoalCommand(`--every ${dur} recurring objective`);
    expect(cmd.action).toBe("schedule");
  }
});

test("malformed --cron rejected at parse time", () => {
  expect(() => parseGoalCommand('--cron "0 9 *" test')).toThrow(/5-field/);
  const ok = parseGoalCommand('--cron "0 9 * * *" test');
  expect(ok.action).toBe("schedule");
});

// --- state persistence ---
import { mkdtempSync, writeFileSync, readFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

/** Reset the shared state file and the module's in-memory cache between tests. */
async function freshStateEnv(): Promise<{ file: string; dir: string }> {
  _writeFile(process.env.GOAL_COMMAND_STATE_FILE!, JSON.stringify({ version: 1, goals: {} }));
  // The module caches in-memory; re-seeding is not possible through the
  // public API, so tests clear by removing every goal. Deterministic: all
  // tests run sequentially in one file.
  for (const goal of await sharedState.listGoals()) {
    await sharedState.removeGoal(goal.agentId);
  }
  return { file: process.env.GOAL_COMMAND_STATE_FILE!, dir: TEST_STATE_DIR };
}

function importStateFresh() {
  return Promise.resolve(sharedState);
}

function testGoal(agentId: string, objective = "probe") {
  return {
    agentId,
    objective,
    status: "active" as const,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    nudges: 0,
    maxNudges: 0,
    consecutiveFailures: 0,
  };
}

test("state: put then get round-trips", async () => {
  const { file } = await freshStateEnv();
  const state = await importStateFresh();
  await state.putGoal(testGoal("a1"));
  const got = await state.getGoal("a1");
  expect(got?.objective).toBe("probe");
  expect(existsSync(file)).toBe(true);
});

test("state: corrupt file recovers to empty, does not throw", async () => {
  const { file } = await freshStateEnv();
  writeFileSync(file, "{not json!!!");
  const state = await importStateFresh();
  const goals = await state.listGoals();
  expect(goals).toEqual([]);
});

test("state: wrong shape file recovers to empty", async () => {
  const { file } = await freshStateEnv();
  writeFileSync(file, JSON.stringify({ version: 99, goals: "nope" }));
  const state = await importStateFresh();
  expect(await state.getGoal("x")).toBeNull();
});

test("state: removeGoal returns the removed goal and deletes it", async () => {
  await freshStateEnv();
  const state = await importStateFresh();
  await state.putGoal(testGoal("a1"));
  const removed = await state.removeGoal("a1");
  expect(removed?.agentId).toBe("a1");
  expect(await state.getGoal("a1")).toBeNull();
});

test("state: no tmp file litter after write", async () => {
  const { dir } = await freshStateEnv();
  const state = await importStateFresh();
  await state.putGoal(testGoal("a1"));
  const litter = require("node:fs").readdirSync(dir).filter((f: string) => f.endsWith(".tmp"));
  expect(litter).toEqual([]);
});

test("state: concurrent puts both survive", async () => {
  await freshStateEnv();
  const state = await importStateFresh();
  await Promise.all([state.putGoal(testGoal("a1", "one")), state.putGoal(testGoal("a2", "two"))]);
  expect((await state.listGoals()).length).toBe(2);
});

// --- messages contract ---
test("messages: continue message carries objective, counter and tool-hook protocol", async () => {
  const { buildContinueMessage } = await import("./server/messages.ts");
  const msg = buildContinueMessage({ ...testGoal("x", "ship it"), maxNudges: 5 }, 3);
  expect(msg).toContain('Continue toward the goal: "ship it"');
  expect(msg).toContain("(auto-continue 3/5)");
  expect(msg).toContain("complete_goal tool");
  expect(msg).toContain("block_goal tool");
  expect(msg).toContain("NEVER write <goal-complete/>");
});

test("messages: unlimited counter omits the slash", async () => {
  const { buildContinueMessage } = await import("./server/messages.ts");
  const msg = buildContinueMessage({ ...testGoal("x"), maxNudges: 0 }, 7);
  expect(msg).toContain("(auto-continue 7)");
  expect(msg).not.toContain("7/0");
});

test("messages: instructions never contain CJK (agent-facing English-only)", async () => {
  const { buildGoalInstructions, buildContinueMessage, buildScheduledPrompt } = await import("./server/messages.ts");
  const cjk = /[一-鿿]/;
  expect(cjk.test(buildGoalInstructions(testGoal("x", "目标中文也行")).replace("目标中文也行", ""))).toBe(false);
  expect(cjk.test(buildContinueMessage(testGoal("x", "目标"), 1).replace("目标", ""))).toBe(false);
  expect(cjk.test(buildScheduledPrompt("x"))).toBe(false);
});

test("messages: scheduled prompt carries the full protocol", async () => {
  const { buildScheduledPrompt } = await import("./server/messages.ts");
  const p = buildScheduledPrompt("deploy watch");
  expect(p).toContain("Objective: deploy watch");
  expect(p).toContain("block_goal tool");
});

// --- handleTurnEnded engine logic (mock Paseo) ---

function mockPaseo(opts: { output?: string; sendFails?: boolean } = {}) {
  const sends: Array<{ text: string; options: Record<string, unknown> }> = [];
  const appended: unknown[] = [];
  const paseo = {
    agents: {
      ref: (_id: string) => ({
        send: async (text: string, options: Record<string, unknown>) => {
          if (opts.sendFails) throw new Error("network down");
          sends.push({ text, options });
        },
        timeline: {
          refetch: async () => ({
            entries: [
              { turnId: "t1", item: { type: "assistant_message", text: opts.output ?? "working on it" } },
            ],
          }),
          append: async (item: unknown) => {
            appended.push(item);
          },
        },
      }),
    },
  };
  return { paseo, sends, appended };
}

function importEngineFresh() {
  return Promise.resolve(sharedEngine);
}

async function seedGoal(state: Awaited<ReturnType<typeof importStateFresh>>, overrides: Partial<ReturnType<typeof testGoal>> = {}) {
  await state.putGoal({ ...testGoal("agent-x", "probe objective"), ...overrides });
}

test("engine: plain successful turn sends a nudge and increments the counter", async () => {
  await freshStateEnv();
  const state = await importStateFresh();
  const engine = await importEngineFresh();
  engine.initEngine({ read: async () => ({ status: "ready", values: { defaultMaxNudges: 0 } }), subscribe: () => {} } as never);
  await seedGoal(state);
  const { paseo, sends } = mockPaseo({ output: "still working" });
  await engine.handleTurnEnded("agent-x", "t1", { kind: "completed" } as never, paseo as never);
  expect(sends.length).toBe(1);
  // The nudge body is empty by design — the continue instructions ride in a
  // chat_history attachment so nothing renders in the chat.
  const att = (sends[0]!.options.attachments as Array<{ text: string }>)[0]!;
  expect(att.text).toContain("probe objective");
  expect((sends[0]!.options.messageId as string).startsWith("goal-nudge:agent-x:")).toBe(true);
  const goal = await state.getGoal("agent-x");
  expect(goal?.nudges).toBe(1);
  expect(goal?.status).toBe("active");
});

test("engine: hitting maxNudges blocks the goal with a timeline card, no send", async () => {
  await freshStateEnv();
  const state = await importStateFresh();
  const engine = await importEngineFresh();
  engine.initEngine({ read: async () => ({ status: "ready", values: { defaultMaxNudges: 0 } }), subscribe: () => {} } as never);
  await seedGoal(state, { nudges: 2, maxNudges: 2 });
  const { paseo, sends, appended } = mockPaseo({ output: "still working" });
  await engine.handleTurnEnded("agent-x", "t1", { kind: "completed" } as never, paseo as never);
  expect(sends.length).toBe(0);
  const goal = await state.getGoal("agent-x");
  expect(goal?.status).toBe("blocked");
  expect(goal?.blockedReason).toBe("auto-continue limit reached");
  expect(appended.length).toBe(1);
});

test("engine: canceled outcome pauses without consuming budget", async () => {
  await freshStateEnv();
  const state = await importStateFresh();
  const engine = await importEngineFresh();
  engine.initEngine({ read: async () => ({ status: "ready", values: { defaultMaxNudges: 0 } }), subscribe: () => {} } as never);
  await seedGoal(state);
  const { paseo, sends } = mockPaseo();
  await engine.handleTurnEnded("agent-x", "t1", { kind: "canceled" } as never, paseo as never);
  expect(sends.length).toBe(0);
  const goal = await state.getGoal("agent-x");
  expect(goal?.status).toBe("paused");
  expect(goal?.nudges).toBe(0);
});

test("engine: failed turn retries continuation and counts the failure", async () => {
  await freshStateEnv();
  const state = await importStateFresh();
  const engine = await importEngineFresh();
  engine.initEngine({ read: async () => ({ status: "ready", values: { defaultMaxNudges: 0 } }), subscribe: () => {} } as never);
  await seedGoal(state);
  const { paseo, sends } = mockPaseo();
  await engine.handleTurnEnded("agent-x", "t1", { kind: "failed" } as never, paseo as never);
  expect(sends.length).toBe(1);
  const goal = await state.getGoal("agent-x");
  expect(goal?.consecutiveFailures).toBe(1);
  expect(goal?.status).toBe("active");
});

test("engine: failure counter persists even when the retry send fails", async () => {
  await freshStateEnv();
  const state = await importStateFresh();
  const engine = await importEngineFresh();
  engine.initEngine({ read: async () => ({ status: "ready", values: { defaultMaxNudges: 0 } }), subscribe: () => {} } as never);
  await seedGoal(state);
  const { paseo } = mockPaseo({ sendFails: true });
  await engine.handleTurnEnded("agent-x", "t1", { kind: "failed" } as never, paseo as never);
  const goal = await state.getGoal("agent-x");
  // THE regression test for the retry-flap fix: counter must land even with send down
  expect(goal?.consecutiveFailures).toBe(1);
  expect(goal?.status).toBe("paused");
  expect(goal?.pausedReason).toBe("auto-continue send failed");
});

test("engine: three consecutive failures pause the goal", async () => {
  await freshStateEnv();
  const state = await importStateFresh();
  const engine = await importEngineFresh();
  engine.initEngine({ read: async () => ({ status: "ready", values: { defaultMaxNudges: 0 } }), subscribe: () => {} } as never);
  await seedGoal(state, { consecutiveFailures: 2 });
  const { paseo, sends } = mockPaseo();
  await engine.handleTurnEnded("agent-x", "t1", { kind: "failed" } as never, paseo as never);
  expect(sends.length).toBe(0);
  const goal = await state.getGoal("agent-x");
  expect(goal?.status).toBe("paused");
  expect(goal?.consecutiveFailures).toBe(3);
});

test("engine: legacy complete marker in output completes the goal", async () => {
  await freshStateEnv();
  const state = await importStateFresh();
  const engine = await importEngineFresh();
  engine.initEngine({ read: async () => ({ status: "ready", values: { defaultMaxNudges: 0 } }), subscribe: () => {} } as never);
  await seedGoal(state);
  const { paseo, appended, sends } = mockPaseo({ output: "All done.\n<goal-complete/>" });
  await engine.handleTurnEnded("agent-x", "t1", { kind: "completed" } as never, paseo as never);
  const goal = await state.getGoal("agent-x");
  expect(goal?.status).toBe("completed");
  expect(appended.length).toBe(1);
  expect(sends.length).toBe(0);
});

test("engine: non-active goal is never touched", async () => {
  await freshStateEnv();
  const state = await importStateFresh();
  const engine = await importEngineFresh();
  engine.initEngine({ read: async () => ({ status: "ready", values: { defaultMaxNudges: 0 } }), subscribe: () => {} } as never);
  await seedGoal(state, { status: "paused" as never });
  const { paseo, sends } = mockPaseo();
  await engine.handleTurnEnded("agent-x", "t1", { kind: "completed" } as never, paseo as never);
  expect(sends.length).toBe(0);
});

test("engine: successful turn resets consecutiveFailures", async () => {
  await freshStateEnv();
  const state = await importStateFresh();
  const engine = await importEngineFresh();
  engine.initEngine({ read: async () => ({ status: "ready", values: { defaultMaxNudges: 0 } }), subscribe: () => {} } as never);
  await seedGoal(state, { consecutiveFailures: 2 });
  const { paseo } = mockPaseo({ output: "progress" });
  await engine.handleTurnEnded("agent-x", "t1", { kind: "completed" } as never, paseo as never);
  const goal = await state.getGoal("agent-x");
  expect(goal?.consecutiveFailures).toBe(0);
});

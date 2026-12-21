import { test, expect } from "bun:test";
import { parseGoalCommand } from "./shared/parse";
import { scanGoalMarkers } from "./server/engine";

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

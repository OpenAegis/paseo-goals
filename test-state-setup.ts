/**
 * MUST be the first import in verify.test.ts — ES module evaluation order is
 * import-graph depth-first, and state.ts resolves GOAL_COMMAND_STATE_FILE at
 * module-evaluation time. When the env assignment lived in verify.test.ts
 * itself, the static `import ... from "./server/state"` statements were
 * evaluated BEFORE the assignment ran: STATE_PATH froze to the real
 * production file and every test run wiped live user goals (production
 * incident 2026-12-21: both real goals destroyed, restored from DB evidence).
 * A dedicated first-import module has no such ordering hazard: its body
 * executes before any dependent module.
 */
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export const TEST_STATE_DIR = mkdtempSync(join(tmpdir(), "goaltest-"));
process.env.GOAL_COMMAND_STATE_FILE = join(TEST_STATE_DIR, "state.json");

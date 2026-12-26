/**
 * Import first in verify.test.ts. state.ts resolves both paths and starts
 * legacy migration at module load. Isolate reads, writes and legacy cleanup.
 */
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export const TEST_STATE_DIR = mkdtempSync(join(tmpdir(), "goaltest-"));
process.env.GOALS_STATE_FILE = join(TEST_STATE_DIR, "state.json");
process.env.GOAL_COMMAND_STATE_FILE = join(TEST_STATE_DIR, "legacy.json");

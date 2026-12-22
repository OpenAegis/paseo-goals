import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import type { Goal } from "../shared/goal";

interface StateFile {
  version: 1;
  goals: Record<string, Goal>;
}

// Legacy path for migration from the previous plugin name.
const LEGACY_STATE_PATH =
  process.env.GOAL_COMMAND_STATE_FILE ?? join(homedir(), ".paseo", "plugin-state", "goal-command.json");
// New canonical path.
const STATE_PATH =
  process.env.GOALS_STATE_FILE ?? join(homedir(), ".paseo", "plugin-state", "goals.json");
const LOG_PREFIX = "[goals]";

let cache: StateFile | null = null;
let loading: Promise<StateFile> | null = null;
let writeChain: Promise<void> = Promise.resolve();

async function readState(): Promise<StateFile> {
  try {
    const raw = await readFile(STATE_PATH, "utf8");
    const parsed = JSON.parse(raw) as Partial<StateFile>;
    if (parsed && parsed.version === 1 && parsed.goals && typeof parsed.goals === "object") {
      return { version: 1, goals: parsed.goals };
    }
    console.warn(`${LOG_PREFIX} state file has an unexpected shape; starting fresh`);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code !== "ENOENT") {
      console.warn(`${LOG_PREFIX} could not read state file: ${String(error)}`);
    }
  }
  return { version: 1, goals: {} };
}

// The in-flight load is cached as a PROMISE, not just its result: two
// concurrent first-time mutations must share ONE state object. Caching only
// the resolved value lets both callers pass the null check, each reads its
// own copy of the file, and the two writes land in different objects — one goal
// silently lost (observed in tests: concurrent puts, only one survived).
async function loadState(): Promise<StateFile> {
  if (cache) {
    return cache;
  }
  if (!loading) {
    loading = readState()
      .then((state) => {
        cache = state;
        return state;
      })
      .finally(() => {
        loading = null;
      });
  }
  return loading;
}

function persist(state: StateFile): Promise<void> {
  const snapshot = JSON.stringify(state, null, 2);
  writeChain = writeChain.then(async () => {
    try {
      await mkdir(dirname(STATE_PATH), { recursive: true });
      const tmp = `${STATE_PATH}.${process.pid}.tmp`;
      await writeFile(tmp, snapshot, "utf8");
      await rename(tmp, STATE_PATH);
    } catch (error) {
      console.error(`${LOG_PREFIX} failed to persist state: ${String(error)}`);
    }
  });
  return writeChain;
}

export async function getGoal(agentId: string): Promise<Goal | null> {
  const state = await loadState();
  return state.goals[agentId] ?? null;
}

export async function listGoals(): Promise<Goal[]> {
  const state = await loadState();
  return Object.values(state.goals).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function putGoal(goal: Goal): Promise<Goal> {
  const state = await loadState();
  state.goals[goal.agentId] = goal;
  await persist(state);
  return goal;
}

export async function removeGoal(agentId: string): Promise<Goal | null> {
  const state = await loadState();
  const previous = state.goals[agentId] ?? null;
  if (previous) {
    delete state.goals[agentId];
    await persist(state);
  }
  return previous;
}

// Run migration on module load: merge legacy goals into new file if legacy exists.
async function ensureMigrated(): Promise<void> {
  try {
    const fs = await import("node:fs/promises");
    const legacyExists = await fs.stat(LEGACY_STATE_PATH).then(() => true).catch(() => false);
    if (!legacyExists) return;

    // Read both files
    const [legacyRaw, newRaw] = await Promise.all([
      fs.readFile(LEGACY_STATE_PATH, "utf8").catch(() => null),
      fs.readFile(STATE_PATH, "utf8").catch(() => null),
    ]);

    let legacyGoals: Record<string, Goal> = {};
    let newGoals: Record<string, Goal> = {};

    if (legacyRaw) {
      try {
        const parsed = JSON.parse(legacyRaw) as Partial<StateFile>;
        if (parsed && parsed.version === 1 && parsed.goals) {
          legacyGoals = parsed.goals;
        }
      } catch {}
    }
    if (newRaw) {
      try {
        const parsed = JSON.parse(newRaw) as Partial<StateFile>;
        if (parsed && parsed.version === 1 && parsed.goals) {
          newGoals = parsed.goals;
        }
      } catch {}
    }

    // Merge: legacy wins for overlapping keys (legacy has the true production data)
    const merged = { ...newGoals, ...legacyGoals };
    if (Object.keys(merged).length > Object.keys(newGoals).length) {
      await fs.mkdir(dirname(STATE_PATH), { recursive: true });
      await fs.writeFile(STATE_PATH, JSON.stringify({ version: 1, goals: merged }, null, 2), "utf8");
      console.log(`${LOG_PREFIX} migrated ${Object.keys(legacyGoals).length} goals from legacy state`);
    }
    // Remove legacy after successful merge
    await fs.unlink(LEGACY_STATE_PATH).catch(() => {});
  } catch (e) {
    console.warn(`${LOG_PREFIX} state migration failed: ${String(e)}`);
  }
}
ensureMigrated().catch(() => {});

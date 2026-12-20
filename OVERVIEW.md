# Goal Command

Real goal mode for Paseo: an agent keeps working on one objective across turns until it finishes, gets blocked, or hits a limit — plus recurring scheduled goals on a cadence.

## Features

- **Persistent goals per agent.** `/goal <objective>` stores a goal for the current agent and echoes your original `/goal ...` text to it as the message — the chat bubble shows exactly what you typed. The marker protocol is taught by the auto-continue messages. After every turn the plugin inspects the agent's last output and either nudges it to continue, marks the goal completed, blocked, or paused.
- **Lifecycle subcommands.** `/goal status`, `/goal pause`, `/goal resume`, `/goal clear` (aliases: `stop`, `off`, `cancel`). `/goal` with no arguments shows status.
- **Nudge limit.** Goals auto-continue up to `--max=N` times (default 20, range 1–100). Reaching the limit marks the goal blocked. Three consecutive failed turns pause the goal automatically; a canceled turn pauses it too.
- **Goals screen.** A sidebar "Goals" entry (Target icon) and a Command Center item open a screen listing every goal with status badges, nudge counters, Pause/Resume/Clear buttons, and an "Open agent" jump.
- **Timeline items.** Goal phase events (set, nudge, complete, blocked, paused, resumed, cleared, failed, limit, scheduled, notice) render as compact cards in the agent's timeline.
- **Scheduled goals.** `/goal --every 30m <objective>` or `--cron "0 9 * * *" <objective>` registers a `paseo schedule` that starts a fresh agent run with the objective on that cadence. See flags below.

## Marker protocol

The continue messages instruct the agent to end its final message with exactly one of:

- `<goal-complete/>` — objective fully achieved → goal status `completed`
- `<goal-blocked>reason</goal-blocked>` — genuinely stuck → goal status `blocked` with the reason

The scanner checks the last ~3 non-empty lines of the latest assistant output (markdown/quote decoration stripped). No marker → auto-continue nudge.

## Commands

```
/goal <objective>                                   set/replace this agent's goal
/goal --max=20 <objective>                          custom nudge limit (1–100)
/goal status | pause | resume | clear               lifecycle
/goal --every <dur> [flags] <objective>            recurring scheduled goal
/goal --cron <expr> [flags] <objective>            cron scheduled goal
```

Schedule flags: `--every`, `--cron`, `--timezone`, `--name`, `--provider`, `--mode`, `--cwd`, `--max-runs`, `--expires-in`. `--provider` defaults to the current agent's provider. `--every` and `--cron` are mutually exclusive.

Scheduled goals are independent of the goal state file: each schedule firing spawns a new agent run whose prompt contains the objective plus the marker protocol. Manage them with `paseo schedule list` / `paseo schedule` commands.

## Requirements

- Paseo >= 0.22.1
- The `paseo` CLI on PATH for the `--every`/`--cron` scheduled-goal form (one-shot goals need no CLI)

## State

Goals persist in `~/.paseo/plugin-state/goal-command.json` (atomic tmp+rename writes, cached in memory). Override the path with `GOAL_COMMAND_STATE_FILE`.

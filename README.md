# Goal Command

Real goal mode for Paseo: an agent keeps working on one objective across turns until it finishes, gets blocked, or hits a limit — plus recurring scheduled goals on a cadence.

## Features

- **Persistent goals per agent.** `/goal <objective>` stores a goal for the current agent. The chat message is your verbatim `/goal ...` text; the full goal-mode instructions travel as a text/plain attachment, so the bubble stays clean while the agent still receives the complete protocol. After every turn the plugin inspects the agent's last output and either nudges it to continue, marks the goal completed, blocked, or paused.
- **Lifecycle subcommands.** `/goal status`, `/goal pause`, `/goal resume`, `/goal clear` (aliases: `stop`, `off`, `cancel`). `/goal` with no arguments opens the Goals screen.
- **Auto-continue, unlimited by default.** Goals keep nudging the agent until it completes or gets blocked — no limit unless you pass `--max=N`. A failed turn retries the continuation automatically; three consecutive failures pause the goal, and a canceled turn pauses it too. Continue messages never appear in the chat (erased by a timeline transformer); only the goal status pill/card shows progress.
- **Goals screen.** A sidebar "Goals" entry (Target icon) and a Command Center item open a screen listing every goal with status badges, nudge counters, Pause/Resume/Clear buttons, and an "Open agent" jump.
- **Chat-native UI.** The `/goal` message stays a completely native user bubble — verbatim user text, never transformed (no visible marker at all — row identity comes from the goal-kickoff messageId) (transforms can only replace native rows wholesale, and there is no decoration API, so the native bubble wins). Because the marker is plain message text, a client-side DOM injector can safely rewrite it in place: it strips the `🎯 /goal` command text so only the objective shows, and injects a small "sent as goal" caption inside the native row — both switchable in settings (`hideGoalPrefix`, `showSentCaption`) and live-updating. Injection composes with other plugins: even if another transformer restyles the bubble, the text nodes are the real ones and the injector still finds them (verified against beautiful-chat). Goal instructions delivery is a real transport setting: `chip` sends them as a text attachment (invisible in the bubble — attachments never render in message rows at the protocol level, they only deliver context to the agent), `hidden` sends nothing extra (the agent picks the protocol up from the first auto-continue), `inline` appends them into the message text. A per-agent status control shows the live goal: composer pill (default), scrolling chat footer, or a pinned position (layout-expanding placeholder aligned above the input, no React-node movement) — switchable in settings. Objective editing (inline, no nudge reset), Pause/Resume/Clear from the pill popover or footer. Settings screen with a live interactive preview.
- **Goal attachment source.** The composer "+" menu can attach a structured snapshot of any agent's goal as prompt context. Typing in the picker search box doubles as goal creation: a "Create goal: <query>" row appears, and its attachment chip carries the full instructions as chat-history context — the receiving agent sets it via its add_goal tool while the user bubble shows only what they typed.
- **Clean timeline.** Goal progress lives in the composer card/pill — no timeline rows. Nudge messages are sent with empty display text and render nothing; attachment instructions travel as chat-history context, so user bubbles show exactly what was typed.
- **Scheduled goals.** `/goal --every 30m <objective>` or `--cron "0 9 * * *" <objective>` registers a `paseo schedule` that starts a fresh agent run with the objective on that cadence. See flags below.

## Marker protocol

The continue messages instruct the agent to end its final message with exactly one of:

- `<goal-complete/>` — objective fully achieved → goal status `completed`
- `<goal-blocked>reason</goal-blocked>` — genuinely stuck → goal status `blocked` with the reason

The scanner checks the last ~3 non-empty lines of the latest assistant output (markdown/quote decoration stripped). No marker → auto-continue nudge.

## Commands

```
/goal <objective>                                   set/replace this agent's goal
/goal --max=N <objective>                           cap auto-continues (default: unlimited)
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

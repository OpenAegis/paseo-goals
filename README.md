# Goals

Real goal mode for Paseo: an agent keeps working on one objective across turns until it finishes, gets blocked, or hits a limit — plus recurring scheduled goals on a cadence.

## Features

- **Persistent goals per agent.** `/goal <objective>` stores a goal for the current agent. The chat message is your verbatim `/goal ...` text — the bubble is 100% native, never transformed. The full goal-mode instructions travel as a text/plain attachment (attachments deliver context to the agent but never render in message rows — a protocol-level fact), so the bubble stays clean while the agent receives the complete protocol. After every turn the plugin inspects the agent's last output and either nudges it to continue, or marks the goal completed, blocked, or paused.
- **Lifecycle subcommands.** `/goal status`, `/goal pause`, `/goal resume`, `/goal clear` (aliases: `stop`, `off`, `cancel`). `/goal` with no arguments opens the Goals screen.
- **Auto-continue, unlimited by default.** Goals keep nudging the agent until it completes or gets blocked — no limit unless you pass `--max=N`. A failed turn retries the continuation automatically; three consecutive failures pause the goal, and a canceled turn pauses it too. Continue messages never appear in the chat (erased by a timeline transformer); only the goal status pill/card shows progress.
- **Goals screen.** A sidebar "Goals" entry (Target icon) and a Command Center item open a screen listing every goal with status badges, nudge counters, Pause/Resume/Clear buttons, and an "Open agent" jump.
- **In-bubble goal indicator via DOM injection.** Row identity comes from the `goal-kickoff:` messageId the server stamps (the host mirrors it into `data-history-row-id`), so no visible marker is needed anywhere in the text. A client-side injector scans the chat DOM, optionally strips the `/goal` command text bidirectionally (original text nodes cached — toggling the setting restores them verbatim), and injects the indicator at the position the command occupied: a caption line tucked under the bubble, an inline badge chip, or nothing. All controlled in settings: `hideGoalPrefix`, `sentIndicatorStyle` (caption/badge/none). The injector survives page navigation (observer bound to the immortal document body) and composes with other plugins — verified against beautiful-chat.
- **Goal attachment source.** The composer "+" menu can attach a structured snapshot of any agent's goal as prompt context. Typing in the picker search box doubles as goal creation: a "Create goal: <query>" row appears, and its attachment carries the full instructions — the receiving agent sets it via its `add_goal` tool while the user bubble shows only what they typed.
- **Composer goal card.** Active goals render as a status card pinned above the composer or in the chat footer (settings: `statusPosition` — pill/pinned/footer). Click actions: pause/resume, edit (auto-growing multiline input), clear. The pinned card flattens the host's stacking-context scaffold so its buttons stay clickable.
- **Scheduled goals.** `/goal --every 30m <objective>` or `--cron "0 9 * * *" <objective>` registers a `paseo schedule` that starts a fresh agent run with the objective on that cadence. `--every` cadences are validated at parse time against what cron can represent (minutes must divide 60, or whole hours dividing 24).

## Completion protocol — tool hooks, not text tags

Agents finish or block goals by **calling tools**, never by writing tags in their messages:

- `complete_goal` — objective fully achieved → goal status `completed`. Never for partial progress.
- `block_goal` with a reason — completely stuck, no progress possible without the user → goal status `blocked`. Never for items merely waiting while other work continues.

Tool calls are structured control channels: impossible to misquote, impossible to embed mid-message, and the agent's visible replies stay clean prose. Text tags are structurally ambiguous — the same bytes are chat content and control signal at once, and field evidence showed agents embedding them mid-paragraph. The legacy text scanner remains as a fallback for goals set before the hooks existed, strictened so a marker must end its line; a mid-message embedding never fires.

Every terminal transition (either path) appends a **timeline card** — a bordered block showing the outcome, the objective, and for blocked goals the reason — plus a system notification that opens the agent on tap. Stray legacy tags are scrubbed from the chat display by DOM injection (inline-code quotes survive: discussion about the protocol stays readable).

## Commands

```
/goal <objective>                                   set/replace this agent's goal
/goal --max=N <objective>                           cap auto-continues (default: unlimited)
/goal status | pause | resume | clear               lifecycle
/goal --every <dur> [flags] <objective>             recurring scheduled goal
/goal --cron <expr> [flags] <objective>             cron scheduled goal
```

Schedule flags: `--every`, `--cron`, `--timezone`, `--name`, `--provider`, `--mode`, `--cwd`, `--max-runs`, `--expires-in`. `--provider` defaults to the current agent's provider. `--every` and `--cron` are mutually exclusive.

Scheduled goals are independent of the goal state file: each schedule firing spawns a new agent run whose prompt contains the objective plus the completion protocol. Manage them with `paseo schedule ls` / `paseo schedule inspect` commands.

## Settings

| Setting | Effect |
|---|---|
| `hideGoalPrefix` | Strip `/goal` command text from kickoff bubbles (restorable, bidirectional) |
| `sentIndicatorStyle` | `caption` (line under bubble) / `badge` (inline chip) / `none` |
| `statusPosition` | `pill` / `pinned` / `footer` — where the live goal card lives |
| `instructionsDisplay` | `chip` (attachment) / `hidden` / `inline` delivery of goal instructions |
| `showStatusText`, `counterStyle`, `buttonLabels`, ... | display density controls |

## Screenshots

- `images/composer-card.png` — the live goal status card pinned above the composer (status, auto-continue counter, actions)
- `images/terminal-card.png` — the in-chat "Goal completed" card appended when the agent calls `complete_goal`
- `images/settings.png` — the settings screen (delivery, position, indicator, display density controls)

## Requirements

- Paseo >= 0.22.1
- The `paseo` CLI on PATH for the `--every`/`--cron` scheduled-goal form (one-shot goals need no CLI)

## State

Goals persist in `~/.paseo/plugin-state/goals.json` (atomic tmp+rename writes, cached in memory). Override the path with `GOALS_STATE_FILE`.

## Development

Use `bun install --frozen-lockfile`, `bun run typecheck`, and `bun test verify.test.ts`. The test setup redirects both the current and legacy goal files to a temporary directory before loading the engine.

Paseo checks [runtime imports](https://paseo.sh/docs/reference/plugins#runtime-modules) even for type-only dependencies. Derive agent send options from the `paseo` handle in `PluginHandlerContext` from `@getpaseo/plugin/server`. Verify the boundary by loading the plugin on a test daemon with a separate home and checking that `paseo plugin ls goals` reports `running`.

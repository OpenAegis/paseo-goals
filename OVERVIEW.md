# Goal Command

Persistent goals for Paseo agents — `/goal <objective>` keeps the agent working across turns until done, blocked, or capped. Plus recurring scheduled goals on a cadence.

## What you get

**Set it and forget it.** `/goal finish the migration` stores a goal for the current agent. After every turn the plugin inspects the agent's output: no completion hook → it automatically sends "continue" until the agent finishes, reports blocked, or hits your optional `--max=N` cap. Unlimited by default.

**Clean chat.** Your `/goal` message renders as a completely native bubble — verbatim, never transformed. The goal instructions travel as an attachment that reaches the agent without cluttering the timeline. A DOM injector adds a small goal badge or caption to the kickoff bubble (optional, in settings), and auto-continue messages never render at all.

**Live status.** A card pinned above the composer (or in the footer, your choice) shows status, auto-continue count, and one-click pause/resume/edit/clear. The Goals screen lists every agent's goal with jump-to-agent buttons.

**Lifecycle.** `/goal status` / `pause` / `resume` / `clear` — or use the card buttons. Failed turns retry automatically; three consecutive failures pause the goal honestly instead of burning your nudge budget.

**Scheduled goals.** `/goal --every 30m check the deploy queue` or `/goal --cron "0 9 * * *" write the daily digest` registers a real `paseo schedule` — each firing spawns a fresh agent run with the objective. Cadences are validated at parse time so you can't write a schedule cron can't represent.

**Honest protocol.** Agents finish by calling their `complete_goal` tool only when everything is done, `block_goal` with a reason only when truly stuck — tool calls, never text tags, so the chat stays clean and misuse is structurally impossible. The moment a goal ends, a card lands in the chat with the outcome (and the reason, for blocked goals) plus a system notification.

## Commands

```
/goal <objective>                         set/replace goal, unlimited auto-continue
/goal --max=10 <objective>                capped auto-continue
/goal status | pause | resume | clear     lifecycle
/goal --every 30m <objective>             recurring scheduled goal
/goal --cron "0 9 * * *" <objective>      cron scheduled goal
/goal                                     open the Goals screen
```

Schedule flags: `--timezone`, `--name`, `--provider`, `--mode`, `--cwd`, `--max-runs`, `--expires-in`.

## Data access

Goal Command works entirely on your own Paseo host. It persists goal state to one JSON file
(`~/.paseo/plugin-state/goal-command.json`, atomic writes), reads agents' timeline output to
detect completion, and sends continuation messages to the agents you point it at. For
`--every`/`--cron` scheduled goals it invokes the `paseo` CLI (`paseo schedule create`) as a
subprocess. It makes no network requests of its own and reads no credentials, environment
variables, or other plugins' data.

## Requirements

Paseo >= 0.22.1. The `paseo` CLI on PATH is needed only for `--every`/`--cron` scheduled goals.

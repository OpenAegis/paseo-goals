# Goal Command

Real goal mode for Paseo: an agent keeps working on one objective across turns until it finishes or gets blocked — with a clean chat, native UI controls, and recurring scheduled goals.

## Quick start

```
/goal <objective>        set this agent's goal
/goal status             show the current goal
/goal pause | resume | clear
```

The chat shows exactly what you typed, with a small 🎯 goal badge — the instructions the agent needs travel as an attachment, not as bubble noise. Auto-continue messages are invisible in the chat; watch progress in the composer pill (or footer, switchable in settings) and edit the objective inline anytime.

## Features

- Unlimited auto-continue by default (`--max=N` to cap)
- Chat-native status: composer pill / footer / pinned (experimental), switchable in settings, icon-only actions, live interactive preview
- Objective editing without resetting progress
- Recurring goals: `/goal --every 30m <objective>` or `--cron "0 9 * * *" <objective>` (needs the `paseo` CLI)
- Goal attachment source in the composer "+" menu — attach any agent's goal snapshot as context
- English/中文 UI

## Marker protocol

Agents end their final message with `<goal-complete/>` when done or `<goal-blocked>reason</goal-blocked>` when stuck. The plugin watches every turn and continues, completes, or pauses accordingly.

## Requirements

Paseo ≥ 0.22.1. Details in [OVERVIEW.md](OVERVIEW.md).

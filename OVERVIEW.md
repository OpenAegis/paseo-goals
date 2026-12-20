# Goal command

Adds a `/goal` slash command to the Paseo message composer.

## What it does

- `/goal <objective>` sends the objective to the current agent as a queued prompt. If the agent is mid-turn, the message waits instead of interrupting it.
- `/goal --every 30m <objective>` (or `--cron <expr>`) registers a Paseo schedule that starts a fresh agent run with the objective on that cadence — the recurring form of a goal.

Schedule flags: `--every`, `--cron`, `--timezone`, `--name`, `--provider`, `--mode`, `--cwd`, `--max-runs`, `--expires-in`, `--run-now`, `--no-archive-on-finish`. When `--provider` is omitted, the schedule inherits the current agent's provider.

## How it works

A client-side slash command intercepts `/goal` in the composer (the text is never sent as a plain prompt). It calls a plugin RPC that either runs `agents.ref(id).send()` for the one-shot form, or shells out to `paseo schedule create` for the recurring form.

## Requirements

Paseo >= 0.22.1. The recurring form needs the `paseo` CLI on the daemon host PATH.

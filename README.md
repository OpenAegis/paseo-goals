# Goals for Paseo

English · [简体中文](README.zh-CN.md)

![Goals for Paseo](images/cover.png)

Give an agent a specific outcome and let it keep working across turns. Set a limit for one task, or schedule a fresh agent for recurring work.

```text
/goal --max=5 Fix offline reading, add a regression test and run it
```

The agent gets the request immediately. If it still has work to do after the first turn, Goals can send up to five follow-ups. Open **Goals** in the sidebar to see progress, pause an objective or jump back into its chat.

![Goals with active, paused and completed examples and chat cards](images/goals.png)

View the [active goal](images/composer-card.png) and [completion card](images/terminal-card.png) at their original size.

## Install

Use Paseo **0.20.3 or later** and a configured agent. Enable plugins on the daemon you want to use. Paseo plugins run with access to the host, so review the source before enabling one.

From the root of a local checkout on that host, run the following commands.

```sh
bun install --frozen-lockfile
bun run typecheck
paseo plugin install "$PWD"
paseo plugin ls goals
```

Look for `running`. For an existing installation from this directory, use `paseo plugin reload goals` after editing the source.

## Manage a goal

Enter commands in the agent's composer. Each agent stores one objective. A new objective replaces the previous one and resets the counter.

| Command | Effect |
| --- | --- |
| `/goal Add keyboard shortcuts to the reader` | Start with the default continuation limit. |
| `/goal --max=3 Test keyboard navigation` | Allow up to three automatic follow-ups after the initial request. |
| `/goal` or `/goal status` | Open the list of goals on this host. |
| `/goal pause` | Stop future follow-ups while keeping the objective. |
| `/goal resume` | Send a continuation now. An exhausted counter resets. |
| `/goal clear` | Remove this agent's goal. `stop`, `off` and `cancel` are aliases for `clear`. |

**The default is unlimited.** Set a default in plugin settings or use `--max` per goal. `0` means unlimited. Pausing or clearing a goal does not interrupt a turn already in progress.

The agent calls `complete_goal` when finished or `block_goal` with a reason when it cannot continue. The chat shows the outcome and Goals requests a notification. Hitting the continuation limit also marks a goal as blocked. Canceling a turn, failing three turns in a row or failing to send a continuation pauses the goal.

## Schedule recurring work

The daemon needs `paseo` on its `PATH` for schedules. Each trigger starts a new agent. The schedule stays active when you pause or clear a chat goal.

```text
/goal --every 30m --max-runs 6 Check the latest build for new errors
/goal --cron "0 9 * * 1-5" --timezone Asia/Shanghai Summarize yesterday's changes
```

Choose either `--every` or a quoted five-field `--cron` expression. Intervals must fit cron steps, such as `20m`, `30m`, `2h` or `1d`. Use `--max-runs` for a schedule and `--max` for a single goal. Other schedule options include `--name`, `--provider`, `--mode`, `--cwd` and `--expires-in`.

Run `paseo schedule ls` to find the schedule ID, then `paseo schedule pause <id>` to pause it or `paseo schedule delete <id>` to remove it.

## Display and privacy

Choose a composer pill, a chat footer card or a pinned card in Goals settings. The pinned layout uses the footer on native mobile clients. The attachment picker can share a goal with another agent.

<details>
<summary>View display and continuation settings</summary>

![Goals settings](images/settings.png)

</details>

Goals reads agent titles and recent timeline output. It saves objectives, identifiers, progress and status in `~/.paseo/plugin-state/goals.json` on the daemon host. Set `GOALS_STATE_FILE` to override the path. Objectives, automatic follow-ups and tool results can reach your model provider. Hidden follow-ups still consume model usage.

## Development

Run `bun test verify.test.ts` for the local checks. Test setup redirects both current and legacy state files before importing the engine. Use a separate daemon home and separate state files when testing a live install.

Paseo enforces [runtime boundaries](https://paseo.sh/docs/reference/plugins#runtime-modules) on type imports too. Server code derives send options from the `paseo` handle provided by `@getpaseo/plugin/server`. Check plugin loading on the test daemon after typechecking.

The [listing](OVERVIEW.md) and [Chinese translation](OVERVIEW.zh-CN.md) follow the [Paseo publishing guide](https://paseo.sh/docs/plugins/publishing#other-languages).

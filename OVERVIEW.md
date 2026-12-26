Goals keeps a Paseo agent working on one objective across turns. Try `/goal --max=5 Fix offline reading, add a regression test and run it`. If the work is unfinished after the first turn, Goals can ask the agent to continue up to five more times. Each agent holds one goal. Setting a new goal replaces the previous one.

Open Goals in the sidebar to check progress across agents. You can pause, resume or clear a goal from the chat. The agent calls `complete_goal` when it finishes or `block_goal` to explain what prevents further progress. Goals shows a result card in the chat and requests a Paseo notification. Reaching the continuation limit marks the goal as blocked. Canceling a turn or failing three turns in a row pauses it.

For recurring work, send `/goal --every 30m Check the latest build for new errors`. Paseo starts a fresh agent every half hour. Schedules are independent, so clearing a chat goal leaves its schedule in place.

## Requirements

Use Paseo 0.22.1 or later with a configured agent. Goals uses your existing provider and needs no separate account or API key. Scheduled runs also require the `paseo` CLI on the daemon's `PATH`.

## Settings and data

Automatic continuations are unlimited by default. Plugin settings let you change the default limit, instruction delivery, status placement and counter style. Pinning a card above the composer works on the web. Native mobile clients show it at the end of the chat instead.

Goals reads agent titles and recent chat output. It stores objectives, agent identifiers, progress and status on the daemon host in `~/.paseo/plugin-state/goals.json` by default. It creates schedules through the local `paseo schedule` command. Objectives, continuation instructions and tool results may reach your configured model provider as part of the conversation. Additional turns consume model usage even when continuation messages are hidden in chat.

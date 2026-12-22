The Goals plugin gives Paseo agents persistent goals. Type `/goal finish the migration` and the agent keeps working across turns: after every turn the plugin checks its output, and unless the agent finished or reported itself blocked it automatically sends a continuation, until the work is done or your optional `--max=N` cap is reached. Auto-continue is unlimited by default. Scheduled forms like `/goal --every 30m check the deploy queue` register a real recurring schedule that starts a fresh agent run on that cadence.

Agents finish by calling their complete_goal tool only when everything is done, or block_goal with a reason only when truly stuck. Tool calls instead of text tags keep the chat clean and make misuse structurally impossible. When a goal ends, a card lands in the chat with the outcome and the reason, plus a system notification.

The chat stays native. Your `/goal` message renders as an ordinary bubble, the instructions travel as an attachment the agent receives without cluttering the timeline, and continuation messages never render at all. A small badge or caption marks the kickoff bubble (optional, in settings). A live status card above the composer shows state and progress with one-click pause, resume, edit and clear, and a Goals screen lists every agent's goal with jump-to-agent buttons. Failed turns retry automatically; three failures in a row pause the goal instead of burning your continuation budget.

Settings control where the status card lives (composer pill, pinned above the composer, or chat footer), how instructions are delivered, the bubble indicator style, counter and density options, and the picker language.

Goal Command works entirely on your own Paseo host. It stores goal state in one JSON file under ~/.paseo/plugin-state, reads agents' timeline output to detect completion, and sends continuation messages to the agents you point it at. For scheduled goals it runs the paseo CLI as a subprocess. It makes no network requests of its own and reads no credentials or other plugins' data.

Requires Paseo 0.22.1 or later. The paseo CLI on PATH is needed only for --every and --cron scheduled goals.

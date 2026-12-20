import type {
  PluginAgentCommandContext,
  PluginClientContext,
  PluginSidebarItemProps,
} from "@getpaseo/plugin/client";
import { useTranslation } from "@getpaseo/plugin/client";
import { SidebarRow } from "@getpaseo/plugin/client/ui";
import { GOAL_ITEM_KIND, GOAL_ITEM_VERSION, goalItemDataSchema } from "./shared/goal";
import {
  goalClearRpc,
  goalListRpc,
  goalPauseRpc,
  goalResumeRpc,
  goalScheduleRpc,
  goalSetRpc,
  goalStatusRpc,
} from "./shared/goal";
import { parseGoalCommand } from "./shared/parse";
import { GoalItem } from "./client/goal-item";
import { GoalScreen } from "./client/goal-screen";
import { goalText } from "./client/i18n";

const SCREEN_ID = "goal-command";

async function submitGoalCommand(context: PluginAgentCommandContext & { args: string }) {
  const agentId = context.agent.id;
  const agentTitle = context.agent.title ?? undefined;
  let command;
  try {
    command = parseGoalCommand(context.args ?? "");
  } catch (error) {
    // Surface parse errors as a timeline notice through the status RPC path is
    // overkill; log and let the user see the command did nothing.
    console.error(`[goal-command] parse failed: ${String(error)}`);
    return;
  }
  try {
    switch (command.action) {
      case "set":
        await context.rpc(goalSetRpc, {
          agentId,
          agentTitle,
          objective: command.objective,
          maxNudges: command.maxNudges,
        });
        return;
      case "schedule":
        await context.rpc(goalScheduleRpc, {
          agentId,
          agentTitle,
          spec: { provider: context.agent.provider, ...command.spec },
          objective: command.objective,
        });
        return;
      case "status":
        await context.rpc(goalStatusRpc, { agentId });
        return;
      case "pause":
        await context.rpc(goalPauseRpc, { agentId });
        return;
      case "resume":
        await context.rpc(goalResumeRpc, { agentId });
        return;
      case "clear":
        await context.rpc(goalClearRpc, { agentId });
        return;
    }
  } catch (error) {
    console.error(`[goal-command] slash command failed: ${String(error)}`);
  }
}

function GoalsSidebarItem({ currentScreen, openScreen }: PluginSidebarItemProps) {
  const { t } = useTranslation(goalText);
  return (
    <SidebarRow
      icon="Target"
      label={t("command.sidebarLabel")}
      active={currentScreen?.screenId === SCREEN_ID}
      onPress={() => openScreen({ screenId: SCREEN_ID })}
    />
  );
}

export default function contribute(client: PluginClientContext) {
  client.addScreen({
    id: SCREEN_ID,
    title: goalText.message("command.screenTitle"),
    Component: GoalScreen,
  });

  client.addTimelineRenderer({
    kind: GOAL_ITEM_KIND,
    version: GOAL_ITEM_VERSION,
    schema: goalItemDataSchema,
    Component: GoalItem,
  });

  client.addSlashCommand({
    name: "goal",
    description: goalText.message("command.description"),
    argumentHint: goalText.message("command.argumentHint"),
    context: "agent",
    onSubmit: submitGoalCommand,
  });

  client.addSidebarHeaderItem({
    id: SCREEN_ID,
    title: goalText.message("command.sidebarLabel"),
    Component: GoalsSidebarItem,
  });

  client.addCommandCenterItem({
    id: SCREEN_ID,
    title: goalText.message("command.commandCenterTitle"),
    icon: "Target",
    keywords: ["goal", "goals", "objective", "target", "schedule"],
    context: "global",
    onSelect: (context) => {
      context.openScreen({ screenId: SCREEN_ID });
    },
  });

  // Referenced so the bundler keeps the contract in the client graph.
  void goalListRpc;

  return () => {};
}

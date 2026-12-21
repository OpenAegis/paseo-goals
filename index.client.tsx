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
} from "./shared/goal";
import { parseGoalCommand } from "./shared/parse";
import { GoalItem } from "./client/goal-item";
import { GoalScreen } from "./client/goal-screen";
import { GoalFooter } from "./client/goal-footer";
import { GoalPillItem } from "./client/goal-pill";
import { GoalSettingsScreen } from "./client/goal-settings-screen";
import { goalText } from "./client/i18n";
import { z } from "zod";

import { goalAttachmentSource } from "./client/attachment";

const SCREEN_ID = "goal-command";

/**
 * Content fallback recognizing auto-continue messages written before
 * messageId tagging existed. Mirrors buildContinueMessage exactly: zh uses
 * fullwidth quotes/parens, en uses ASCII. Both require the counter line.
 */
const CONTINUE_PATTERNS = [
  /^继续推进目标："[\s\S]*"\n（自动续跑 \d+(?:\/\d+)?）/,
  /^Continue toward the goal: "[\s\S]*"\n\(auto-continue \d+(?:\/\d+)?\)/,
];

function isContinueMessageText(text: string): boolean {
  return CONTINUE_PATTERNS.some((pattern) => pattern.test(text));
}

async function submitGoalCommand(context: PluginAgentCommandContext & { args: string }) {
  const agentId = context.agent.id;
  const agentTitle = context.agent.title ?? undefined;
  let command;
  try {
    command = parseGoalCommand(context.args ?? "");
  } catch (error) {
    // Paseo shows a toast for errors thrown from onSubmit.
    throw error;
  }
  try {
    switch (command.action) {
      case "set":
        await context.rpc(goalSetRpc, {
          agentId,
          agentTitle,
          objective: command.objective,
          maxNudges: command.maxNudges,
          sourceText: `/goal ${context.args.trim()}`,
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
        // Bare /goal has no visible output otherwise — timeline rows are gone
        // by design, so "show status" means surfacing the Goals screen.
        context.openScreen({ screenId: SCREEN_ID });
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

  client.addAttachmentSource(goalAttachmentSource);

  client.addSettingsScreen({
    id: "goal-settings",
    title: goalText.message("settings.title"),
    icon: "Target",
    Component: GoalSettingsScreen,
  });

  if (!client.addChatFooterItem) {
    return () => {};
  }
  client.addChatFooterItem({
    id: "goal-status",
    Component: GoalFooter,
  });

  client.addComposerPillItem({
    id: "goal-status-pill",
    title: goalText.message("command.sidebarLabel"),
    Component: GoalPillItem,
  });

  client.addTimelineTransformer({
    id: "goal-nudge-erasure",
    query: { itemType: "user_message" },
    transform({ item }) {
      const messageId = item.messageId ?? "";
      // The kickoff user message is NEVER transformed: replacing it would
      // sacrifice the native bubble (transforms can only emit plugin items,
      // never augment the native row). Row identity comes from the
      // goal-kickoff messageId — no visible marker needed anywhere.
      // Auto-continue messages are noise: remove them entirely from the
      // timeline. The agent still receives the full instruction text; only
      // the chat display is dropped. Two matches: the tagged messageId, and
      // a content fallback for history written before tagging existed.
      if (/^goal-nudge:[^:]+:\d+(:[a-z0-9]+)?$/.test(messageId) || isContinueMessageText(item.text)) {
        return { items: [] };
      }
      return undefined;
    },
  });

  client.addTimelineTransformer({
    id: "goal-marker-scrub",
    query: { itemType: "assistant_message" },
    transform({ item }: { item: { text?: string } & Record<string, unknown> }) {
      // <goal-complete/> and <goal-blocked>…</goal-blocked> are protocol
      // control tokens, not user-facing content. The scanner consumes them
      // server-side; in the chat they are noise — whether correctly placed
      // at the end or misplaced mid-message by an agent that misread the
      // protocol. Strip every occurrence and drop the row if nothing
      // remains.
      // Markers quoted in inline code are discussion ABOUT the protocol,
      // not protocol output — the scanner treats them as quotes server-side,
      // and the display must too. Split on inline code spans and strip only
      // in the non-code segments.
      const parts = (item.text ?? "").split(/(`[^`\n]*`)/);
      let changed = false;
      for (let i = 0; i < parts.length; i++) {
        if (parts[i]!.startsWith("`")) {
          continue;
        }
        const next = parts[i]!
          .replace(/<goal-blocked>[\s\S]*?<\/goal-blocked>/g, "")
          .replace(/<goal-blocked\/>/g, "")
          .replace(/<goal-complete\/>/g, "");
        if (next !== parts[i]) {
          parts[i] = next;
          changed = true;
        }
      }
      if (!changed) {
        return undefined;
      }
      const scrubbed = parts.join("").replace(/\n{3,}/g, "\n\n").trim();
      if (!scrubbed) {
        return { items: [] };
      }
      return { items: [{ ...item, text: scrubbed }] };
    },
  } as never);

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

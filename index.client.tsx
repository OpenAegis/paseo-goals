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
import { GoalFooter } from "./client/goal-footer";
import { GoalPillItem } from "./client/goal-pill";
import { GoalSettingsScreen } from "./client/goal-settings-screen";
import { KickoffMessage } from "./client/kickoff-message";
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

/**
 * Display-only removal of attachment context the host inlines into user
 * messages. Returns the text unchanged when no payload is present. The user
 * message keeps exactly what the user typed; everything the attachment added
 * is machine-readable noise in a chat bubble.
 */
export function stripGoalAttachmentText(text: string): string {
  let out = text;
  // New-goal attachment: the block starts with the [goal-command] marker and
  // runs to the end of its bilingual instruction lines.
  out = out.replace(
    /\n?\[goal-command\] This message carries a NEW GOAL[^\n]*\nCall your add_goal tool[^\n]*\n本条消息附带[^\n]*\n?/,
    "\n",
  );
  // Goal-reference attachment: four machine lines.
  out = out.replace(
    /\n?Goal for agent [^\n]*\nobjective: [^\n]*\nstatus: [^\n]*\nprogress: auto-continue [^\n]*\n?/,
    "\n",
  );
  return out.replace(/\n{3,}/g, "\n\n").trim();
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
    id: "goal-kickoff-badge",
    query: { itemType: "user_message" },
    transform({ item }) {
      const messageId = item.messageId ?? "";
      if (messageId.startsWith("goal-kickoff:")) {
        // The agentId is the 36-char UUID right after the prefix. Anything
        // that doesn't fit that shape is left untouched instead of producing
        // a badge with a garbage (or empty) agentId.
        const kickoffMatch = messageId.match(/^goal-kickoff:([0-9a-f-]{36}):/);
        if (!kickoffMatch) {
          return undefined;
        }
        const result = {
          items: [
            {
              type: "plugin" as const,
              kind: "goal-kickoff",
              version: 1,
              // Strip the 🎯 display prefix the server prepends — the badge
              // rendering is the prefix's replacement, so it must not double.
              data: { text: item.text.replace(/^🎯\s+/, ""), agentId: kickoffMatch[1] },
            },
          ],
        };
        return result;
      }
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

  client.addTimelineRenderer({
    kind: "goal-kickoff",
    version: 1,
    schema: z.object({ text: z.string(), agentId: z.string() }),
    Component: KickoffMessage,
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

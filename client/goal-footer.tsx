import type { PluginChatFooterItemProps } from "@getpaseo/plugin/client";
import { useSettings, useTranslation } from "@getpaseo/plugin/client";
import { useState } from "react";
import { Platform, View } from "react-native";
import type { GoalStatus } from "../shared/goal";
import { goalSettings } from "../shared/settings";
import { goalText } from "./i18n";
import { useAgentGoal } from "./use-agent-goal";
import { GoalStatusRow } from "./goal-status-row";
import { syncSettingsCache } from "./settings-cache";

export const STATUS_ICON: Record<GoalStatus, string> = {
  active: "Target",
  paused: "Pause",
  completed: "CircleCheck",
  blocked: "OctagonAlert",
};

/**
 * HACK — "pinned" mode: react-native-web passes `position: "fixed"` through
 * as real CSS (the host composer itself relies on this). The wrapper spans
 * the viewport bottom, click-through (`pointerEvents="none"`), with the card
 * re-centered on the chat column (the host's default contentMaxWidth, 820px)
 * and re-clickable. Offsets are estimates of the composer block height; a
 * host layout change can misalign it. Non-web platforms fall back to the
 * in-flow footer placement.
 */
const PINNED_WRAPPER_STYLE = {
  position: "fixed",
  bottom: 88,
  left: 0,
  right: 0,
  zIndex: 50,
  alignItems: "center",
} as const;

const PINNED_CARD_WIDTH = { width: "100%", maxWidth: 820 } as const;

export function GoalFooter({ agentId, theme }: PluginChatFooterItemProps) {
  useTranslation(goalText);
  const settings = useSettings(goalSettings);
  if (settings.status === "ready") {
    syncSettingsCache(settings.values);
  }
  const state = useAgentGoal(agentId);
  const [editing, setEditing] = useState(false);

  if (settings.status !== "ready") {
    return null;
  }
  const position = settings.values.statusPosition;
  const pinned = position === "pinned" && Platform.OS === "web";
  if (position !== "footer" && !pinned) {
    return null;
  }
  if (!state.goal) {
    return null;
  }

  const row = (
    <GoalStatusRow
      goal={state.goal}
      theme={theme}
      busy={state.busy}
      editing={editing}
      onEditStart={() => setEditing(true)}
      onEditDone={() => setEditing(false)}
      onPause={state.pause}
      onResume={state.resume}
      onClear={state.clear}
      onEditSave={state.edit}
    />
  );

  const cardStyle = {
    flexDirection: "row" as const,
    alignItems: "center" as const,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surface1,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 5,
  };

  if (pinned) {
    return (
      // RNW types don't include `fixed`; verified pass-through in the host bundle.
      <View pointerEvents="none" style={[PINNED_WRAPPER_STYLE as never, { marginTop: 0 }]}>
        <View pointerEvents="auto" style={[cardStyle, PINNED_CARD_WIDTH]}>
          {row}
        </View>
      </View>
    );
  }

  return <View style={[cardStyle, { marginTop: 8 }]}>{row}</View>;
}

import type { PluginChatFooterItemProps } from "@getpaseo/plugin/client";
import { useSettings, useTranslation } from "@getpaseo/plugin/client";
import { useState } from "react";
import { View } from "react-native";
import type { GoalStatus } from "../shared/goal";
import { goalSettings } from "../shared/settings";
import { goalText } from "./i18n";
import { useAgentGoal } from "./use-agent-goal";
import { GoalStatusRow } from "./goal-status-row";
import { useKickoffIndex } from "./kickoff-index";
import { syncSettingsCache } from "./settings-cache";

export const STATUS_ICON: Record<GoalStatus, string> = {
  active: "Target",
  paused: "Pause",
  completed: "CircleCheck",
  blocked: "OctagonAlert",
};

export function GoalFooter({ agentId, theme }: PluginChatFooterItemProps) {
  useTranslation(goalText);
  const settings = useSettings(goalSettings);
  if (settings.status === "ready") {
    syncSettingsCache(settings.values);
  }
  useKickoffIndex();
  const state = useAgentGoal(agentId);
  const [editing, setEditing] = useState(false);

  if (settings.status !== "ready" || settings.values.statusPosition !== "footer") {
    return null;
  }
  if (!state.goal) {
    return null;
  }

  return (
    <View
      style={{
        marginTop: 8,
        flexDirection: "row",
        alignItems: "center",
        borderWidth: 1,
        borderColor: theme.colors.border,
        backgroundColor: theme.colors.surface1,
        borderRadius: 10,
        paddingHorizontal: 10,
        paddingVertical: 5,
      }}
    >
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
    </View>
  );
}

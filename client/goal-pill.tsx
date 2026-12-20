import type {
  PluginComposerPillItemProps,
  PluginComposerPillPopoverProps,
} from "@getpaseo/plugin/client";
import { useSettings, useTranslation } from "@getpaseo/plugin/client";
import { ComposerPill } from "@getpaseo/plugin/client/ui";
import { useState } from "react";
import { View } from "react-native";
import { goalSettings } from "../shared/settings";
import { goalText } from "./i18n";
import { useAgentGoal } from "./use-agent-goal";
import { GoalStatusRow } from "./goal-status-row";
import { STATUS_ICON } from "./goal-footer";
import { useKickoffIndex } from "./kickoff-index";
import { syncSettingsCache } from "./settings-cache";

function GoalPopover({ agentId, theme }: PluginComposerPillPopoverProps) {
  const state = useAgentGoal(agentId);
  const [editing, setEditing] = useState(false);

  if (!state.goal) {
    return null;
  }
  return (
    <View style={{ padding: 12 }}>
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
        spacious
      />
    </View>
  );
}

export function GoalPillItem({ agentId, openPopover }: PluginComposerPillItemProps) {
  const { t } = useTranslation(goalText);
  const settings = useSettings(goalSettings);
  if (settings.status === "ready") {
    syncSettingsCache(settings.values);
  }
  useKickoffIndex();
  const state = useAgentGoal(agentId);

  if (!agentId) {
    return null;
  }
  if (settings.status !== "ready" || settings.values.statusPosition !== "pill") {
    return null;
  }
  const goal = state.goal;
  if (!goal) {
    return null;
  }

  const objective =
    goal.objective.length > 32 ? `${goal.objective.slice(0, 32)}…` : goal.objective;
  return (
    <ComposerPill
      icon={STATUS_ICON[goal.status]}
      label={`${objective} · ${goal.nudges}/${goal.maxNudges}`}
      title={`${t(`status.${goal.status}`)} · ${goal.objective}`}
      onPress={() => openPopover(GoalPopover)}
    />
  );
}

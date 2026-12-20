import type { PluginTimelineItemProps } from "@getpaseo/plugin/client";
import { useTranslation } from "@getpaseo/plugin/client";
import { Icon } from "@getpaseo/plugin/client/ui";
import { useMemo } from "react";
import { StyleSheet, Text, View } from "react-native";
import type { GoalItemData, GoalItemPhase } from "../shared/goal";
import { goalText } from "./i18n";
import { formatNudgeCounter } from "./nudge-counter";

type PhaseTone = "accent" | "success" | "warning" | "danger" | "muted";

const PHASE_ICON: Record<GoalItemPhase, string> = {
  set: "Target",
  status: "Info",
  nudge: "Forward",
  complete: "CircleCheck",
  blocked: "OctagonAlert",
  paused: "Pause",
  resumed: "Play",
  cleared: "Trash2",
  failed: "CircleX",
  limit: "OctagonAlert",
  scheduled: "Clock",
  edited: "Pencil",
  notice: "CircleDot",
};

const PHASE_TONE: Record<GoalItemPhase, PhaseTone> = {
  set: "accent",
  status: "accent",
  nudge: "warning",
  complete: "success",
  blocked: "danger",
  paused: "warning",
  resumed: "accent",
  cleared: "muted",
  failed: "danger",
  limit: "danger",
  scheduled: "accent",
  edited: "accent",
  notice: "muted",
};

/**
 * Every lifecycle event renders as ONE compact right-aligned caption line —
 * a small right-side note under the conversation, never a full-width card.
 * Timeline rows are milestones only (the server no longer appends nudge rows),
 * so each line carries real information worth reading.
 */
export function GoalItem({ item, theme }: PluginTimelineItemProps<GoalItemData>) {
  const { t } = useTranslation(goalText);
  const data = item.data;
  const tone = {
    accent: theme.colors.accent,
    success: theme.colors.statusSuccess,
    warning: theme.colors.statusWarning,
    danger: theme.colors.statusDanger,
    muted: theme.colors.foregroundMuted,
  }[PHASE_TONE[data.phase]];

  const styles = useMemo(
    () =>
      StyleSheet.create({
        row: {
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "flex-end",
          gap: 5,
          paddingHorizontal: 6,
          paddingVertical: 1,
        },
        text: { color: theme.colors.foregroundMuted, fontSize: 11, lineHeight: 15 },
        objective: { color: theme.colors.foregroundMuted, fontSize: 11, lineHeight: 15, flexShrink: 1 },
      }),
    [theme],
  );

  const counter =
    typeof data.nudges === "number" && typeof data.maxNudges === "number"
      ? formatNudgeCounter(data.nudges, data.maxNudges)
      : null;

  const parts: string[] = [];
  if (data.objective) {
    parts.push(data.objective.length > 60 ? `${[...data.objective].slice(0, 60).join("")}…` : data.objective);
  }
  if (counter) {
    parts.push(t("common.autoContinue", { value: counter }));
  }
  if (data.reason) {
    parts.push(data.reason.length > 80 ? `${data.reason.slice(0, 80)}…` : data.reason);
  }

  return (
    <View style={styles.row}>
      {parts.length > 0 ? (
        <Text style={styles.objective} numberOfLines={1}>
          {parts.join(" · ")}
        </Text>
      ) : null}
      <Text style={[styles.text, { color: tone }]}>{t(`phase.${data.phase}.label`)}</Text>
      <Icon name={PHASE_ICON[data.phase]} size={11} color={tone} />
    </View>
  );
}

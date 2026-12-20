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
 * Every lifecycle event renders as ONE compact caption line — never a
 * full-width card. Alignment follows causality: events that respond to the
 * user's own action (set/edited/cleared) align right, tucked under their
 * kickoff bubble; system events (complete/blocked/paused/…) align left with
 * the assistant lane.
 */

/** Phases answering the user's own command — align right under their bubble. */
const USER_INITIATED: ReadonlySet<GoalItemPhase> = new Set(["set", "edited", "cleared"]);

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

  const right = USER_INITIATED.has(data.phase);
  return (
    <View style={[styles.row, { justifyContent: right ? "flex-end" : "flex-start" }]}>
      {right ? null : <Icon name={PHASE_ICON[data.phase]} size={11} color={tone} />}
      <Text style={[styles.text, { color: tone }]}>{t(`phase.${data.phase}.label`)}</Text>
      {parts.length > 0 ? (
        <Text style={styles.objective} numberOfLines={1}>
          {parts.join(" · ")}
        </Text>
      ) : null}
      {right ? <Icon name={PHASE_ICON[data.phase]} size={11} color={tone} /> : null}
    </View>
  );
}

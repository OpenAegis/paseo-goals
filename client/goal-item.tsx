import type { PluginTimelineItemProps } from "@getpaseo/plugin/client";
import { useTranslation } from "@getpaseo/plugin/client";
import { Icon } from "@getpaseo/plugin/client/ui";
import { useMemo } from "react";
import { StyleSheet, Text, View } from "react-native";
import type { GoalItemData, GoalItemPhase } from "../shared/goal";
import { goalText } from "./i18n";
import { formatNudgeCounter } from "./nudge-counter";

type PhaseTone = "accent" | "success" | "warning" | "danger" | "muted";
type CaptionKey = "captions.sentAsGoal" | "captions.scheduledGoalCreated";

interface PhaseMeta {
  tone: PhaseTone;
  /** Render as a one-line caption under the message instead of a card. */
  caption?: CaptionKey;
}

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

const PHASE_META: Record<GoalItemPhase, PhaseMeta> = {
  set: { tone: "accent", caption: "captions.sentAsGoal" },
  status: { tone: "accent" },
  nudge: { tone: "warning" },
  complete: { tone: "success" },
  blocked: { tone: "danger" },
  paused: { tone: "warning" },
  resumed: { tone: "accent" },
  cleared: { tone: "muted" },
  failed: { tone: "danger" },
  limit: { tone: "danger" },
  scheduled: { tone: "accent", caption: "captions.scheduledGoalCreated" },
  edited: { tone: "accent" },
  notice: { tone: "muted" },
};

export function GoalItem({ item, theme }: PluginTimelineItemProps<GoalItemData>) {
  const { t } = useTranslation(goalText);
  const data = item.data;
  const meta = PHASE_META[data.phase];
  const tone = {
    accent: theme.colors.accent,
    success: theme.colors.statusSuccess,
    warning: theme.colors.statusWarning,
    danger: theme.colors.statusDanger,
    muted: theme.colors.foregroundMuted,
  }[meta.tone];

  const styles = useMemo(
    () =>
      StyleSheet.create({
        card: {
          borderWidth: 1,
          borderLeftWidth: 3,
          borderColor: theme.colors.border,
          borderLeftColor: tone,
          backgroundColor: theme.colors.surface1,
          borderRadius: 8,
          paddingHorizontal: 10,
          paddingVertical: 8,
          gap: 4,
        },
        header: {
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
        },
        label: {
          color: tone,
          fontSize: 10,
          fontWeight: "700",
          textTransform: "uppercase",
          letterSpacing: 0.5,
        },
        counter: { color: theme.colors.foregroundMuted, fontSize: 11 },
        objective: { color: theme.colors.foreground, fontSize: 13, lineHeight: 18 },
        detail: { color: theme.colors.foregroundMuted, fontSize: 12, lineHeight: 16 },
        captionRow: {
          flexDirection: "row",
          alignItems: "center",
          gap: 6,
          paddingHorizontal: 4,
          paddingVertical: 2,
        },
        captionDot: {
          width: 6,
          height: 6,
          borderRadius: 3,
          backgroundColor: tone,
        },
        captionText: { color: theme.colors.foregroundMuted, fontSize: 11, lineHeight: 15 },
      }),
    [theme, tone],
  );

  const counter =
    typeof data.nudges === "number" && typeof data.maxNudges === "number"
      ? formatNudgeCounter(data.nudges, data.maxNudges)
      : data.phase === "limit" && typeof data.maxNudges === "number"
        ? `${data.maxNudges}/${data.maxNudges}`
        : null;

  if (meta.caption) {
    // Kickoff rows are replaced by the transformer, which renders its own
    // indicator (badge and/or caption) — suppress the timeline caption for
    // the set phase entirely.
    if (data.phase === "set") {
      return null;
    }
    return (
      <View style={styles.captionRow}>
        <View style={styles.captionDot} />
        <Text style={styles.captionText}>{t(meta.caption)}</Text>
      </View>
    );
  }

  const detailParts: string[] = [];
  if (data.status) {
    detailParts.push(t(`status.${data.status}`));
  }
  if (data.reason) {
    detailParts.push(data.reason);
  }

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
          <Icon name={PHASE_ICON[data.phase]} size={12} color={tone} />
          <Text style={styles.label}>{t(`phase.${data.phase}.label`)}</Text>
        </View>
        {counter ? (
          <Text style={styles.counter}>{t("common.autoContinue", { value: counter })}</Text>
        ) : null}
      </View>
      {data.objective ? (
        <Text style={styles.objective} numberOfLines={3}>
          {data.objective}
        </Text>
      ) : null}
      {detailParts.length > 0 ? (
        <Text style={styles.detail} numberOfLines={4}>
          {detailParts.join(" · ")}
        </Text>
      ) : null}
    </View>
  );
}

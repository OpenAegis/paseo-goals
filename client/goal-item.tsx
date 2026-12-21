import type { PluginTimelineItemProps } from "@getpaseo/plugin/client";
import { useTranslation } from "@getpaseo/plugin/client";
import { Icon } from "@getpaseo/plugin/client/ui";
import { useMemo } from "react";
import { StyleSheet, Text, View } from "react-native";
import type { GoalItemData } from "../shared/goal";
import { goalText } from "./i18n";

/**
 * Lifecycle timeline rows. Terminal events (complete/blocked) render as real
 * cards — the agent invoked complete_goal/block_goal as a silent hook, and
 * without a visible row the user never learns the goal ended: nudge messages
 * are invisible by design and the composer card is easy to miss mid-scroll.
 * Every other phase is legacy history written before rows were retired and
 * collapses to nothing (goals never spam the timeline anymore).
 */
export function GoalItem({ item, theme }: PluginTimelineItemProps<GoalItemData>) {
  const { t } = useTranslation(goalText);
  const data = item.data;

  const styles = useMemo(
    () =>
      StyleSheet.create({
        card: {
          borderWidth: 1,
          borderColor: theme.colors.border,
          backgroundColor: theme.colors.surface1,
          borderRadius: 8,
          paddingHorizontal: 12,
          paddingVertical: 8,
          marginVertical: 2,
          gap: 4,
        },
        header: { flexDirection: "row", alignItems: "center", gap: 6 },
        title: { fontSize: 12, fontWeight: "700" },
        objective: { color: theme.colors.foreground, fontSize: 12, lineHeight: 17 },
        reason: { color: theme.colors.foregroundMuted, fontSize: 11, lineHeight: 15 },
        reasonLabel: { color: theme.colors.foregroundMuted, fontSize: 11, fontWeight: "700" },
      }),
    [theme],
  );

  if (data.phase === "complete" || data.phase === "blocked") {
    const completed = data.phase === "complete";
    const color = completed ? theme.colors.statusSuccess : theme.colors.statusDanger;
    return (
      <View style={styles.card}>
        <View style={styles.header}>
          <Icon name={completed ? "CircleCheck" : "OctagonAlert"} size={13} color={color} />
          <Text style={[styles.title, { color }]}>
            {t(completed ? "terminal.completedTitle" : "terminal.blockedTitle")}
          </Text>
        </View>
        {data.objective ? <Text style={styles.objective}>{data.objective}</Text> : null}
        {!completed && data.reason ? (
          <Text style={styles.reason}>
            <Text style={styles.reasonLabel}>{t("terminal.reasonLabel")}: </Text>
            {data.reason}
          </Text>
        ) : null}
      </View>
    );
  }

  // Legacy non-terminal rows (set/nudge/paused/…) — retired design, collapse.
  return null;
}

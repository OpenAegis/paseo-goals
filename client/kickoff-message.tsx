import type { PluginTimelineItemProps } from "@getpaseo/plugin/client";
import { useRpc, useSettings, useTranslation } from "@getpaseo/plugin/client";
import { Icon, Markdown } from "@getpaseo/plugin/client/ui";
import { useEffect, useRef, useState } from "react";
import { Text, View } from "react-native";
import { goalListRpc, type Goal } from "../shared/goal";
import { goalSettings } from "../shared/settings";
import { goalText } from "./i18n";
import { formatNudgeCounter } from "./nudge-counter";
import { settingsSnapshot, syncSettingsCache } from "./settings-cache";

export interface KickoffMessageData {
  text: string;
  agentId: string;
}

const GOAL_PREFIX_PATTERN = /^\s*\/goal\s+/;

function useKickoffGoal(agentId: string): Goal | null {
  const list = useRpc(goalListRpc);
  const listRef = useRef(list);
  listRef.current = list;
  const [goal, setGoal] = useState<Goal | null>(null);
  useEffect(() => {
    let cancelled = false;
    void listRef
      .current({})
      .then((result) => {
        if (!cancelled) {
          setGoal(result.goals.find((entry) => entry.agentId === agentId) ?? null);
        }
      })
      .catch(() => {
        // No goal detail is fine — the badge and text still render.
      });
    return () => {
      cancelled = true;
    };
  }, [agentId]);
  return goal;
}

/**
 * The kickoff user message, replaced by the timeline transformer. Always
 * shows the goal badge inline before the verbatim text; `hideGoalPrefix`
 * strips the `/goal ` prefix at display time (the stored text keeps it, so
 * toggling the setting re-renders history either way); `instructionsDisplay`
 * controls what appears below: nothing (hidden), a one-line micro caption
 * (chip), or the full instruction body in muted small print (inline). The
 * instruction text itself is rebuilt from the goal — the agent copy travels
 * as an attachment, never in the bubble.
 */
export function KickoffMessage({ item, theme }: PluginTimelineItemProps<KickoffMessageData>) {
  const { t } = useTranslation(goalText);
  const goal = useKickoffGoal(item.data.agentId);
  // Reactive settings: the module snapshot never re-renders on change, so
  // hideGoalPrefix/sentIndicatorStyle/instructionsDisplay would freeze at
  // whatever was cached when this item first mounted.
  const settingsState = useSettings(goalSettings);
  if (settingsState.status === "ready") {
    syncSettingsCache(settingsState.values);
  }
  const settings = settingsState.status === "ready" ? settingsState.values : settingsSnapshot();
  const text = settings.hideGoalPrefix
    ? item.data.text.replace(GOAL_PREFIX_PATTERN, "")
    : item.data.text;

  return (
    <View style={{ gap: 4 }}>
      <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 6 }}>
        {settings.sentIndicatorStyle === "badge" ? (
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 3,
              paddingHorizontal: 6,
              paddingVertical: 1,
              borderRadius: 999,
              backgroundColor: theme.colors.surface2,
              marginTop: 2,
            }}
          >
            <Icon name="Target" size={11} color={theme.colors.accent} />
            <Text
              style={{
                color: theme.colors.accent,
                fontSize: 10,
                fontWeight: "700",
                textTransform: "uppercase",
                letterSpacing: 0.5,
              }}
            >
              {t("badge.goal")}
            </Text>
          </View>
        ) : null}
        <View style={{ flex: 1, flexShrink: 1 }}>
          <Markdown>{text}</Markdown>
        </View>
      </View>
      {settings.sentIndicatorStyle === "caption" ? (
        <Text
          style={{
            color: theme.colors.foregroundMuted,
            fontSize: 11,
            lineHeight: 15,
            paddingRight: 4,
            textAlign: "right",
            alignSelf: "stretch",
          }}
        >
          {t("captions.sentAsGoal")}
        </Text>
      ) : null}
      {settings.instructionsDisplay === "chip" ? (
        <Text style={{ color: theme.colors.foregroundMuted, fontSize: 10, lineHeight: 14, paddingLeft: 4 }}>
          {t("kickoff.chipCaption", {
            // Raw n/max was "0/0" for unlimited goals — nonsense. Use the
            // same counter formatter every other surface does (n/∞).
            value: goal ? (formatNudgeCounter(goal.nudges, goal.maxNudges, "fraction") ?? "?") : "?",
          })}
        </Text>
      ) : null}
      {settings.instructionsDisplay === "inline" && goal ? (
        <Text style={{ color: theme.colors.foregroundMuted, fontSize: 11, lineHeight: 15 }}>
          {t("kickoff.inlineBody", {
            objective: goal.objective,
            // maxNudges 0 means unlimited — showing "0" reads as a zero cap.
            value: goal.maxNudges === 0 ? "∞" : `${goal.maxNudges}`,
          })}
        </Text>
      ) : null}
    </View>
  );
}

import type { PluginTimelineItemProps } from "@getpaseo/plugin/client";
import { useRpc, useTranslation } from "@getpaseo/plugin/client";
import { Icon } from "@getpaseo/plugin/client/ui";
import { useEffect, useRef, useState } from "react";
import { Text, View } from "react-native";
import { goalListRpc } from "../shared/goal";
import { goalText } from "./i18n";

export interface NudgeMessageData {
  agentId: string;
  nudge: number;
}

/**
 * An auto-continue user message, collapsed by the timeline transformer into a
 * one-line micro caption. The full instruction text still reaches the agent —
 * it is only hidden from the chat.
 */
export function NudgeMessage({ item, theme }: PluginTimelineItemProps<NudgeMessageData>) {
  const { t } = useTranslation(goalText);
  const list = useRpc(goalListRpc);
  const listRef = useRef(list);
  listRef.current = list;
  const [maxNudges, setMaxNudges] = useState<number | null>(null);
  useEffect(() => {
    let cancelled = false;
    void listRef
      .current({})
      .then((result) => {
        if (!cancelled) {
          setMaxNudges(result.goals.find((entry) => entry.agentId === item.data.agentId)?.maxNudges ?? null);
        }
      })
      .catch(() => {
        // Show without the limit.
      });
    return () => {
      cancelled = true;
    };
  }, [item.data.agentId]);
  const counter = maxNudges !== null ? `${item.data.nudge}/${maxNudges}` : `${item.data.nudge}`;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 4, paddingVertical: 1 }}>
      <Icon name="RotateCw" size={10} color={theme.colors.foregroundMuted} />
      <Text style={{ color: theme.colors.foregroundMuted, fontSize: 10, lineHeight: 14 }}>
        {t("common.autoContinue", { value: counter })}
      </Text>
    </View>
  );
}

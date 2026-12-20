import type { PluginTimelineItemProps } from "@getpaseo/plugin/client";
import { useTranslation } from "@getpaseo/plugin/client";
import { Icon, Markdown } from "@getpaseo/plugin/client/ui";
import { Text, View } from "react-native";
import { goalText } from "./i18n";

export interface KickoffMessageData {
  text: string;
}

/**
 * The user's kickoff message with the goal badge prepended, replacing the
 * original user_message row via the timeline transformer. Host markdown
 * renders the verbatim text; the badge is a compact inline pill at its start.
 */
export function KickoffMessage({ item, theme }: PluginTimelineItemProps<KickoffMessageData>) {
  const { t } = useTranslation(goalText);
  return (
    <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 6 }}>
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
      <View style={{ flex: 1, flexShrink: 1 }}>
        <Markdown>{item.data.text}</Markdown>
      </View>
    </View>
  );
}

import { useSettings, useTranslation } from "@getpaseo/plugin/client";
import { ComposerPill, Icon } from "@getpaseo/plugin/client/ui";
import { useState } from "react";
import { Platform, Text, View } from "react-native";
import type { Goal } from "../shared/goal";
import { goalSettings, type InstructionsDisplay } from "../shared/settings";
import { goalText } from "./i18n";
import { GoalStatusRow } from "./goal-status-row";
import { formatNudgeCounter, truncateObjective } from "./nudge-counter";
import { STATUS_ICON } from "./goal-footer";

type Theme = Parameters<typeof GoalStatusRow>[0]["theme"];
export type StatusPosition = "footer" | "pill" | "pinned";

interface MockBubbleProps {
  theme: Theme;
  text: string;
  own?: boolean;
  badge?: string;
}

function MockBubble({ theme, text, own = false, badge }: MockBubbleProps) {
  return (
    <View style={{ flexDirection: "row", justifyContent: own ? "flex-end" : "flex-start" }}>
      <View
        style={{
          maxWidth: "75%",
          borderRadius: 8,
          paddingHorizontal: 8,
          paddingVertical: 4,
          backgroundColor: own ? theme.colors.surface2 : theme.colors.surface1,
          borderWidth: 1,
          borderColor: theme.colors.border,
        }}
      >
        {badge ? (
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 3,
              alignSelf: "flex-start",
              borderWidth: 1,
              borderColor: theme.colors.foregroundMuted,
              borderRadius: 6,
              paddingHorizontal: 5,
              marginBottom: 3,
            }}
          >
            <Icon name="Target" size={9} color={theme.colors.foregroundMuted} />
            <Text style={{ color: theme.colors.foregroundMuted, fontSize: 9, lineHeight: 12 }}>{badge}</Text>
          </View>
        ) : null}
        <Text style={{ color: theme.colors.foreground, fontSize: 11, lineHeight: 15 }} numberOfLines={2}>
          {text}
        </Text>
      </View>
    </View>
  );
}

/**
 * Interactive miniature chat for the settings preview: mock messages, mock
 * pill track, mock composer — with the real goal-status component placed in
 * the position the selected statusPosition puts it. Buttons operate on a
 * useState-driven mock goal: pause/resume flip the status, edit rewrites the
 * objective, clear removes the card entirely.
 */
export function GoalStatusPreview({
  theme,
  position,
}: {
  theme: Theme;
  position: StatusPosition;
}) {
  const { t } = useTranslation(goalText);
  const [goal, setGoal] = useState<Goal | null>(() => ({
    agentId: "preview",
    objective: t("preview.objective"),
    status: "active",
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    nudges: 4,
    maxNudges: 20,
    consecutiveFailures: 0,
  }));
  const [editing, setEditing] = useState(false);

  // pinned pins the card fixed just above the composer only on web; on
  // native there is no pinned hook so it degrades to the footer placement —
  // mirror that exactly in the preview so settings match the real client.
  const effectivePosition =
    position === "pinned" && Platform.OS !== "web" ? "footer" : position;

  const row = goal ? (
    <GoalStatusRow
      goal={goal}
      theme={theme}
      busy={false}
      editing={editing}
      onEditStart={() => setEditing(true)}
      onEditDone={() => setEditing(false)}
      onPause={() => setGoal({ ...goal, status: "paused" })}
      onResume={() => setGoal({ ...goal, status: "active", nudges: goal.maxNudges === 0 ? goal.nudges + 1 : Math.min(goal.nudges + 1, goal.maxNudges) })}
      onClear={() => setGoal(null)}
      onEditSave={async (objective) => {
        setGoal({ ...goal, objective });
        return true;
      }}
    />
  ) : null;

  const card = row ? (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        borderWidth: 1,
        borderColor: theme.colors.border,
        backgroundColor: theme.colors.surface1,
        borderRadius: 10,
        paddingHorizontal: 8,
        paddingVertical: 4,
      }}
    >
      {row}
    </View>
  ) : null;

  // Mirror the real pill: settings-driven counter and truncation, or the
  // preview lies about exactly the knobs this screen changes.
  const settings = useSettings(goalSettings);
  const counterStyle = settings.status === "ready" ? settings.values.counterStyle : "fraction";
  const objectiveLength = settings.status === "ready" ? settings.values.objectiveLength : "short";
  const counter = formatNudgeCounter(goal?.nudges ?? 0, goal?.maxNudges ?? 0, counterStyle);
  const pillObjective = goal ? truncateObjective(goal.objective, objectiveLength) : "";
  const pill = goal ? (
    <ComposerPill
      icon={STATUS_ICON[goal.status]}
      label={counter ? `${pillObjective} · ${counter}` : pillObjective}
      title={goal.objective}
      onPress={() => {}}
    />
  ) : null;

  return (
    <View testID="settings-preview" style={{ position: "relative", gap: 6 }}>
      {/* Transcript area */}
      <View
        style={{
          borderWidth: 1,
          borderColor: theme.colors.border,
          borderRadius: 8,
          padding: 8,
          gap: 5,
          backgroundColor: theme.colors.surface0,
        }}
      >
        <Text style={{ color: theme.colors.foregroundMuted, fontSize: 9, textTransform: "uppercase", letterSpacing: 0.5 }}>
          {t("preview.transcriptLabel")}
        </Text>
        {(() => {
          // Kickoff bubble preview: the user's own message renders verbatim;
          // the two settings transform it live, exactly as the DOM injector
          // does in the real transcript.
          const hidePrefix = settings.status === "ready" ? settings.values.hideGoalPrefix : true;
          const indicator = settings.status === "ready" ? settings.values.sentIndicatorStyle : "caption";
          const verbatim = t("preview.userMessage");
          const stripped = verbatim.replace(/^\s*\/goal\b[ \t]*/, "");
          return (
            <View>
              <MockBubble
                theme={theme}
                own
                text={hidePrefix ? stripped : verbatim}
                badge={indicator === "badge" ? t("kickoff.badgeLabel") : undefined}
              />
              {indicator === "caption" ? (
                <Text
                  style={{
                    color: theme.colors.foregroundMuted,
                    opacity: 0.7,
                    fontSize: 9,
                    lineHeight: 12,
                    textAlign: "right",
                    paddingRight: 4,
                  }}
                >
                  {t("kickoff.sentAsGoal")}
                </Text>
              ) : null}
            </View>
          );
        })()}
        <MockBubble theme={theme} text={t("preview.assistantMessage")} />
        {effectivePosition === "footer" && card ? <View style={{ flexDirection: "row" }}>{card}</View> : null}
      </View>

      {/* Pill track */}
      {effectivePosition !== "pill" ? null : null}
      <View
        style={{
          borderWidth: 1,
          borderColor: theme.colors.border,
          borderRadius: 8,
          paddingHorizontal: 8,
          paddingVertical: 4,
          flexDirection: "row",
          alignItems: "center",
          gap: 6,
          backgroundColor: theme.colors.surface1,
        }}
      >
        {position === "pill" && pill ? pill : null}
        {/* A second plugin's chip — real tracks rarely hold only one pill. */}
        <View
          style={{
            borderWidth: 1,
            borderColor: theme.colors.border,
            borderRadius: 999,
            paddingHorizontal: 8,
            paddingVertical: 2,
            backgroundColor: theme.colors.surface2,
          }}
        >
          <Text style={{ color: theme.colors.foregroundMuted, fontSize: 10 }}>{t("preview.otherPillLabel")}</Text>
        </View>
      </View>

      {/* Pinned: real client pins the card fixed just above the composer only
          on web. On native there is no pinned hook, so it degrades to the
          footer card at the tail of the transcript. Mirror that honestly. */}
      {/* pinned on web: card pinned just above the composer */}
      {effectivePosition === "pinned" && card ? (
        <View style={{ alignSelf: "stretch" }}>{card}</View>
      ) : null}

      {/* Composer */}
      <View
        style={{
          borderWidth: 1,
          borderColor: theme.colors.border,
          borderRadius: 10,
          paddingHorizontal: 10,
          paddingVertical: 8,
          flexDirection: "row",
          alignItems: "center",
          backgroundColor: theme.colors.surface2,
        }}
      >
        <Text style={{ flex: 1, color: theme.colors.foregroundMuted, fontSize: 10 }}>{t("preview.composerPlaceholder")}</Text>
        <Text style={{ color: theme.colors.accent, fontSize: 10 }}>↑</Text>
      </View>

    </View>
  );
}

import { useTranslation } from "@getpaseo/plugin/client";
import { ComposerPill } from "@getpaseo/plugin/client/ui";
import { useState } from "react";
import { Text, View } from "react-native";
import type { Goal } from "../shared/goal";
import type { InstructionsDisplay } from "../shared/settings";
import { goalText } from "./i18n";
import { GoalStatusRow } from "./goal-status-row";
import { formatNudgeCounter } from "./nudge-counter";
import { STATUS_ICON } from "./goal-footer";

type Theme = Parameters<typeof GoalStatusRow>[0]["theme"];
export type StatusPosition = "footer" | "pill" | "pinned";

interface MockBubbleProps {
  theme: Theme;
  text: string;
  own?: boolean;
}

function MockBubble({ theme, text, own = false }: MockBubbleProps) {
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

  const pill = goal ? (
    <ComposerPill
      icon={STATUS_ICON[goal.status]}
      label={`${goal.objective.length > 24 ? `${goal.objective.slice(0, 24)}…` : goal.objective} · ${formatNudgeCounter(goal.nudges, goal.maxNudges)}`}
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
        <MockBubble theme={theme} own text={t("preview.userMessage")} />
        <MockBubble theme={theme} text={t("preview.assistantMessage")} />
        {position === "footer" && card ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
            {card}
            <Text style={{ color: theme.colors.accent, fontSize: 9 }}>←</Text>
          </View>
        ) : null}
      </View>

      {/* Pill track */}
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
        <Text style={{ color: theme.colors.foregroundMuted, fontSize: 9, textTransform: "uppercase", letterSpacing: 0.5 }}>
          {t("preview.pillTrackLabel")}
        </Text>
        {position === "pill" && pill ? (
          <>
            {pill}
            <Text style={{ color: theme.colors.accent, fontSize: 9 }}>←</Text>
          </>
        ) : null}
      </View>

      {/* Composer */}
      <View
        style={{
          borderWidth: 1,
          borderColor: theme.colors.border,
          borderRadius: 8,
          paddingHorizontal: 8,
          paddingVertical: 6,
          backgroundColor: theme.colors.surface2,
        }}
      >
        <Text style={{ color: theme.colors.foregroundMuted, fontSize: 10 }}>{t("preview.composerPlaceholder")}</Text>
      </View>

      {/* Pinned overlay: absolute inside the preview canvas — real mode is
          viewport-fixed; the miniature shows relative position. */}
      {position === "pinned" && card ? (
        <View
          pointerEvents="box-none"
          style={{
            position: "absolute",
            bottom: 34,
            left: 12,
            right: 12,
            flexDirection: "row",
            alignItems: "center",
            gap: 4,
          }}
        >
          {card}
          <Text style={{ color: theme.colors.accent, fontSize: 9 }}>←</Text>
        </View>
      ) : null}
    </View>
  );
}

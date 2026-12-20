import { useTranslation } from "@getpaseo/plugin/client";
import { Icon, TextInput } from "@getpaseo/plugin/client/ui";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import type { Goal } from "../shared/goal";
import { goalText } from "./i18n";
import { formatNudgeCounter } from "./nudge-counter";
import { STATUS_ICON } from "./goal-footer";

type Theme = {
  colors: {
    surface0: string;
    surface1: string;
    surface2: string;
    border: string;
    foreground: string;
    foregroundMuted: string;
    accent: string;
    statusSuccess: string;
    statusWarning: string;
    statusDanger: string;
  };
  fontSize?: { content?: number };
};

export function statusColorOf(goal: Goal, theme: Theme): string {
  return goal.status === "active"
    ? theme.colors.accent
    : goal.status === "completed"
      ? theme.colors.statusSuccess
      : goal.status === "paused"
        ? theme.colors.statusWarning
        : theme.colors.statusDanger;
}

export interface GoalStatusRowProps {
  goal: Goal;
  theme: Theme;
  busy: boolean;
  editing: boolean;
  onEditStart(): void;
  onEditDone(): void;
  onPause(): void;
  onResume(): void;
  onClear(): void;
  onEditSave(objective: string, maxNudges?: number): Promise<boolean>;
  /** Popovers are roomier; default false renders the tight single-line footer density. */
  spacious?: boolean;
}

/**
 * One goal status line: status glyph + badge, objective (or edit field),
 * nudge counter, icon-only actions. Shared by the chat footer card and the
 * composer pill popover.
 */
export function GoalStatusRow({
  goal,
  theme,
  busy,
  editing,
  onEditStart,
  onEditDone,
  onPause,
  onResume,
  onClear,
  onEditSave,
  spacious = false,
}: GoalStatusRowProps) {
  const { t } = useTranslation(goalText);
  const [draft, setDraft] = useState(goal.objective);
  const [limitDraft, setLimitDraft] = useState(goal.maxNudges === 0 ? "" : String(goal.maxNudges));
  const fs = theme.fontSize?.content ?? 12;
  const statusColor = statusColorOf(goal, theme);

  const limitText = limitDraft.trim();
  const limitValid = limitText === "" || /^\d+$/.test(limitText);
  const parsedLimit = limitText === "" ? 0 : limitValid ? Number(limitText) : undefined;

  const save = async () => {
    const objective = draft.trim();
    if (!objective || parsedLimit === undefined) {
      return;
    }
    if (await onEditSave(objective, parsedLimit)) {
      onEditDone();
    }
  };

  const gap = spacious ? 8 : 6;
  const statusPart = (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 4, flexShrink: 0 }}>
      <Icon name={STATUS_ICON[goal.status]} size={12} color={statusColor} />
      <Text
        style={{
          color: statusColor,
          fontSize: fs - 2,
          fontWeight: "700",
          textTransform: "uppercase",
          letterSpacing: 0.5,
        }}
      >
        {t(`status.${goal.status}`)}
      </Text>
    </View>
  );
  const counterPart = (
    <Text style={{ color: theme.colors.foregroundMuted, fontSize: fs - 2, flexShrink: 0 }}>
      {t("common.autoContinue", { value: formatNudgeCounter(goal.nudges, goal.maxNudges) })}
    </Text>
  );

  if (editing) {
    return (
      <View style={{ flex: 1, gap: 6 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap }}>
          {statusPart}
          {counterPart}
        </View>
        <TextInput
          value={draft}
          onChangeText={setDraft}
          multiline
          autoFocus
          style={{
            color: theme.colors.foreground,
            fontSize: fs,
            borderWidth: 1,
            borderColor: theme.colors.border,
            borderRadius: 6,
            paddingHorizontal: 8,
            paddingVertical: 4,
            backgroundColor: theme.colors.surface0,
          }}
        />
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <Text style={{ color: theme.colors.foregroundMuted, fontSize: fs - 2 }}>{t("edit.limitLabel")}</Text>
          <TextInput
            value={limitDraft}
            onChangeText={setLimitDraft}
            keyboardType="number-pad"
            placeholder="∞"
            style={{
              width: 56,
              color: theme.colors.foreground,
              fontSize: fs,
              borderWidth: 1,
              borderColor: limitValid ? theme.colors.border : theme.colors.statusDanger,
              borderRadius: 6,
              paddingHorizontal: 8,
              paddingVertical: 3,
              backgroundColor: theme.colors.surface0,
            }}
          />
          <Text style={{ color: theme.colors.foregroundMuted, fontSize: fs - 2 }}>{t("edit.limitHint")}</Text>
        </View>
        <View style={{ flexDirection: "row", gap: 6 }}>
          <IconButton
            icon="Check"
            label={t("buttons.save")}
            theme={theme}
            disabled={busy || draft.trim().length === 0 || !limitValid}
            onPress={() => void save()}
          />
          <IconButton
            icon="X"
            label={t("buttons.cancel")}
            theme={theme}
            disabled={busy}
            onPress={onEditDone}
          />
        </View>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, flexDirection: "row", alignItems: "center", gap }}>
      {statusPart}
      <Text
        style={{
          flex: 1,
          flexShrink: 1,
          color: theme.colors.foreground,
          fontSize: fs,
          lineHeight: fs + 4,
        }}
        numberOfLines={1}
      >
        {goal.objective}
      </Text>
      {counterPart}
      {goal.status === "active" ? (
        <IconButton icon="Pause" label={t("buttons.pause")} theme={theme} disabled={busy} onPress={onPause} />
      ) : null}
      {goal.status === "paused" ? (
        <IconButton icon="Play" label={t("buttons.resume")} theme={theme} disabled={busy} onPress={onResume} />
      ) : null}
      <IconButton icon="Pencil" label={t("buttons.edit")} theme={theme} disabled={busy} onPress={onEditStart} />
      <IconButton icon="Trash2" label={t("buttons.clear")} theme={theme} disabled={busy} onPress={onClear} />
    </View>
  );
}

interface IconButtonProps {
  icon: string;
  label: string;
  theme: Theme;
  disabled: boolean;
  onPress(): void;
}

function IconButton({ icon, label, theme, disabled, onPress }: IconButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={4}
      style={({ pressed }) => ({
        padding: 4,
        borderRadius: 4,
        backgroundColor: pressed ? theme.colors.surface2 : "transparent",
        opacity: disabled ? 0.4 : 1,
      })}
    >
      <Icon name={icon} size={14} color={theme.colors.foregroundMuted} />
    </Pressable>
  );
}

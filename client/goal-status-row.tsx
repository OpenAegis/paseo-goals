import { useSettings, useTranslation } from "@getpaseo/plugin/client";
import { Icon, TextInput } from "@getpaseo/plugin/client/ui";
import { useEffect, useRef, useState } from "react";
import { Platform, Pressable, Text, View } from "react-native";
import type { Goal } from "../shared/goal";
import { goalText } from "./i18n";
import { formatNudgeCounter } from "./nudge-counter";
import { STATUS_ICON } from "./goal-footer";
import { goalSettings } from "../shared/settings";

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
  /** "compact" single-line (pill popover, pinned) or "card" two-line list layout (chat footer). */
  variant?: "compact" | "card";
}

/**
 * One goal status line: status glyph + badge, objective (or edit field),
 * nudge counter, actions. Shared by the chat footer card and the composer
 * pill popover. Display density follows the display settings snapshot
 * (synced by whichever surface loads settings first).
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
  variant = "compact",
}: GoalStatusRowProps) {
  const { t } = useTranslation(goalText);
  const [draft, setDraft] = useState(goal.objective);
  // Auto-growing edit field: react-native-web's textarea defaults to the
  // browser's rows=2 (~48px) regardless of content, so a one-line objective
  // wastes a line and long ones hide text. onContentSizeChange never fires
  // on web text inputs (host bundle wires it only for scroll containers),
  // so measure the DOM node directly: zeroing height makes scrollHeight
  // report the true content height (1 line = 28px, 3 lines = 64px,
  // verified live).
  const [inputHeight, setInputHeight] = useState(30);
  const objectiveInputRef = useRef<any>(null); // any: the plugin TextInput ref type is RN-instance-typed but resolves to the DOM node on web
  useEffect(() => {
    if (!editing || Platform.OS !== "web") {
      return;
    }
    // The plugin TextInput forwards refs to the underlying node; on web
    // that is the textarea element itself.
    const node = objectiveInputRef.current as HTMLTextAreaElement | null;
    if (!node || typeof node.scrollHeight !== "number") {
      return;
    }
    const measure = () => {
      const previous = node.style.height;
      node.style.height = "0px";
      const content = node.scrollHeight;
      node.style.height = previous;
      // +2 covers the border — padding is already inside scrollHeight.
      setInputHeight(Math.min(Math.max(content + 2, 30), 160));
    };
    measure();
    node.addEventListener("input", measure);
    return () => node.removeEventListener("input", measure);
  }, [editing]);
  const [limitDraft, setLimitDraft] = useState(goal.maxNudges === 0 ? "" : String(goal.maxNudges));
  // Drafts initialize once — re-sync only when editing is ENTERED, or a
  // reopened editor shows the stale draft of the previous session. Syncing
  // on every goal change would clobber in-progress typing when a poll
  // updates the goal mid-edit.
  const wasEditing = useRef(false);
  useEffect(() => {
    if (editing && !wasEditing.current) {
      setDraft(goal.objective);
      setLimitDraft(goal.maxNudges === 0 ? "" : String(goal.maxNudges));
    }
    wasEditing.current = editing;
  }, [editing, goal.objective, goal.maxNudges]);
  const fs = theme.fontSize?.content ?? 12;
  const statusColor = statusColorOf(goal, theme);
  const settingsState = useSettings(goalSettings);
  const display = settingsState.status === "ready" ? settingsState.values : null;
  const showStatusText = display?.showStatusText ?? true;
  const counterStyle = display?.counterStyle ?? "fraction";
  const buttonLabels = display?.buttonLabels ?? false;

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
      {showStatusText ? (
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
      ) : null}
    </View>
  );
  const counter = formatNudgeCounter(goal.nudges, goal.maxNudges, counterStyle);
  const counterPart = counter !== null ? (
    <Text style={{ color: theme.colors.foregroundMuted, fontSize: fs - 2, flexShrink: 0 }}>
      {t("common.autoContinue", { value: counter })}
    </Text>
  ) : null;

  if (editing) {
    return (
      <View style={{ flex: 1, gap: 6 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap }}>
          {statusPart}
          {counterPart}
        </View>
        <TextInput
          ref={objectiveInputRef}
          value={draft}
          onChangeText={setDraft}
          multiline
          autoFocus
          placeholder={t("edit.objectivePlaceholder")}
          style={{
            width: "100%",
            height: inputHeight,
            color: theme.colors.foreground,
            fontSize: fs,
            borderWidth: 1,
            borderColor: theme.colors.accent,
            borderRadius: 6,
            paddingHorizontal: 8,
            paddingVertical: 5,
            backgroundColor: theme.colors.surface0,
          }}
        />
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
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
          <Text style={{ color: theme.colors.foregroundMuted, fontSize: fs - 2, flexShrink: 1 }}>{t("edit.limitHint")}</Text>
          <View style={{ flex: 1 }} />
          <TextButton
            label={t("buttons.save")}
            theme={theme}
            tone="accent"
            disabled={busy || draft.trim().length === 0 || !limitValid}
            onPress={() => void save()}
          />
          <TextButton label={t("buttons.cancel")} theme={theme} disabled={busy} onPress={onEditDone} />
        </View>
      </View>
    );
  }

  const resumable = goal.status === "paused" || goal.status === "completed" || goal.status === "blocked";

  const actions = (
    <>
      {goal.status === "active" ? (
        <IconButton icon="Pause" label={t("buttons.pause")} theme={theme} disabled={busy} onPress={onPause} showLabel={buttonLabels} />
      ) : null}
      {resumable ? (
        <IconButton icon="Play" label={t("buttons.resume")} theme={theme} disabled={busy} onPress={onResume} showLabel={buttonLabels} />
      ) : null}
      <IconButton icon="Pencil" label={t("buttons.edit")} theme={theme} disabled={busy} onPress={onEditStart} showLabel={buttonLabels} />
      <IconButton icon="Trash2" label={t("buttons.clear")} theme={theme} disabled={busy} onPress={onClear} showLabel={buttonLabels} />
    </>
  );

  if (variant === "card") {
    // Two-line list-card layout (mirrors the plugin/settings list cards):
    // line 1 is the objective at content size in the foreground color — the
    // card's subject; line 2 is the meta row in muted small print: colored
    // status glyph + label, the nudge counter, and the actions right-aligned.
    return (
      <View style={{ flex: 1, gap: 4 }}>
        <Text
          style={{
            color: theme.colors.foreground,
            fontSize: fs + 1,
            lineHeight: fs + 5,
          }}
          numberOfLines={2}
        >
          {goal.objective}
        </Text>
        <View style={{ flexDirection: "row", alignItems: "center", gap }}>
          {statusPart}
          {counterPart}
          <View style={{ flex: 1 }} />
          {actions}
        </View>
      </View>
    );
  }

  // Compact: the original single-line row for the composer pill popover and
  // the floating pinned card — dense surfaces where vertical space is scarce.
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
      {actions}
    </View>
  );
}

interface IconButtonProps {
  icon: string;
  label: string;
  theme: Theme;
  disabled: boolean;
  showLabel?: boolean;
  onPress(): void;
}

function IconButton({ icon, label, theme, disabled, showLabel = false, onPress }: IconButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={4}
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: 3,
        padding: 4,
        borderRadius: 4,
        backgroundColor: pressed ? theme.colors.surface2 : "transparent",
        opacity: disabled ? 0.4 : 1,
      })}
    >
      <Icon name={icon} size={14} color={theme.colors.foregroundMuted} />
      {showLabel ? (
        <Text style={{ color: theme.colors.foregroundMuted, fontSize: 11 }}>{label}</Text>
      ) : null}
    </Pressable>
  );
}

interface TextButtonProps {
  label: string;
  theme: Theme;
  disabled: boolean;
  tone?: "accent" | "plain";
  onPress(): void;
}

function TextButton({ label, theme, disabled, tone = "plain", onPress }: TextButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 6,
        borderWidth: 1,
        borderColor: tone === "accent" ? theme.colors.accent : theme.colors.border,
        backgroundColor: pressed ? theme.colors.surface2 : tone === "accent" ? theme.colors.surface1 : "transparent",
        opacity: disabled ? 0.4 : 1,
      })}
    >
      <Text style={{ color: tone === "accent" ? theme.colors.accent : theme.colors.foregroundMuted, fontSize: 11, fontWeight: "600" }}>
        {label}
      </Text>
    </Pressable>
  );
}

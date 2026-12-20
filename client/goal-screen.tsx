import type { PluginScreenProps } from "@getpaseo/plugin/client";
import { useRpc, useSettings, useTranslation } from "@getpaseo/plugin/client";
import { Icon } from "@getpaseo/plugin/client/ui";
import { useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import {
  goalClearRpc,
  goalListRpc,
  goalPauseRpc,
  goalResumeRpc,
  type Goal,
} from "../shared/goal";
import { goalSettings } from "../shared/settings";
import { goalText } from "./i18n";
import { formatNudgeCounter } from "./nudge-counter";

const POLL_INTERVAL_MS = 4000;

export function GoalScreen({ theme, layout, navigation }: PluginScreenProps) {
  const { t } = useTranslation(goalText);
  const list = useRpc(goalListRpc);
  const pause = useRpc(goalPauseRpc);
  const resume = useRpc(goalResumeRpc);
  const clear = useRpc(goalClearRpc);
  const listRef = useRef(list);
  listRef.current = list;
  const [goals, setGoals] = useState<Goal[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyAgentId, setBusyAgentId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const tick = async () => {
      try {
        const result = await listRef.current({});
        if (!cancelled) {
          setGoals(result.goals);
          setError(null);
        }
      } catch (caught) {
        if (!cancelled) {
          setError(String(caught));
        }
      }
    };
    void tick();
    const timer = setInterval(tick, POLL_INTERVAL_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, []);

  const refresh = async () => {
    try {
      const result = await listRef.current({});
      setGoals(result.goals);
      setError(null);
    } catch (caught) {
      setError(String(caught));
    }
  };

  const run = async (agentId: string, action: (input: { agentId: string }) => Promise<unknown>) => {
    setBusyAgentId(agentId);
    try {
      await action({ agentId });
      await refresh();
    } catch (caught) {
      setError(String(caught));
    } finally {
      setBusyAgentId(null);
    }
  };

  const padding = layout.compact ? 16 : 24;

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.colors.surface0 }}
      contentContainerStyle={{ padding, gap: 12 }}
    >
      <Text style={{ color: theme.colors.foregroundMuted, fontSize: 13, lineHeight: 18 }}>
        {t("screen.headerHint")}
      </Text>

      {error ? (
        <Text style={{ color: theme.colors.statusDanger, fontSize: 12 }}>{error}</Text>
      ) : null}

      {goals === null ? (
        <Text style={{ color: theme.colors.foregroundMuted, fontSize: 13 }}>
          {t("screen.loading")}
        </Text>
      ) : goals.length === 0 ? (
        <Text style={{ color: theme.colors.foregroundMuted, fontSize: 13 }}>
          {t("screen.empty")}
        </Text>
      ) : (
        goals.map((goal) => (
          <GoalRow
            key={goal.agentId}
            goal={goal}
            theme={theme}
            busy={busyAgentId === goal.agentId}
            onPause={() => void run(goal.agentId, pause)}
            onResume={() => void run(goal.agentId, resume)}
            onClear={() => void run(goal.agentId, clear)}
            onOpen={
              navigation ? () => navigation.openAgent({ agentId: goal.agentId }) : undefined
            }
          />
        ))
      )}
    </ScrollView>
  );
}

interface GoalRowProps {
  goal: Goal;
  theme: PluginScreenProps["theme"];
  busy: boolean;
  onPause(): void;
  onResume(): void;
  onClear(): void;
  onOpen?: () => void;
}

function GoalRow({ goal, theme, busy, onPause, onResume, onClear, onOpen }: GoalRowProps) {
  const { t } = useTranslation(goalText);
  const settings = useSettings(goalSettings);
  const counterStyle = settings.status === "ready" ? settings.values.counterStyle : "fraction";
  const agentTitle = goal.agentTitle ?? goal.agentId.slice(0, 8);
  const statusColor =
    goal.status === "active"
      ? theme.colors.accent
      : goal.status === "completed"
        ? theme.colors.statusSuccess
        : goal.status === "paused"
          ? theme.colors.statusWarning
          : theme.colors.statusDanger;

  return (
    <View
      style={{
        borderWidth: 1,
        borderColor: theme.colors.border,
        backgroundColor: theme.colors.surface1,
        borderRadius: 10,
        padding: 12,
        gap: 8,
      }}
    >
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
        }}
      >
        <Text
          style={{ color: theme.colors.foreground, fontSize: 13, fontWeight: "600" }}
          numberOfLines={1}
        >
          {agentTitle}
        </Text>
        <Text
          style={{
            color: statusColor,
            fontSize: 10,
            fontWeight: "700",
            textTransform: "uppercase",
            letterSpacing: 0.5,
          }}
        >
          {t(`status.${goal.status}`)}
        </Text>
      </View>

      <Text style={{ color: theme.colors.foreground, fontSize: 13, lineHeight: 18 }} numberOfLines={4}>
        {goal.objective}
      </Text>

      <Text style={{ color: theme.colors.foregroundMuted, fontSize: 11 }}>
        {(() => {
          // Honor counterStyle like every other surface; hidden removes the
          // counter segment entirely instead of printing an empty label.
          const counter = formatNudgeCounter(goal.nudges, goal.maxNudges, counterStyle);
          return counter !== null ? t("common.autoContinue", { value: counter }) : "";
        })()}
        {goal.status === "blocked" && goal.blockedReason ? ` · ${goal.blockedReason}` : ""}
        {goal.status === "paused" && goal.pausedReason ? ` · ${goal.pausedReason}` : ""}
      </Text>

      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {goal.status === "active" ? (
          <ActionButton icon="Pause" label={t("buttons.pause")} theme={theme} disabled={busy} onPress={onPause} />
        ) : null}
        {goal.status === "paused" || goal.status === "completed" || goal.status === "blocked" ? (
          <ActionButton icon="Play" label={t("buttons.resume")} theme={theme} disabled={busy} onPress={onResume} />
        ) : null}
        <ActionButton icon="Trash2" label={t("buttons.clear")} theme={theme} disabled={busy} onPress={onClear} />
        {onOpen ? (
          <ActionButton icon="ArrowRight" label={t("buttons.openAgent")} theme={theme} disabled={false} onPress={onOpen} />
        ) : null}
      </View>
    </View>
  );
}

interface ActionButtonProps {
  icon: string;
  label: string;
  theme: PluginScreenProps["theme"];
  disabled: boolean;
  onPress(): void;
}

function ActionButton({ icon, label, theme, disabled, onPress }: ActionButtonProps) {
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
        gap: 4,
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 4,
        borderWidth: 1,
        borderColor: theme.colors.border,
        backgroundColor: pressed ? theme.colors.surface2 : theme.colors.surface0,
        opacity: disabled ? 0.6 : 1,
      })}
    >
      <Icon name={icon} size={12} color={theme.colors.foreground} />
      <Text style={{ color: theme.colors.foreground, fontSize: 12, lineHeight: 16 }}>{label}</Text>
    </Pressable>
  );
}

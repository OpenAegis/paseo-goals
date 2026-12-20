import type { PluginChatFooterItemProps } from "@getpaseo/plugin/client";
import { useSettings, useTranslation } from "@getpaseo/plugin/client";
import { useEffect, useState } from "react";
import { Platform, View } from "react-native";
import type { GoalStatus } from "../shared/goal";
import { goalSettings } from "../shared/settings";
import { goalText } from "./i18n";
import { useAgentGoal } from "./use-agent-goal";
import { GoalStatusRow } from "./goal-status-row";
import { syncSettingsCache } from "./settings-cache";

export const STATUS_ICON: Record<GoalStatus, string> = {
  active: "Target",
  paused: "Pause",
  completed: "CircleCheck",
  blocked: "OctagonAlert",
};

/**
 * HACK — "pinned" mode: react-native-web passes `position: "fixed"` through
 * as real CSS (the host composer itself relies on this). The wrapper is
 * click-through (`pointerEvents="none"`); the card re-centers on the chat
 * column (the host's default contentMaxWidth, 820px) and is clickable again.
 * The bottom offset is measured live against the host composer's
 * `message-input-root` DOM node via ResizeObserver, because the composer
 * height varies with queued messages, attachments and the toolbar. A host
 * layout change can still break the anchor; non-web platforms fall back to
 * the in-flow footer placement.
 */
function useComposerBottomOffset(): number {
  const [bottom, setBottom] = useState(120);
  useEffect(() => {
    if (Platform.OS !== "web" || typeof document === "undefined") {
      return;
    }
    let observer: ResizeObserver | null = null;
    const measure = () => {
      const node = document.querySelector('[data-testid="message-input-root"]');
      if (!node) {
        return;
      }
      const rect = node.getBoundingClientRect();
      setBottom(Math.max(8, Math.round(window.innerHeight - rect.top + 6)));
    };
    const attach = () => {
      const node = document.querySelector('[data-testid="message-input-root"]');
      if (node) {
        observer = new ResizeObserver(measure);
        observer.observe(node);
        measure();
      }
    };
    attach();
    // The composer mounts after the transcript on first render; retry once.
    const retry = window.setTimeout(attach, 500);
    window.addEventListener("resize", measure);
    return () => {
      observer?.disconnect();
      window.clearTimeout(retry);
      window.removeEventListener("resize", measure);
    };
  }, []);
  return bottom;
}

const PINNED_CARD_WIDTH = { width: "100%", maxWidth: 820 } as const;

export function GoalFooter({ agentId, theme }: PluginChatFooterItemProps) {
  useTranslation(goalText);
  const settings = useSettings(goalSettings);
  if (settings.status === "ready") {
    syncSettingsCache(settings.values);
  }
  const state = useAgentGoal(agentId);
  const [editing, setEditing] = useState(false);
  const pinnedBottom = useComposerBottomOffset();

  if (settings.status !== "ready") {
    return null;
  }
  const position = settings.values.statusPosition;
  const pinned = position === "pinned" && Platform.OS === "web";
  if (position !== "footer" && !pinned) {
    return null;
  }
  if (!state.goal) {
    return null;
  }

  const row = (
    <GoalStatusRow
      goal={state.goal}
      theme={theme}
      busy={state.busy}
      editing={editing}
      onEditStart={() => setEditing(true)}
      onEditDone={() => setEditing(false)}
      onPause={state.pause}
      onResume={state.resume}
      onClear={state.clear}
      onEditSave={state.edit}
    />
  );

  const cardStyle = {
    flexDirection: "row" as const,
    alignItems: "center" as const,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surface1,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 5,
  };

  if (pinned) {
    // RNW types don't include `fixed`; verified pass-through in the host bundle.
    return (
      <View
        pointerEvents="none"
        style={[
          {
            position: "fixed",
            bottom: pinnedBottom,
            left: 0,
            right: 0,
            zIndex: 50,
            alignItems: "center",
          } as never,
        ]}
      >
        <View pointerEvents="auto" style={[cardStyle, PINNED_CARD_WIDTH]}>
          {row}
        </View>
      </View>
    );
  }

  return <View style={[cardStyle, { marginTop: 8 }]}>{row}</View>;
}

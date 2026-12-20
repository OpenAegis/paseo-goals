import type { PluginChatFooterItemProps } from "@getpaseo/plugin/client";
import { useSettings, useTranslation } from "@getpaseo/plugin/client";
import { useEffect, useRef, useState } from "react";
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
 * HACK: fixed positioning needs pixel geometry, which React Native's layout
 * system does not expose. The card anchors to our own composer pill's DOM
 * node: the host renders every pill item with
 * `data-testid="plugin-composer-pill-<pluginId>-<itemId>"`, which survives
 * build minification. The card sits at the pill track's bottom edge — exactly
 * between the track and the queued-messages/input region. When the pill is
 * absent (hidden because the position isn't `pill`, or the user never set a
 * goal in it yet) the fallback anchors to the composer input root. Measured
 * once per frame resize via ResizeObserver + window listeners. Native clients
 * don't evaluate this (the position falls back to the in-flow footer there).
 */
/**
 * Pinned rendering: the card stays at its React-owned position inside the
 * footer container and visually floats via `position: fixed` — the node
 * never moves in the DOM, so React's commit never conflicts with it. Every
 * DOM-reparenting variant crashed in production (`removeChild` on nodes
 * React no longer owned) and leaked dead duplicate cards; this approach has
 * no DOM writes at all. Measured live in the host: no ancestor applies
 * transform/filter/contain, so fixed coordinates are viewport-true.
 *
 * Position: right above the message input, at the input's width. The input
 * root is `data-testid="message-input-root"` inside this pane. Scoped per
 * pane via ancestor climbing for split-view.
 */

interface FixedSlot {
  left: number;
  top: number;
  width: number;
}

function measureSlot(node: HTMLElement, cardHeight: number): FixedSlot | null {
  // Split-view safety: use the message input inside THIS pane, not the first
  // in document order.
  let input: Element | null = null;
  for (let ancestor: HTMLElement | null = node.parentElement; ancestor; ancestor = ancestor.parentElement) {
    const scoped = ancestor.querySelector('[data-testid="message-input-root"]');
    if (scoped) {
      input = scoped;
      break;
    }
  }
  if (!input) {
    input = document.querySelector('[data-testid="message-input-root"]');
  }
  if (!(input instanceof HTMLElement)) {
    return null;
  }
  const rect = input.getBoundingClientRect();
  if (rect.width === 0) {
    return null;
  }
  // The host's native rhythm: 10px above the input, matching the pill-to-input
  // gap exactly, so with-card and no-card layouts share one spacing cadence.
  return { left: rect.left, top: rect.top - cardHeight - 10, width: rect.width };
}

function useFixedPinning(
  ref: { current: unknown },
  active: boolean,
): void {
  useEffect(() => {
    if (!active || Platform.OS !== "web" || typeof document === "undefined") {
      return;
    }
    const apply = () => {
      const raw = ref.current as unknown;
      const node = raw instanceof HTMLElement ? raw : null;
      if (!node) {
        return;
      }
      const slot = measureSlot(node, node.getBoundingClientRect().height || 34);
      if (!slot) {
        return;
      }
      node.style.position = "fixed";
      node.style.left = `${slot.left}px`;
      node.style.top = `${slot.top}px`;
      node.style.width = `${slot.width}px`;
    };
    const clear = () => {
      const raw = ref.current as unknown;
      const node = raw instanceof HTMLElement ? raw : null;
      if (!node) {
        return;
      }
      node.style.position = "";
      node.style.left = "";
      node.style.top = "";
      node.style.width = "";
    };
    apply();
    // Re-measure on viewport changes plus a slow cadence: sidebar toggles and
    // pill appearance shift the input without a resize event. 500ms is cheap
    // (four style writes) and bounded to this footer item's lifetime.
    const interval = window.setInterval(apply, 500);
    window.addEventListener("resize", apply);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("resize", apply);
      clear();
    };
  }, [active]);
}

export function GoalFooter({ agentId, theme }: PluginChatFooterItemProps) {
  useTranslation(goalText);
  const settings = useSettings(goalSettings);
  if (settings.status === "ready") {
    syncSettingsCache(settings.values);
  }
  const state = useAgentGoal(agentId);
  const [editing, setEditing] = useState(false);
  const cardRef = useRef<View>(null);
  const position = settings.status === "ready" ? settings.values.statusPosition : null;
  const pinned = position === "pinned" && Platform.OS === "web";
  const inFooter = position === "footer";
  const visible = Boolean(state.goal) && (pinned || inFooter) && settings.status === "ready";
  useFixedPinning(cardRef, visible && pinned);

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

  // The card NEVER unmounts while the footer item lives: hiding with
  // display:none keeps the host node alive, so React never re-creates it and
  // the DOM insertion trick cannot leak dead copies. Without this, any
  // goal-appearance toggle orphaned the moved node — and the orphan's
  // buttons are dead, which is how Pause clicks vanished.
  return (
    <View
      ref={cardRef}
      style={[
        { width: "100%" },
        visible && inFooter ? { marginTop: 8 } : null,
        visible ? cardStyle : { display: "none" as const },
      ]}
    >
      {state.goal ? (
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
      ) : null}
    </View>
  );
}

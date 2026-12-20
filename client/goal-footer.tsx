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
 * The pinned card is inserted **in-flow** into the composer column, between
 * the pill track and the message input. Earlier iterations floated it with
 * `position: fixed` reparented to `document.body`; that lost every battle
 * that mattered: the card covered popups (z-index wars), its spacing was
 * eyeballed, and nothing re-laid-out on window resize or sidebar toggles.
 * In-flow insertion has none of those problems — the browser lays the card
 * out like any other composer row, full width, correct at every viewport.
 *
 * Insertion point: the lowest common ancestor of the pill track and the
 * input root, right before the LCA child that contains the input. When no
 * pill exists the card goes directly before the input root instead. React
 * keeps writing into the moved node (the object reference never changes),
 * and the effect re-runs every render because subtree rebuilds can recreate
 * the node. Cleanup re-appends the node to its original slot so React's
 * unmount path never throws.
 */
function useComposerInsertion(ref: { current: unknown }, active: boolean) {
  const originalSlot = useRef<{ parent: HTMLElement; next: Node | null } | null>(null);
  // Navigation away and back recreates the composer DOM; the card node is
  // discarded with it and no React re-render fires, so the render-bound
  // effect below never re-runs. A slow interval re-asserts insertion — cheap
  // (three property reads when already inserted) and bounded to the footer
  // item's own lifetime.
  useEffect(() => {
    if (!active || Platform.OS !== "web" || typeof document === "undefined") {
      return;
    }
    const reassert = () => {
      const raw = ref.current as unknown;
      const node = raw instanceof HTMLElement ? raw : null;
      if (!node) {
        return;
      }
      const host = insertionSlot(node);
      if (!host) {
        return;
      }
      if (node.parentNode === host.parent && node.nextSibling === host.before) {
        return;
      }
      if (!originalSlot.current && node.parentElement && node.parentNode !== host.parent) {
        originalSlot.current = { parent: node.parentElement, next: node.nextSibling };
      }
      host.parent.insertBefore(node, host.before);
    };
    const interval = window.setInterval(reassert, 500);
    return () => window.clearInterval(interval);
  }, [active]);
  useEffect(() => {
    if (!active || Platform.OS !== "web" || typeof document === "undefined") {
      return;
    }
    const raw = ref.current as unknown;
    const node = raw instanceof HTMLElement ? raw : null;
    if (!node) {
      return;
    }
    const host = insertionSlot(node);
    if (!host) {
      return;
    }
    if (node.parentNode === host.parent && node.nextSibling === host.before) {
      return;
    }
    if (!originalSlot.current && node.parentElement) {
      originalSlot.current = { parent: node.parentElement, next: node.nextSibling };
    }
    host.parent.insertBefore(node, host.before);
    return () => {
      const slot = originalSlot.current;
      if (slot && node.parentNode !== slot.parent) {
        if (slot.next && slot.next.parentNode === slot.parent) {
          slot.parent.insertBefore(node, slot.next);
        } else {
          slot.parent.appendChild(node);
        }
      }
      originalSlot.current = null;
    };
  });
}

function insertionSlot(node: HTMLElement): { parent: HTMLElement; before: Node | null } | null {
  const input = document.querySelector('[data-testid="message-input-root"]');
  if (!(input instanceof HTMLElement)) {
    return null;
  }
  // Fixed-depth climb, NOT a width chain: timeline rows share the responsive
  // narrow width with the composer column (both 820 in the measured layout),
  // so a same-width climb escapes the composer and lands inside the scrolling
  // history — the card then appears appended to the message stream. The host
  // anatomy is input → wrapper → wrapper → composer column (3 levels); class
  // names are per-build hashes but the depth is stable within a session.
  const inputWidth = input.getBoundingClientRect().width;
  if (inputWidth === 0) {
    return null;
  }
  let host: HTMLElement | null = input;
  for (let depth = 0; depth < 3; depth++) {
    host = host?.parentElement ?? null;
  }
  if (!host) {
    return null;
  }
  // Validation, fail-closed: a wrong slot is worse than no slot — skip this
  // round and let the 500ms re-assert retry once the layout settles.
  if (Math.abs(host.getBoundingClientRect().width - inputWidth) >= 2) {
    return null;
  }
  if (!host.contains(input)) {
    return null;
  }
  if (host.querySelector("[data-history-row-id]")) {
    return null;
  }
  if (host.contains(node)) {
    // Card already inside the column — fine, positioning below still applies.
  }
  return { parent: host, before: host.firstChild };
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
  const pinnedActive = settings.status === "ready" && settings.values.statusPosition === "pinned" && Platform.OS === "web";
  useComposerInsertion(cardRef, pinnedActive && Boolean(state.goal));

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
    return (
      <View style={[{ width: "100%", marginTop: 2 }, cardStyle]} ref={cardRef}>
        {row}
      </View>
    );
  }

  return <View style={[cardStyle, { marginTop: 8 }]}>{row}</View>;
}

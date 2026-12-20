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
  // The insertion effect depends only on `active`: the 500ms re-assert
  // interval already covers subtree rebuilds that recreate the node, so
  // render-bound re-runs (every poll tick, every 4s) were pure churn.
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
    if (node.parentNode !== host.parent || node.nextSibling !== host.before) {
      if (!originalSlot.current && node.parentElement) {
        originalSlot.current = { parent: node.parentElement, next: node.nextSibling };
      }
      host.parent.insertBefore(node, host.before);
    }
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
  }, [active]);
}

function insertionSlot(node: HTMLElement): { parent: HTMLElement; before: Node | null } | null {
  // Split-view safety: `document.querySelector` finds the FIRST composer in
  // DOM order — agent A's — even when this footer renders in agent B's pane.
  // The footer subtree lives inside its own agent's chat pane, so climb from
  // the card node to the lowest ancestor containing a message-input-root and
  // use that input; fall back to the document-wide query only when no
  // ancestor has one (detached or unexpected host layout).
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
  // Structural criterion, not depth and not width-chains: wrapper depths and
  // widths both vary with layout state (timeline rows share the responsive
  // narrow width), which is how earlier versions leaked the card into the
  // message stream. The composer column is instead the input root's LOWEST
  // ancestor that is free of timeline rows ([data-history-row-id]).
  const inputWidth = input.getBoundingClientRect().width;
  if (inputWidth === 0) {
    return null;
  }
  // The composer column is the HIGHEST narrow (input-width), row-free
  // ancestor. Stop climbing on either signal: a width jump means we left the
  // composer's centered constraint for the full-width shell, and a timeline
  // row means we hit the shared chat container — either way the card would
  // land outside the composer.
  let host: HTMLElement | null = null;
  let cursor: HTMLElement | null = input.parentElement;
  while (cursor && cursor !== document.body) {
    if (cursor.querySelector("[data-history-row-id]")) {
      break;
    }
    if (host && Math.abs(cursor.getBoundingClientRect().width - inputWidth) >= 2) {
      break;
    }
    host = cursor;
    cursor = cursor.parentElement;
  }
  if (!host) {
    return null;
  }
  if (!host.contains(input)) {
    return null;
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
      <View style={[{ width: "100%", marginBottom: -2 }, cardStyle]} ref={cardRef}>
        {row}
      </View>
    );
  }

  return <View style={[cardStyle, { marginTop: 8 }]}>{row}</View>;
}

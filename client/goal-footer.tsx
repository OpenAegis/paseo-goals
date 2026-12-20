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
function useComposerInsertion(ref: { current: unknown }, active: boolean, uid: string) {
  const originalSlot = useRef<{ parent: HTMLElement; next: Node | null } | null>(null);

  // Orphan reaper: moving DOM nodes out from under React occasionally leaves
  // dead copies behind (React re-creates a host node when an error interrupts
  // its commit; the abandoned node renders stale state with dead handlers —
  // clicking an orphan's buttons does nothing). Any goal card in this pane
  // that is not our live node is such a corpse and gets removed. The card
  // now renders unconditionally (hidden when inactive), which prevents the
  // create-by-delete cycle from arising in the first place; the reaper is
  // the safety net for navigation rebuilds and legacy copies.
  const reap = (node: HTMLElement) => {
    for (let ancestor: HTMLElement | null = node.parentElement; ancestor; ancestor = ancestor.parentElement) {
      if (ancestor.querySelector('[data-testid="plugin-chat-footer-items"]')) {
        for (const orphan of Array.from(ancestor.querySelectorAll("[data-goal-card]"))) {
          if (orphan instanceof HTMLElement && orphan !== node && orphan.getAttribute("data-goal-card") !== uid) {
            orphan.remove();
          }
        }
        return;
      }
    }
  };

  const reassert = () => {
    const raw = ref.current as unknown;
    const node = raw instanceof HTMLElement ? raw : null;
    if (!node) {
      return;
    }
    reap(node);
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

  // The interval re-asserts insertion at 500ms: navigation away and back
  // recreates the composer DOM without any React re-render, and this is the
  // only mechanism that re-pins the card afterwards.
  useEffect(() => {
    if (!active || Platform.OS !== "web" || typeof document === "undefined") {
      return;
    }
    const interval = window.setInterval(reassert, 500);
    reassert();
    return () => window.clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, uid]);

  // Activation edge: insert immediately (the interval alone would leave a
  // 500ms flash), and restore the node to its original slot when pinning
  // deactivates so the in-flow footer position works again.
  useEffect(() => {
    if (!active || Platform.OS !== "web" || typeof document === "undefined") {
      return;
    }
    reassert();
    const raw = ref.current as unknown;
    const node = raw instanceof HTMLElement ? raw : null;
    return () => {
      const slot = originalSlot.current;
      if (slot && node && node.parentNode !== slot.parent) {
        if (slot.next && slot.next.parentNode === slot.parent) {
          slot.parent.insertBefore(node, slot.next);
        } else {
          slot.parent.appendChild(node);
        }
      }
      originalSlot.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, uid]);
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
  const uid = useRef(`goal-card-${agentId}`).current;

  const position = settings.status === "ready" ? settings.values.statusPosition : null;
  const pinned = position === "pinned" && Platform.OS === "web";
  const inFooter = position === "footer";
  const visible = Boolean(state.goal) && (pinned || inFooter) && settings.status === "ready";
  useComposerInsertion(cardRef, visible && pinned, uid);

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
      {...({ dataSet: { goalCard: uid } } as Record<string, unknown>)}
      style={[
        { width: "100%" },
        visible && pinned ? { marginBottom: -2 } : null,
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

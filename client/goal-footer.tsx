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

interface ComposerColumn {
  parent: HTMLElement;
  before: Node | null;
}

/**
 * Locates the composer column: the input root's highest narrow (input-width)
 * ancestor free of timeline rows. Identical to the pre-fixed insertion
 * geometry — the column is where in-flow rows (pill track excluded) live.
 */
function composerColumn(node: HTMLElement): ComposerColumn | null {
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
  const inputWidth = input.getBoundingClientRect().width;
  if (inputWidth === 0) {
    return null;
  }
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
  if (!host || !host.contains(input)) {
    return null;
  }
  return { parent: host, before: host.firstChild };
}

/**
 * Pinned rendering, final architecture: a foreign placeholder div the host
 * React tree never owns is inserted in-flow at the top of the composer
 * column. It EXPANDS the layout — spacing comes from real layout, exactly
 * like the in-flow insertion did — while the React-rendered card floats
 * over it with position:fixed, aligned to the placeholder's rect every
 * 500ms. Neither node ever crosses ownership lines: the placeholder is
 * foreign from birth (React never inserts/removes/reorders it), the card
 * never moves in the DOM. The earlier variants each died on one of those
 * violations: moving the React card broke commits with removeChild crashes
 * and dead duplicates; a bare fixed overlay cannot grow the dead zone, so
 * the card covered the pill track whenever the pill rendered.
 */
function useFixedPinning(ref: { current: unknown }, active: boolean): void {
  useEffect(() => {
    if (!active || Platform.OS !== "web" || typeof document === "undefined") {
      return;
    }
    const placeholder = document.createElement("div");
    placeholder.setAttribute("data-goal-card-placeholder", "true");
    placeholder.style.cssText = "width:100%;flex-shrink:0;pointer-events:none;margin-bottom:-2px;";

    const apply = () => {
      const raw = ref.current as unknown;
      const node = raw instanceof HTMLElement ? raw : null;
      if (!node) {
        return;
      }
      const col = composerColumn(node);
      if (!col) {
        return;
      }
      // assert placeholder position (navigation rebuilds the column)
      if (placeholder.parentNode !== col.parent || placeholder.nextSibling !== col.before) {
        col.parent.insertBefore(placeholder, col.before);
      }
      // height sync: the placeholder reserves exactly the card's height.
      // The column's 12px flex gap supplies spacing on both sides; the -2px
      // bottom margin trims the card-to-input side back to the host's native
      // 10px pill-to-input rhythm, so with-card and no-card gaps match.
      const cardHeight = node.getBoundingClientRect().height || 34;
      placeholder.style.height = `${cardHeight}px`;
      const rect = placeholder.getBoundingClientRect();
      if (rect.width === 0) {
        return;
      }
      node.style.position = "fixed";
      node.style.left = `${rect.left}px`;
      node.style.top = `${rect.top}px`;
      node.style.width = `${rect.width}px`;
    };
    const clear = () => {
      placeholder.remove();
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
    borderRadius: 8,
    paddingHorizontal: inFooter ? 12 : 10,
    paddingVertical: inFooter ? 8 : 5,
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
          variant={inFooter ? "card" : "compact"}
        />
      ) : null}
    </View>
  );
}

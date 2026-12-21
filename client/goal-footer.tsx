import type { PluginChatFooterItemProps } from "@getpaseo/plugin/client";
import { useSettings, useTranslation } from "@getpaseo/plugin/client";
import { useEffect, useRef, useState } from "react";
import { Platform, View } from "react-native";
import type { GoalStatus } from "../shared/goal";
import { goalSettings } from "../shared/settings";
import { goalText } from "./i18n";
import { startKickoffInjection } from "./kickoff-injector";
import { useAgentGoal } from "./use-agent-goal";
import { GoalStatusRow } from "./goal-status-row";
import { syncSettingsCache } from "./settings-cache";

export const STATUS_ICON: Record<GoalStatus, string> = {
  active: "Target",
  paused: "Pause",
  completed: "CircleCheck",
  blocked: "OctagonAlert",
};

interface ComposerColumn {
  parent: HTMLElement;
  before: Node | null;
}

/**
 * Locates the composer column: the input root's highest narrow (input-width)
 * ancestor free of timeline rows.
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
  // No document-global fallback: in composer-less surfaces (sheet, embed) the
  // scoped climb finds nothing, and a global query would pin this pane's card
  // into a DIFFERENT agent's composer. A missing composer means there is
  // nothing correct to pin to — bail.
  if (!(input instanceof HTMLElement)) {
    return null;
  }
  const inputWidth = input.getBoundingClientRect().width;
  if (inputWidth === 0) {
    // Width-0 inputs are hidden retained tabs; pinning to them shows nothing.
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

    // Track every element we flattened so re-anchoring (navigation rebuilds
    // swap the card's ancestor chain) releases the OLD chain — otherwise
    // scaffold elements stay z-flattened forever, a slow leak of layout
    // damage invisible until something else needs the z-index back.
    const flattened = new Map<HTMLElement, string>();
    const releaseStale = (node: HTMLElement | null) => {
      for (const [el, wasZ] of Array.from(flattened)) {
        // Fresh means: still an ancestor of the card (el.contains(node)) —
        // anything else left the chain when navigation rebuilt the scaffold.
        if (node && el.contains(node)) {
          continue;
        }
        if (el.isConnected) {
          el.style.zIndex = wasZ;
          el.removeAttribute("data-goal-flattened");
        }
        flattened.delete(el);
      }
    };
    const apply = () => {
      const raw = ref.current as unknown;
      const node = raw instanceof HTMLElement ? raw : null;
      if (!node) {
        releaseStale(null);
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
      node.style.zIndex = "500";
      // Stacking-context jailbreak: the card's z-500 only competes inside its
      // nearest stacking context, and unistyles puts position:relative
      // z-index:0 on scaffold ancestors — the composer column (a later
      // sibling context) always wins the hit test no matter how large our
      // z-index is, making the card's buttons unclickable. Flattening the
      // card's own positioned ancestors merges them into the root context
      // where z-500 applies globally. Safe here: the chat scaffold and the
      // composer only overlap exactly at the placeholder strip, which is
      // precisely where the card must win; nothing else reorders.
      releaseStale(node);
      let el = node.parentElement;
      let depth = 0;
      while (el && el !== document.body && depth < 20) {
        const cs = getComputedStyle(el);
        if (cs.zIndex !== "auto" && !flattened.has(el)) {
          flattened.set(el, cs.zIndex);
          el.setAttribute("data-goal-flattened", cs.zIndex);
          el.style.zIndex = "auto";
        }
        el = el.parentElement;
        depth++;
      }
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
      node.style.zIndex = "";
      // Restore every flattened scaffold ancestor, wherever it lives now.
      for (const [el, wasZ] of Array.from(flattened)) {
        if (el.isConnected) {
          el.style.zIndex = wasZ;
          el.removeAttribute("data-goal-flattened");
        }
        flattened.delete(el);
      }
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
  const { t } = useTranslation(goalText);
  const settings = useSettings(goalSettings);
  if (settings.status === "ready") {
    syncSettingsCache(settings.values);
  }
  const state = useAgentGoal(agentId);
  const [editing, setEditing] = useState(false);
  const cardRef = useRef<View>(null);
  const position = settings.status === "ready" ? settings.values.statusPosition : null;
  const pinned = position === "pinned" && Platform.OS === "web";
  // pinned can't float off the web — without this fallback the card would
  // render nowhere at all on native, hiding the goal entirely.
  const inFooter = position === "footer" || (position === "pinned" && Platform.OS !== "web");
  const visible = Boolean(state.goal) && (pinned || inFooter) && settings.status === "ready";
  useFixedPinning(cardRef, visible && pinned);
  // Kickoff bubble DOM injection: strip the /goal command text and inject
  // the indicator inside the native row. Runs per-agent but the singleton is
  // idempotent; the copy simply refreshes with the active locale.
  const hideGoalPrefix = settings.status === "ready" ? settings.values.hideGoalPrefix : true;
  const sentIndicatorStyle = settings.status === "ready" ? settings.values.sentIndicatorStyle : "caption";
  useEffect(() => {
    startKickoffInjection({
      captionText: t("kickoff.sentAsGoal"),
      badgeText: t("kickoff.badgeLabel"),
      hidePrefix: hideGoalPrefix,
      indicator: sentIndicatorStyle,
    });
  }, [t, hideGoalPrefix, sentIndicatorStyle]);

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
  // display:none keeps the host node identity stable, so React never
  // re-creates it — re-creation was the trigger for every dead-duplicate
  // failure the earlier DOM-moving design suffered.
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

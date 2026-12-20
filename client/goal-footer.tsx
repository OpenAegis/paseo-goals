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

const PINNED_CARD_WIDTH = { width: "100%", maxWidth: 820 } as const;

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
function usePillTrackAnchor(): { top: number; left: number; width: number } {
  const [rect, setRect] = useState({ top: 0, left: 0, width: 0 });
  useEffect(() => {
    if (Platform.OS !== "web" || typeof document === "undefined") {
      return;
    }
    const measure = () => {
      const input = document.querySelector('[data-testid="message-input-root"]');
      const inputRect = input instanceof HTMLElement ? input.getBoundingClientRect() : null;
      // Horizontal geometry always comes from the input root (same width as
      // the track); vertical anchoring uses any visible composer pill — never
      // its parent, which can be a display:contents wrapper (zero rect).
      const pills = document.querySelectorAll('[data-testid*="plugin-composer-pill"]');
      let top: number | null = null;
      for (const pill of Array.from(pills)) {
        if (!(pill instanceof HTMLElement)) {
          continue;
        }
        const pillRect = pill.getBoundingClientRect();
        if (pillRect.width > 0 && pillRect.height > 0) {
          // Pill height ≈ track height; 1-2px padding error is acceptable.
          top = pillRect.bottom + 2;
          break;
        }
      }
      let next: { top: number; left: number; width: number } | null = null;
      if (inputRect) {
        next = {
          top: top ?? inputRect.top - 30,
          left: inputRect.left,
          width: inputRect.width,
        };
      } else if (top !== null) {
        next = { top, left: 0, width: 0 };
      }
      setRect((prev) =>
        next && (Math.abs(prev.top - next.top) > 1 || Math.abs(prev.left - next.left) > 1 || Math.abs(prev.width - next.width) > 1)
          ? next
          : prev,
      );
    };
    measure();
    const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null;
    const input = document.querySelector('[data-testid="message-input-root"]');
    if (observer && input instanceof HTMLElement) {
      observer.observe(input);
    }
    window.addEventListener("resize", measure);
    const interval = window.setInterval(measure, 1000);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", measure);
      window.clearInterval(interval);
    };
  }, []);
  return rect;
}

/**
 * HACK: `z-index` inside the chat tree cannot win — host ancestors form their
 * own stacking contexts (`position: relative; z-index: 0` on unistyles layout
 * containers), so the card always loses to the composer regardless of its
 * z-index. Browser-verified fix: imperatively move the card's DOM node onto
 * `document.body`. React keeps writing into the moved node (its reference is
 * unchanged), while painting and hit-testing follow the body's top-level
 * stacking context. Cleanup re-appends the node to its original parent so
 * React's unmount `parent.removeChild` never throws.
 */
function useBodyReparent(ref: { current: unknown }, active: boolean) {
  const originalSlot = useRef<{ parent: HTMLElement; next: Node | null } | null>(null);
  // No dependency array: React subtree rebuilds (e.g. toggling edit mode) can
  // recreate the DOM node, so every render must re-ensure the reparenting.
  useEffect(() => {
    if (!active || Platform.OS !== "web") {
      return;
    }
    // RNW forwards View refs to the host div on web; guard anyway.
    const raw = ref.current as unknown;
    const node = raw instanceof HTMLElement ? raw : null;
    if (!node) {
      return;
    }
    if (node.parentNode === document.body) {
      return;
    }
    if (!originalSlot.current && node.parentElement) {
      originalSlot.current = { parent: node.parentElement, next: node.nextSibling };
    }
    document.body.appendChild(node);
    return () => {
      const slot = originalSlot.current;
      if (slot && node.parentNode === document.body) {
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

/**
 * The pinned card is `position: fixed` — it occupies no layout space, so
 * whatever it floats over gets covered. Browser measurement showed the card
 * (bottom 662) covering the input's first text line (starts 653). The only
 * way to sit "between pill track and input" without covering anything is to
 * push the input down: inject `marginTop` on the input root equal to the
 * card's height plus a small gap. The pill track is a separate row above the
 * input, so it stays put while the input (and everything below it) shifts
 * down, opening a real gap the card floats in. Re-applied on an interval
 * because host re-renders can reset inline styles; restored on cleanup.
 */
function useInputDisplacement(ref: { current: unknown }, active: boolean) {
  useEffect(() => {
    if (!active || Platform.OS !== "web" || typeof document === "undefined") {
      return;
    }
    const input = document.querySelector('[data-testid="message-input-root"]');
    if (!(input instanceof HTMLElement)) {
      return;
    }
    const apply = () => {
      const raw = ref.current as unknown;
      const node = raw instanceof HTMLElement ? raw : null;
      const height = node ? node.getBoundingClientRect().height : 0;
      const needed = height > 0 ? Math.ceil(height) + 6 : 0;
      const current = parseFloat(input.style.marginTop || "0") || 0;
      if (needed > 0 && Math.abs(current - needed) > 1) {
        input.style.marginTop = `${needed}px`;
      }
    };
    apply();
    const interval = window.setInterval(apply, 1000);
    return () => {
      window.clearInterval(interval);
      input.style.marginTop = "";
    };
  });
}

export function GoalFooter({ agentId, theme }: PluginChatFooterItemProps) {
  useTranslation(goalText);
  const settings = useSettings(goalSettings);
  if (settings.status === "ready") {
    syncSettingsCache(settings.values);
  }
  const state = useAgentGoal(agentId);
  const [editing, setEditing] = useState(false);
  const anchor = usePillTrackAnchor();
  const cardRef = useRef<View>(null);
  const pinnedActive = settings.status === "ready" && settings.values.statusPosition === "pinned" && Platform.OS === "web";
  useBodyReparent(cardRef, pinnedActive);
  useInputDisplacement(cardRef, pinnedActive && Boolean(state.goal));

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
      <View
        style={[
          {
            position: "fixed",
            top: anchor.top,
            left: anchor.width > 0 ? anchor.left + anchor.width / 2 : "50%",
            transform: "translateX(-50%)",
            zIndex: 9999,
            pointerEvents: "auto",
          } as never,
          PINNED_CARD_WIDTH,
          cardStyle,
        ]}
        ref={cardRef}
      >
        {row}
      </View>
    );
  }

  return <View style={[cardStyle, { marginTop: 8 }]}>{row}</View>;
}

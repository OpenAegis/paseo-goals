import { Platform } from "react-native";

/**
 * Kickoff bubble DOM injector.
 *
 * The plugin never transforms the `/goal` user message — the host renders it
 * as a 100% native bubble, and any transformer could only replace the row
 * wholesale. But the verbatim text carries a machine-readable marker
 * (`🎯 /goal …`), which is all we need: this module scans the live DOM,
 * strips the marker line from inside the native bubble, and injects the
 * small caption directly INTO the native row. Because the marker survives
 * every other plugin (it is just message text), injection composes with any
 * transformer ordering — worst case a competing plugin restyles the bubble,
 * but the text nodes we operate on are still the real ones.
 *
 * Mechanics, same trade playbook as the pinned card:
 * - text-node rewriting is safe because React only re-renders a message row
 *   when its own data changes; nudge traffic never touches other rows.
 * - injected nodes carry `data-goal-injected`; rows already processed carry
 *   `data-goal-processed` so the scan is idempotent.
 * - if React does unmount/remount the row (virtualized scroll), injected
 *   nodes die with it and the next scan re-creates them — self-healing.
 */

export interface KickoffCaptionCopy {
  sentAsGoal: string;
}

let observer: MutationObserver | null = null;
let interval: ReturnType<typeof setInterval> | null = null;
let copy: KickoffCaptionCopy = { sentAsGoal: "🎯 Sent as goal" };

// The marker is a same-line prefix — "🎯 /goal <objective>" — so stripping
// must remove ONLY the emoji + command token and keep the objective body.
// (The first version ate `[^\n]*` and swallowed the objective itself.)
const MARKER_STRIP_RE = /^(\s*)🎯\s*\/goal\b[ \t]*/;

function isKickoffRow(row: HTMLElement): boolean {
  return /^🎯\s*\/goal\b/.test((row.textContent ?? "").trim());
}

function stripMarkerTextNodes(row: HTMLElement): void {
  const walker = document.createTreeWalker(row, NodeFilter.SHOW_TEXT);
  const hits: Text[] = [];
  let node: Node | null;
  while ((node = walker.nextNode())) {
    if (typeof node.nodeValue === "string" && MARKER_STRIP_RE.test(node.nodeValue ?? "")) {
      hits.push(node as Text);
    }
  }
  for (const text of hits) {
    text.nodeValue = (text.nodeValue ?? "").replace(MARKER_STRIP_RE, "$1");
  }
}

function injectCaption(row: HTMLElement): void {
  if (row.querySelector("[data-goal-injected]")) {
    return;
  }
  // Insert the caption into the row's content column: the deepest flex
  // container that still spans the row width. Sibling-of-bubble placement
  // keeps it visually attached without touching bubble internals.
  const caption = document.createElement("div");
  caption.setAttribute("data-goal-injected", "true");
  // Inherit the row's own color at reduced opacity — theme-proof across light
  // and dark host themes, no guessing at palette variables.
  caption.style.cssText =
    "color:inherit;opacity:0.55;font-size:10px;line-height:14px;text-align:right;padding-right:4px;margin-top:2px;user-select:none;";
  caption.textContent = copy.sentAsGoal;

  // Prefer the direct child chain of the row: rows render as a vertical flex
  // (content column) whose children are the message blocks. Appending to the
  // row element itself is the safest universal anchor — native rows lay out
  // vertically, and worst case the caption sits a pixel lower than ideal.
  let host: HTMLElement = row;
  for (const child of Array.from(row.children) as HTMLElement[]) {
    const cs = getComputedStyle(child);
    if (cs.display === "flex" && cs.flexDirection === "column") {
      host = child;
    }
  }
  host.appendChild(caption);
}

function scan(): void {
  const scroller = document.querySelector('[data-testid="agent-chat-scroll"]');
  if (!scroller) {
    return;
  }
  const rows = scroller.querySelectorAll<HTMLElement>("[data-history-row-id]");
  for (const row of Array.from(rows)) {
    if (row.hasAttribute("data-goal-processed")) {
      continue;
    }
    if (!isKickoffRow(row)) {
      continue;
    }
    row.setAttribute("data-goal-processed", "true");
    stripMarkerTextNodes(row);
    injectCaption(row);
  }
}

/**
 * Idempotent. Called from components that mount per visible agent (footer,
 * pill) — the first caller wins; later calls update the caption copy.
 */
export function startKickoffInjection(nextCopy: KickoffCaptionCopy): void {
  if (Platform.OS !== "web" || typeof document === "undefined") {
    return;
  }
  copy = nextCopy;
  if (observer) {
    return;
  }
  scan();
  observer = new MutationObserver(() => scan());
  observer.observe(document.body, { childList: true, subtree: true });
  // Virtualized rows can remount outside observer timing windows; a slow
  // periodic pass is the cheap safety net.
  interval = setInterval(scan, 2000);
}

export function stopKickoffInjection(): void {
  observer?.disconnect();
  observer = null;
  if (interval) {
    clearInterval(interval);
    interval = null;
  }
}

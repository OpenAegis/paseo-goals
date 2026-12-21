import { Platform } from "react-native";

/**
 * Kickoff bubble DOM injector.
 *
 * The plugin never transforms the `/goal` user message — the host renders it
 * as a 100% native bubble, and any transformer could only replace the row
 * wholesale. But the verbatim text carries a machine-readable marker
 * (`🎯 /goal …`) and the send stamps a `goal-kickoff:` messageId, so this
 * module scans the live DOM, finds the rows by id, and rewrites them in
 * place: optionally strips the command text (bidirectional — the original
 * text nodes are cached, so toggling the setting back restores the verbatim
 * command), and injects the goal indicator (caption line next to the bubble,
 * or a badge chip inside it). Because row identity and marker both live in
 * the native message, injection composes with other plugins: even when a
 * competing transformer restyles the bubble, the text nodes are the real
 * ones (verified against beautiful-chat).
 *
 * React-safety trade playbook, same as the pinned card:
 * - React re-renders a message row only when its own data changes; nudge
 *   traffic never touches other rows.
 * - injected nodes carry `data-goal-injected`; scans are idempotent.
 * - virtualized remounts destroy injections along with the row, and the next
 *   scan re-creates them — self-healing.
 */

export type SentIndicator = "caption" | "badge" | "none";

export interface KickoffInjectorConfig {
  captionText: string;
  badgeText: string;
  /** Strip the `🎯 /goal` prefix from kickoff bubbles (restorable). */
  hidePrefix: boolean;
  /** Caption below the bubble, badge chip inside it, or nothing. */
  indicator: SentIndicator;
}

interface StripRecord {
  /** text node → its original (pre-strip) content. */
  originals: Array<{ node: Text; original: string }>;
}

let observer: MutationObserver | null = null;
let interval: ReturnType<typeof setInterval> | null = null;
let config: KickoffInjectorConfig = {
  captionText: "Sent as goal",
  badgeText: "goal",
  hidePrefix: true,
  indicator: "caption",
};

/** Lucide "target" glyph, same geometry the host renders — no emoji. */
const TARGET_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0"><circle cx="12" cy="12" r="10"></circle><circle cx="12" cy="12" r="6"></circle><circle cx="12" cy="12" r="2"></circle></svg>';

/** Per-row strip memory so hideGoalPrefix can round-trip. */
const stripMemory = new WeakMap<HTMLElement, StripRecord>();

const MARKER_STRIP_RE = /^(\s*)\/goal\b[ \t]*/;

function isKickoffRow(row: HTMLElement): boolean {
  // Identity comes from the message id, not text content: kickoff sends
  // carry `messageId: goal-kickoff:<agentId>:<ts>` and the host stamps rows
  // with it. Text-based detection dies the moment the marker is stripped;
  // id-based detection is immune to stripping, language, and text layout.
  return (row.getAttribute("data-history-row-id") ?? "").startsWith("goal-kickoff:");
}

function stripMarkerTextNodes(row: HTMLElement): void {
  if (stripMemory.has(row)) {
    return; // already stripped (records exist for restoration)
  }
  const walker = document.createTreeWalker(row, NodeFilter.SHOW_TEXT);
  const originals: StripRecord["originals"] = [];
  let node: Node | null;
  while ((node = walker.nextNode())) {
    const value = node.nodeValue ?? "";
    if (MARKER_STRIP_RE.test(value)) {
      originals.push({ node: node as Text, original: value });
    }
  }
  if (originals.length === 0) {
    return;
  }
  for (const { node: text } of originals) {
    text.nodeValue = (text.nodeValue ?? "").replace(MARKER_STRIP_RE, "$1");
  }
  stripMemory.set(row, { originals });
}

function restoreMarkerTextNodes(row: HTMLElement): void {
  const record = stripMemory.get(row);
  if (!record) {
    return;
  }
  for (const { node, original } of record.originals) {
    // Only restore if the node still carries its stripped content — if React
    // re-rendered it in the meantime the verbatim text is already back.
    if (node.isConnected && MARKER_STRIP_RE.test(node.nodeValue ?? "") === false) {
      node.nodeValue = original;
    }
  }
  stripMemory.delete(row);
}

/**
 * The bubble element: the deepest ancestor of the objective text that has a
 * visible background and border radius. Falls back to null when the layout
 * is not the classic bubble (e.g. a competing renderer already restructured
 * it) — injections then anchor to the row instead.
 */
function findBubble(row: HTMLElement): HTMLElement | null {
  const walker = document.createTreeWalker(row, NodeFilter.SHOW_TEXT);
  let first: Node | null = null;
  let n: Node | null;
  while ((n = walker.nextNode())) {
    if ((n.nodeValue ?? "").trim().length > 0 && !/^\d{1,2}:\d{2}/.test((n.nodeValue ?? "").trim())) {
      first = n;
      break;
    }
  }
  if (!first) {
    return null;
  }
  let el: HTMLElement | null = (first as Text).parentElement;
  while (el && el !== row) {
    const cs = getComputedStyle(el);
    if (cs.backgroundColor !== "rgba(0, 0, 0, 0)" && cs.backgroundColor !== "transparent" && parseFloat(cs.borderRadius) > 0) {
      return el;
    }
    el = el.parentElement;
  }
  return null;
}

function clearInjections(row: HTMLElement): void {
  for (const stale of Array.from(row.querySelectorAll("[data-goal-injected]"))) {
    stale.remove();
  }
}

function makeCaption(text: string): HTMLDivElement {
  const caption = document.createElement("div");
  caption.setAttribute("data-goal-injected", "caption");
  caption.style.cssText =
    "color:inherit;opacity:0.55;font-size:10px;line-height:13px;text-align:right;padding-right:4px;margin-top:1px;user-select:none;display:flex;align-items:center;justify-content:flex-end;gap:3px;";
  caption.innerHTML = `${TARGET_SVG}<span></span>`;
  (caption.lastElementChild as HTMLSpanElement).textContent = text;
  return caption;
}

function makeBadge(text: string): HTMLSpanElement {
  const badge = document.createElement("span");
  badge.setAttribute("data-goal-injected", "badge");
  badge.style.cssText =
    "display:inline-flex;align-items:center;gap:2px;font-size:10px;line-height:14px;padding:0 5px;margin-right:5px;border-radius:6px;border:1px solid currentColor;opacity:0.75;user-select:none;white-space:nowrap;vertical-align:middle;";
  badge.innerHTML = `${TARGET_SVG}<span></span>`;
  (badge.lastElementChild as HTMLSpanElement).textContent = text;
  return badge;
}


/** The first meaningful text node inside a kickoff row — the objective text
 * (or what remains of it after the command strip). Skips timestamps and
 * injected content. */
function firstObjectiveTextNode(row: HTMLElement): Text | null {
  const walker = document.createTreeWalker(row, NodeFilter.SHOW_TEXT);
  let n: Node | null;
  while ((n = walker.nextNode())) {
    const value = (n.nodeValue ?? "").trim();
    if (value.length < 2) continue;
    if (/^\d{1,2}:\d{2}/.test(value)) continue; // timestamps
    const parent = (n as Text).parentElement;
    if (parent && parent.closest("[data-goal-injected]")) continue;
    return n as Text;
  }
  return null;
}

function applyIndicator(row: HTMLElement): void {
  // Idempotence is load-bearing: our own injections trigger the observer,
  // and a clear+recreate that produces the same DOM is an infinite mutation
  // ping-pong that wedges the page (observed live: 100% busy renderer).
  // Skip everything when the row already carries exactly the wanted indicator.
  const existing = row.querySelector("[data-goal-injected]");
  if (config.indicator === "none") {
    if (existing) {
      clearInjections(row);
    }
    return;
  }
  if (existing && existing.getAttribute("data-goal-injected") === config.indicator) {
    return;
  }
  clearInjections(row);
  const bubble = findBubble(row);
  if (config.indicator === "badge") {
    const badge = makeBadge(config.badgeText);
    // Inline at the position the 🎯 marker used to occupy: directly before
    // the first objective text node, inside its own parent — the badge rides
    // the first line of the objective instead of taking a line of its own.
    const anchor = firstObjectiveTextNode(row);
    if (anchor && anchor.parentElement) {
      anchor.parentElement.insertBefore(badge, anchor);
    } else if (bubble) {
      bubble.insertBefore(badge, bubble.firstChild);
    } else {
      row.appendChild(badge);
    }
    return;
  }
  // caption: immediately after the bubble inside its parent — the wrapper is
  // a column flex, so the caption tucks right under the bubble instead of
  // drifting to the bottom of the row container.
  const caption = makeCaption(config.captionText);
  if (bubble && bubble.parentElement) {
    bubble.parentElement.insertBefore(caption, bubble.nextSibling);
  } else {
    row.appendChild(caption);
  }
}


/** Protocol tags in assistant messages are control tokens, not content —
 * whether correctly consumed or misembedded by a legacy-protocol agent.
 * Transformers cannot edit message text (their output must be plugin rows),
 * so display scrubbing happens here, in the DOM, same as the kickoff
 * indicator. Inline-code mentions are discussion ABOUT the protocol and
 * survive — matching the server-side scanner's own quoting rules.
 */
function scrubProtocolTags(row: HTMLElement): void {
  // Reasons can span line breaks, and markdown rendering splits a paragraph
  // into several text nodes — a single-node regex never reaches across the
  // boundary, so multi-line <goal-blocked>…</goal-blocked> survived intact.
  // The pass runs on the row's concatenated prose text instead: offsets are
  // mapped back onto the individual nodes, and every character a tag covers
  // is blanked in its own node. Inline-code spans stay untouched — they are
  // discussion ABOUT the protocol, exactly like the server-side scanner.
  const walker = document.createTreeWalker(row, NodeFilter.SHOW_TEXT);
  const nodes: Text[] = [];
  let node: Node | null;
  while ((node = walker.nextNode())) {
    const parent = (node as Text).parentElement;
    if (!parent || parent.closest("code") || parent.closest("[data-goal-injected]")) {
      continue;
    }
    nodes.push(node as Text);
  }
  if (!nodes.length) {
    return;
  }
  // Join with newlines so cross-node ranges mirror the visual line breaks.
  const joined = nodes.map((n) => n.nodeValue ?? "").join("\n");
  if (!/<goal-(complete|blocked)/.test(joined)) {
    return;
  }
  const ranges: Array<[number, number]> = [];
  for (const re of [/<goal-blocked>[\s\S]*?<\/goal-blocked>/g, /<goal-blocked\/>/g, /<goal-complete\/>/g]) {
    for (const m of joined.matchAll(re)) {
      ranges.push([m.index ?? 0, (m.index ?? 0) + m[0].length]);
    }
  }
  if (!ranges.length) {
    return;
  }
  let offset = 0;
  for (const text of nodes) {
    const len = (text.nodeValue ?? "").length;
    const nodeStart = offset;
    const nodeEnd = offset + len;
    offset = nodeEnd + 1; // account for the joining newline
    let value = text.nodeValue ?? "";
    let changed = false;
    for (const [start, end] of ranges) {
      const overlapStart = Math.max(start, nodeStart);
      const overlapEnd = Math.min(end, nodeEnd);
      if (overlapStart >= overlapEnd) {
        continue;
      }
      const localStart = overlapStart - nodeStart;
      const localEnd = overlapEnd - nodeStart;
      value = value.slice(0, localStart) + " ".repeat(localEnd - localStart) + value.slice(localEnd);
      changed = true;
    }
    if (changed) {
      text.nodeValue = value;
    }
  }
}

function scanAssistantRows(scroller: Element): void {
  // Cheap pre-filter at the scroller level before touching rows: the vast
  // majority of chats carry no protocol tags at all.
  if (!/<goal-(complete|blocked)/.test(scroller.textContent ?? "")) {
    return;
  }
  const rows = scroller.querySelectorAll<HTMLElement>("[data-history-row-id]");
  for (const row of Array.from(rows)) {
    if (isKickoffRow(row)) {
      continue;
    }
    scrubProtocolTags(row);
  }
}

function scan(): void {
  const scroller = document.querySelector('[data-testid="agent-chat-scroll"]');
  if (!scroller) {
    return;
  }
  const rows = scroller.querySelectorAll<HTMLElement>("[data-history-row-id]");
  for (const row of Array.from(rows)) {
    if (!isKickoffRow(row)) {
      continue;
    }
    // Prefix strip is bidirectional: strip records cache the original text
    // nodes, so toggling the setting off restores the verbatim command.
    if (config.hidePrefix) {
      stripMarkerTextNodes(row);
    } else {
      restoreMarkerTextNodes(row);
    }
    // Indicator re-application is cheap (idempotent clear+insert) and keeps
    // every visible row in sync with the current style selection.
    applyIndicator(row);
    row.setAttribute("data-goal-processed", "true");
  }
  scanAssistantRows(scroller);
}

/**
 * Idempotent. Called from components that mount per visible agent (footer,
 * pill) — the first caller starts the machinery; later calls update the
 * config and re-apply it to visible rows immediately.
 */
export function startKickoffInjection(nextConfig: KickoffInjectorConfig): void {
  if (Platform.OS !== "web" || typeof document === "undefined") {
    return;
  }
  config = nextConfig;
  if (observer) {
    scan();
    return;
  }
  scan();
  // Observe the body, not the scroller: the host REBUILDS the scroller
  // element on workspace/page navigation, and an observer bound to the dead
  // node never fires again — switching away and back left rows bare. Body
  // is immortal. Reentrancy converges because scan() is idempotent.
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

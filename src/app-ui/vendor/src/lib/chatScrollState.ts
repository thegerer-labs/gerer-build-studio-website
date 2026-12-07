export const INITIAL_TRANSCRIPT_WINDOW = 60;
export const MAX_CHAT_SCROLL_ENTRIES = 50;

export interface ScrollAnchor {
  messageId: string;
  /** Viewport top minus anchor element top in pixels (positive when scrolled partway into the message). */
  offsetPx: number;
}

export interface ChatScrollSnapshot {
  follow: boolean;
  windowSize: number;
  anchor: ScrollAnchor | null;
}

export interface VisibleMessageBox {
  id: string;
  top: number;
  bottom: number;
}

export function scrollKey(target: { botId: string } | { groupId: string }): string {
  return "groupId" in target ? `group:${target.groupId}` : `bot:${target.botId}`;
}

/**
 * Pure anchor capture: finds the first visible message in the scroll viewport
 * (first item whose bottom edge is below the container's top edge) and records
 * the pixel offset from the message's top edge to the viewport's top edge.
 */
export function captureScrollAnchor(
  containerTop: number,
  items: readonly VisibleMessageBox[],
): ScrollAnchor | null {
  if (items.length === 0) return null;
  for (const item of items) {
    if (item.bottom > containerTop) {
      return {
        messageId: item.id,
        offsetPx: Math.round(containerTop - item.top),
      };
    }
  }
  const last = items[items.length - 1];
  return {
    messageId: last.id,
    offsetPx: Math.round(containerTop - last.top),
  };
}

/**
 * Pure anchor restore: computes the scrollTop that places `anchor` back at the
 * exact same pixel offset within the viewport, regardless of width/reflow differences.
 */
export function computeAnchorScrollTop(
  currentScrollTop: number,
  containerTop: number,
  anchorTop: number,
  offsetPx: number,
  anchorHeight?: number,
): number {
  // In a wider column the message can be shorter than the saved offset (it wraps onto
  // fewer lines). Stay inside it so the same message is still the first one visible.
  const offset = anchorHeight !== undefined && anchorHeight > 0 ? Math.min(offsetPx, Math.floor(anchorHeight) - 1) : offsetPx;
  const next = currentScrollTop + (anchorTop - containerTop) + offset;
  return Math.max(0, Math.round(next));
}

/**
 * Pure window-size computation:
 * - Following users reset to `defaultWindow` (latest messages).
 * - Scrolled-up users keep at least their saved `windowSize`, and grow the
 *   window if needed so the anchor message is included (even when new messages
 *   arrived while away).
 * - If the anchor message is no longer in `messages`, keeps the saved window
 *   size safely without throwing.
 */
export function computeWindowSizeForAnchor(
  messages: readonly { id: string }[],
  saved: ChatScrollSnapshot | null | undefined,
  defaultWindow = INITIAL_TRANSCRIPT_WINDOW,
): number {
  if (!saved || saved.follow) return defaultWindow;
  let size = Math.max(defaultWindow, Math.floor(saved.windowSize || defaultWindow));
  if (saved.anchor?.messageId) {
    const idx = messages.findIndex((m) => m.id === saved.anchor!.messageId);
    if (idx >= 0) {
      const needed = messages.length - idx;
      if (needed > size) size = needed;
    }
  }
  return size;
}

/** Normalizes and validates a scroll snapshot crossing the dock/undock IPC boundary. */
export function cleanScrollSnapshot(raw: unknown): ChatScrollSnapshot | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.follow !== "boolean") return null;
  const rawWindow = typeof obj.windowSize === "number" && Number.isFinite(obj.windowSize)
    ? Math.floor(obj.windowSize)
    : INITIAL_TRANSCRIPT_WINDOW;
  const windowSize = Math.max(1, Math.min(100_000, rawWindow));

  let anchor: ScrollAnchor | null = null;
  if (!obj.follow && obj.anchor && typeof obj.anchor === "object") {
    const a = obj.anchor as Record<string, unknown>;
    if (
      typeof a.messageId === "string" &&
      a.messageId.trim().length > 0 &&
      typeof a.offsetPx === "number" &&
      Number.isFinite(a.offsetPx)
    ) {
      anchor = {
        messageId: a.messageId,
        offsetPx: Math.round(a.offsetPx),
      };
    }
  }
  return { follow: obj.follow, windowSize, anchor };
}

// ── Session-only in-memory LRU cache (capped at 50 conversations) ─────────
const scrollStates = new Map<string, ChatScrollSnapshot>();

export function loadScrollState(key: string): ChatScrollSnapshot | null {
  return scrollStates.get(key) ?? null;
}

export function saveScrollState(
  key: string,
  snapshot: ChatScrollSnapshot,
  cap = MAX_CHAT_SCROLL_ENTRIES,
): void {
  const cleaned = cleanScrollSnapshot(snapshot);
  if (!cleaned) return;
  if (scrollStates.has(key)) scrollStates.delete(key);
  scrollStates.set(key, cleaned);
  while (scrollStates.size > cap) {
    const oldest = scrollStates.keys().next().value;
    if (oldest === undefined) break;
    scrollStates.delete(oldest);
  }
}

export function clearScrollState(key: string): void {
  scrollStates.delete(key);
}

export function scrollStateCount(): number {
  return scrollStates.size;
}

export function resetScrollStatesForTests(): void {
  scrollStates.clear();
}

// ── DOM helpers (thin wrappers around the pure functions above) ───────────

export function captureDomScrollAnchor(scrollEl: HTMLElement | null): ScrollAnchor | null {
  if (!scrollEl) return null;
  const containerTop = scrollEl.getBoundingClientRect().top;
  const nodes = scrollEl.querySelectorAll<HTMLElement>("[data-message-id]");
  const boxes: VisibleMessageBox[] = [];
  for (const node of nodes) {
    const id = node.getAttribute("data-message-id");
    if (!id) continue;
    const rect = node.getBoundingClientRect();
    if (rect.height === 0 && rect.width === 0) continue;
    boxes.push({ id, top: rect.top, bottom: rect.bottom });
  }
  return captureScrollAnchor(containerTop, boxes);
}

export function restoreDomScrollAnchor(scrollEl: HTMLElement | null, anchor: ScrollAnchor): boolean {
  if (!scrollEl || !anchor.messageId) return false;
  const selector = `[data-message-id="${typeof CSS !== "undefined" && typeof CSS.escape === "function" ? CSS.escape(anchor.messageId) : anchor.messageId.replace(/"/g, '\\"')}"]`;
  const target = scrollEl.querySelector<HTMLElement>(selector);
  if (!target) return false;
  const containerTop = scrollEl.getBoundingClientRect().top;
  const rect = target.getBoundingClientRect();
  scrollEl.scrollTop = computeAnchorScrollTop(scrollEl.scrollTop, containerTop, rect.top, anchor.offsetPx, rect.height);
  return true;
}

// ── Follow mode from scroll movement (Mac QA CS-B) ─────────────────────────

/** Distance from the bottom, in px, within which scrolling down rejoins follow mode. */
export const FOLLOW_REJOIN_PX = 48;

export type ScrollMovementIntent = "leave-follow" | "rejoin-follow" | "none";

/**
 * Decides follow mode from how the scroll position moved, so every way of scrolling
 * (wheel, touch, keyboard, scrollbar drag) counts, in Buddy chats and rooms alike.
 * - Moving up while not pinned to the bottom leaves follow mode. Content shrinking
 *   clamps scrollTop down but leaves it at the bottom, so it never counts.
 * - Moving down (or holding still) near the bottom rejoins follow mode.
 */
export function classifyScrollMovement(input: {
  follow: boolean;
  prevTop: number | null;
  nextTop: number;
  distanceFromBottom: number;
}): ScrollMovementIntent {
  const { follow, prevTop, nextTop, distanceFromBottom } = input;
  const delta = prevTop === null ? 0 : nextTop - prevTop;
  if (delta < -1 && distanceFromBottom > 1) return follow ? "leave-follow" : "none";
  if (!follow && delta >= 0 && distanceFromBottom < FOLLOW_REJOIN_PX) return "rejoin-follow";
  return "none";
}

// ── Loading history that contains a handed-over anchor (Mac QA CS-C) ──────

/** Upper bound on earlier pages fetched automatically to reach a restored anchor. */
export const MAX_ANCHOR_SEEK_PAGES = 20;

/**
 * True when a scrolled-up snapshot points at a message that isn't loaded yet and the
 * server has earlier pages, so the view should fetch another page before restoring
 * (for example, the floating window starts with only the latest 60 messages).
 */
export function needsEarlierPageForAnchor(input: {
  messages: readonly { id: string }[];
  saved: ChatScrollSnapshot | null | undefined;
  hasMoreFromServer: boolean;
  pagesFetched: number;
  maxPages?: number;
}): boolean {
  const { messages, saved, hasMoreFromServer, pagesFetched, maxPages = MAX_ANCHOR_SEEK_PAGES } = input;
  const anchorId = saved && !saved.follow ? saved.anchor?.messageId : undefined;
  if (!anchorId || !hasMoreFromServer || pagesFetched >= maxPages) return false;
  return !messages.some((m) => m.id === anchorId);
}

// ── Restore controller (framework-free; Mac QA CS-A, CS-B, CS-C) ──────────

export interface ChatScrollControllerDeps {
  /** Places the anchor back at its offset. Returns false when its element isn't rendered. */
  restoreAnchor(anchor: ScrollAnchor): boolean;
  captureAnchor(): ScrollAnchor | null;
  /** Current scrollTop, read after a restore to recognise the restore's own scroll events. */
  getScrollTop(): number;
  scrollToBottom(): void;
  save(snapshot: ChatScrollSnapshot): void;
  getFollow(): boolean;
  setFollow(next: boolean): void;
  getWindowSize(): number;
}

export interface LayoutStatus {
  /** The anchor message is in the loaded messages (it may not be rendered yet). */
  anchorLoaded: boolean;
  /** Earlier pages are still being fetched to reach the anchor. */
  seeking: boolean;
}

/**
 * Restores a saved anchor and holds it while the layout settles.
 *
 * After a remount, panels dock and the transcript narrows after the first commit, so
 * messages above the anchor grow taller. While holding, every layout change re-applies
 * the anchor and nothing is saved. User input (wheel, touch, pointer, scroll keys), a
 * scroll the restore didn't make, or follow mode turning on ends the hold, so the
 * restore's own scrolls never get saved.
 */
export function createChatScrollController(deps: ChatScrollControllerDeps) {
  let hold: ScrollAnchor | null = null;
  let lastTop: number | null = null;
  /** Where the last restore put the view; scroll events there are the restore's own. */
  let restoredTop: number | null = null;
  /** Last user-scrolled anchor (used to hold position across column-width reflows). */
  let lastAnchor: ScrollAnchor | null = null;
  /** A scroll since start() got past the restore hold, so the position is the user's. */
  let userScrolled = false;

  const snapshot = (follow: boolean): ChatScrollSnapshot => ({
    follow,
    windowSize: deps.getWindowSize(),
    anchor: follow ? null : deps.captureAnchor(),
  });

  return {
    /** Mount or conversation switch. */
    start(saved: ChatScrollSnapshot | null | undefined, status: LayoutStatus) {
      lastTop = null;
      restoredTop = null;
      userScrolled = false;
      const follow = saved ? saved.follow : true;
      deps.setFollow(follow);
      if (!follow && saved?.anchor) {
        hold = saved.anchor;
        lastAnchor = saved.anchor;
        this.layoutChanged(status);
      } else {
        hold = null;
        lastAnchor = null;
        deps.scrollToBottom();
      }
    },
    /** Messages rendered, transcript resized or column width changed. */
    layoutChanged(status: LayoutStatus) {
      if (!hold) return;
      if (deps.restoreAnchor(hold)) {
        restoredTop = deps.getScrollTop();
        return;
      }
      // Keep waiting while the anchor is loaded but not rendered, or still being fetched.
      if (status.anchorLoaded || status.seeking) return;
      // The anchor is gone (deleted, older than the seek cap, or the fetch failed).
      // Nothing was restored, so the view is wherever the mount left it, usually the
      // top of the loaded window. Land on the latest messages instead.
      hold = null;
      restoredTop = null;
      lastAnchor = null;
      deps.setFollow(true);
      deps.scrollToBottom();
    },
    /** Column width changed (e.g. Goals/Tasks/Preview docked or resized) while scrolled up.
     *  Promote `lastAnchor` into `hold` so follow-up layout passes (e.g. `data-chat-layout`
     *  flipping standard ↔ narrow on the next commit) keep re-anchoring until user input. */
    columnResized(status: LayoutStatus) {
      if (!hold && !deps.getFollow() && lastAnchor) {
        hold = lastAnchor;
      }
      this.layoutChanged(status);
    },
    /** A real user scroll gesture started. */
    userInput() {
      hold = null;
    },
    /**
     * Follow mode was turned on elsewhere (jump to latest). Only counts when follow is
     * really on now: on a conversation switch in a reused view, the persist effect still
     * sees the previous chat's `follow` for one commit, after start() has turned it off.
     */
    followEnabled() {
      if (deps.getFollow()) {
        hold = null;
        lastAnchor = null;
      }
    },
    scrolled(top: number, distanceFromBottom: number) {
      const prevTop = lastTop;
      lastTop = top;
      if (hold) {
        // The restore's own scroll, or the browser clamping it up to the new bottom when
        // content shrinks: not the user. Moving anywhere else, including down to the
        // bottom, is someone else's scroll.
        const ownScroll = restoredTop === null || Math.abs(top - restoredTop) <= 1;
        const clampedUp = restoredTop !== null && top < restoredTop && distanceFromBottom <= 1;
        if (ownScroll || clampedUp) return;
        // Something else moved the view (a jump to a message, find in page): stop holding.
        hold = null;
      }
      let follow = deps.getFollow();
      const intent = classifyScrollMovement({ follow, prevTop, nextTop: top, distanceFromBottom });
      if (intent === "leave-follow") follow = false;
      if (intent === "rejoin-follow") follow = true;
      if (intent !== "none") deps.setFollow(follow);
      userScrolled = true;
      const snap = snapshot(follow);
      lastAnchor = snap.anchor;
      deps.save(snap);
      return intent;
    },
    /**
     * The conversation is about to change or the view is unmounting (CS-D). The browser
     * reports a scroll on the frame after it happens, so a switch in the middle of a
     * glide would otherwise lose the last step. Returns the final snapshot from the live
     * position, or null when there is nothing new the user scrolled to: a restore is
     * still holding, nothing has been scrolled since start(), or the view hasn't moved
     * since the last saved scroll. Has no side effects; the caller saves it under the
     * outgoing conversation.
     */
    leave(top: number, distanceFromBottom: number): ChatScrollSnapshot | null {
      if (hold || !userScrolled) return null;
      if (lastTop !== null && Math.abs(top - lastTop) < 1) return null;
      let follow = deps.getFollow();
      const intent = classifyScrollMovement({ follow, prevTop: lastTop, nextTop: top, distanceFromBottom });
      if (intent === "leave-follow") follow = false;
      if (intent === "rejoin-follow") follow = true;
      return snapshot(follow);
    },
    /** Follow or window size changed; saves unless a restore is holding. */
    persist() {
      if (hold) return;
      const snap = snapshot(deps.getFollow());
      lastAnchor = snap.anchor;
      deps.save(snap);
    },
    isHolding() {
      return hold !== null;
    },
  };
}

export type ChatScrollController = ReturnType<typeof createChatScrollController>;

const SCROLL_KEYS = new Set(["PageUp", "PageDown", "ArrowUp", "ArrowDown", "Home", "End", " "]);

/** Whether a keydown is a keyboard scroll of the transcript (not typing in a field). */
export function isTranscriptScrollKey(key: string, targetIsEditable: boolean): boolean {
  return SCROLL_KEYS.has(key) && !targetIsEditable;
}

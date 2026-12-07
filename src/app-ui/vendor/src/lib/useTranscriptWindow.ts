import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { api, useStore, type Message } from "@/state/store";
import {
  computeWindowSizeForAnchor,
  INITIAL_TRANSCRIPT_WINDOW,
  MAX_ANCHOR_SEEK_PAGES,
  needsEarlierPageForAnchor,
  type ChatScrollSnapshot,
} from "./chatScrollState";

const INITIAL_WINDOW = INITIAL_TRANSCRIPT_WINDOW;
const MAX_LOCAL_DAY_EXPAND = 250;

export function calendarDayKey(ts: number): string {
  const date = new Date(ts);
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
}

export function formatChatDayLabel(ts: number, now = Date.now()): string {
  const target = new Date(ts);
  const current = new Date(now);
  const targetMid = new Date(target.getFullYear(), target.getMonth(), target.getDate()).getTime();
  const currentMid = new Date(current.getFullYear(), current.getMonth(), current.getDate()).getTime();
  const diffDays = Math.round((currentMid - targetMid) / 86_400_000);
  if (diffDays === 0) return "Today";
  if (diffDays === 1) return "Yesterday";
  const sameYear = target.getFullYear() === current.getFullYear();
  return target.toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    ...(sameYear ? {} : { year: "numeric" }),
  });
}

export function computeDayAlignedWindowStart(
  messages: readonly Pick<Message, "at">[],
  targetCount = INITIAL_WINDOW,
): number {
  if (messages.length <= targetCount) return 0;
  let start = messages.length - targetCount;
  const day = calendarDayKey(messages[start].at);
  let expanded = 0;
  while (start > 0 && expanded < MAX_LOCAL_DAY_EXPAND && calendarDayKey(messages[start - 1].at) === day) {
    start -= 1;
    expanded += 1;
  }
  return start;
}

export function computeNextEarlierWindowStart(
  messages: readonly Pick<Message, "at">[],
  currentStart: number,
): number {
  if (currentStart <= 0) return 0;
  const targetDay = calendarDayKey(messages[currentStart - 1].at);
  let start = currentStart - 1;
  while (
    start > 0 &&
    currentStart - start < MAX_LOCAL_DAY_EXPAND &&
    calendarDayKey(messages[start - 1].at) === targetDay
  ) {
    start -= 1;
  }
  return start;
}

export function useTranscriptWindow({
  conversationId,
  threadId,
  messages,
  hasMoreFromServer,
  nextEarlierAtFromServer,
  scrollRef,
  setFollow,
  savedScroll,
}: {
  conversationId: string;
  threadId: string;
  messages: Message[];
  hasMoreFromServer: boolean;
  nextEarlierAtFromServer?: number | null;
  scrollRef: RefObject<HTMLDivElement | null>;
  setFollow: (next: boolean) => void;
  savedScroll?: ChatScrollSnapshot | null;
}) {
  const { dispatch } = useStore();
  const [windowSize, setWindowSize] = useState(() =>
    computeWindowSizeForAnchor(messages, savedScroll, INITIAL_WINDOW),
  );
  const [loadingEarlier, setLoadingEarlier] = useState(false);
  const anchorRef = useRef<{ scrollHeight: number; scrollTop: number } | null>(null);
  const [anchorPagesFetched, setAnchorPagesFetched] = useState(0);
  const prevConversationRef = useRef(conversationId);
  const conversationRef = useRef(conversationId);
  conversationRef.current = conversationId;

  // Sync windowSize on conversation switch before paint so the saved anchor
  // is already in `windowedMessages` when the layout effect restores scroll.
  useLayoutEffect(() => {
    if (prevConversationRef.current === conversationId) return;
    prevConversationRef.current = conversationId;
    setWindowSize(computeWindowSizeForAnchor(messages, savedScroll, INITIAL_WINDOW));
    setLoadingEarlier(false);
    setAnchorPagesFetched(0);
    anchorRef.current = null;
  }, [conversationId, messages, savedScroll]);

  // If new messages arrive while scrolled up, keep the window large enough to include the saved anchor.
  useEffect(() => {
    if (!savedScroll || savedScroll.follow) return;
    const needed = computeWindowSizeForAnchor(messages, savedScroll, INITIAL_WINDOW);
    setWindowSize((prev) => (needed > prev ? needed : prev));
  }, [messages, savedScroll]);

  const windowStart = computeDayAlignedWindowStart(messages, windowSize);
  const windowedMessages = windowStart > 0 ? messages.slice(windowStart) : messages;
  const hasEarlierLocal = windowStart > 0;
  const hasEarlier = hasEarlierLocal || hasMoreFromServer;
  const nextEarlierAt = hasEarlierLocal
    ? (messages[windowStart - 1]?.at ?? null)
    : (nextEarlierAtFromServer ?? null);
  const nextEarlierDayLabel = hasEarlier && nextEarlierAt !== null ? formatChatDayLabel(nextEarlierAt) : null;

  useLayoutEffect(() => {
    const anchor = anchorRef.current;
    const scroll = scrollRef.current;
    if (!anchor || !scroll) return;
    anchorRef.current = null;
    scroll.scrollTop = anchor.scrollTop + (scroll.scrollHeight - anchor.scrollHeight);
  }, [windowedMessages.length, messages.length, scrollRef]);

  /** Fetches the previous server page and grows the window to include it. Resolves false on failure. */
  const fetchEarlierPage = useCallback(async (): Promise<boolean> => {
    const oldestId = messages[0]?.id;
    // The main-window ChatView is reused across Buddies: a page that lands after a
    // switch belongs to the previous chat and must not touch this one's window state.
    const startedFor = conversationId;
    const stillCurrent = () => conversationRef.current === startedFor;
    setLoadingEarlier(true);
    try {
      const params = new URLSearchParams({
        groupBy: "day",
        tzOffset: String(new Date().getTimezoneOffset()),
      });
      if (oldestId) params.set("before", oldestId);
      const page = await api(`/api/threads/${encodeURIComponent(threadId)}/messages?${params}`);
      const fetched = Array.isArray(page.messages) ? (page.messages as Message[]) : [];
      if (fetched.length > 0 && stillCurrent()) {
        setWindowSize((n) => Math.max(n, messages.length) + fetched.length);
      } else if (stillCurrent()) {
        // Nothing prepended: drop the scroll compensation so a later append can't use it.
        anchorRef.current = null;
      }
      dispatch({
        type: "prependMessages",
        threadId,
        messages: fetched,
        hasMoreMessages: Boolean(page.hasMoreMessages),
        totalMessages: typeof page.totalMessages === "number" ? page.totalMessages : messages.length + fetched.length,
        nextEarlierAt: typeof page.nextEarlierAt === "number" ? page.nextEarlierAt : null,
      });
      return true;
    } catch {
      if (stillCurrent()) anchorRef.current = null;
      return false;
    } finally {
      if (stillCurrent()) setLoadingEarlier(false);
    }
  }, [conversationId, dispatch, messages, threadId]);

  const loadEarlier = useCallback(async () => {
    const scroll = scrollRef.current;
    if (scroll) {
      anchorRef.current = { scrollHeight: scroll.scrollHeight, scrollTop: scroll.scrollTop };
    }
    setFollow(false);
    if (hasEarlierLocal) {
      const nextStart = computeNextEarlierWindowStart(messages, windowStart);
      setWindowSize(messages.length - nextStart);
      return;
    }
    if (!hasMoreFromServer || loadingEarlier) return;
    await fetchEarlierPage();
  }, [fetchEarlierPage, hasEarlierLocal, hasMoreFromServer, loadingEarlier, messages, scrollRef, setFollow, windowStart]);

  // A handed-over or saved anchor may be older than what is loaded (the floating window
  // starts with the latest 60 messages). Fetch earlier pages until it is loaded, so the
  // restore can place it exactly instead of dropping it (Mac QA CS-C).
  const seekingAnchor = needsEarlierPageForAnchor({
    messages,
    saved: savedScroll,
    hasMoreFromServer,
    pagesFetched: anchorPagesFetched,
  });
  useEffect(() => {
    if (!seekingAnchor || loadingEarlier) return;
    const startedFor = conversationId;
    setAnchorPagesFetched((n) => n + 1);
    // Keep what is on screen still while the page is prepended above it ([overflow-anchor:none]
    // means the browser won't). Without this each page pushes the view down, which the user
    // sees if they scrolled while the anchor was still being fetched.
    const scroll = scrollRef.current;
    if (scroll) anchorRef.current = { scrollHeight: scroll.scrollHeight, scrollTop: scroll.scrollTop };
    void fetchEarlierPage().then((ok) => {
      if (!ok && conversationRef.current === startedFor) setAnchorPagesFetched(MAX_ANCHOR_SEEK_PAGES);
    });
  }, [conversationId, fetchEarlierPage, loadingEarlier, scrollRef, seekingAnchor]);

  return { windowedMessages, windowSize, hasEarlier, loadingEarlier, loadEarlier, nextEarlierDayLabel, seekingAnchor };
}

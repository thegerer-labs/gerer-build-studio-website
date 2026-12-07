// When Buddy animation may run. Every Buddy runs several infinite CSS
// animations (hover, shake, body turn, glance, blink) on SVG groups, which
// Chromium repaints on the main thread every frame. A dozen resting Buddies
// in the sidebar and chat header kept the renderer and GPU process busy
// while Studio sat idle. Resting Buddies therefore hold still once the user
// looks away (window blurred) or stops interacting for a while. A Buddy that
// is working keeps moving while the window is visible, and a hidden window
// pauses every Buddy.
import type { BuddyMood } from "@/components/BuddyAvatar";

/** No input for this long and resting Buddies hold still. */
export const BUDDY_IDLE_MS = 45_000;

/** Moods that show live work; they keep animating while the window is visible. */
const ACTIVE_MOODS: ReadonlySet<BuddyMood> = new Set<BuddyMood>([
  "working",
  "testing",
  "preview",
  "writing",
  "searching",
  "thinking",
  "listening",
  "connecting",
  "queued",
]);

export function isActiveMood(mood: BuddyMood): boolean {
  return ACTIVE_MOODS.has(mood);
}

/** Root attributes the stylesheet reads. */
export const HIDDEN_ATTR = "data-buddies-hidden";
export const RESTING_ATTR = "data-buddies-resting";

const INPUT_EVENTS = ["pointerdown", "pointermove", "keydown", "wheel", "touchstart"] as const;

type Listener = () => void;
export type MotionEnv = {
  root: { toggleAttribute(name: string, force: boolean): boolean };
  doc: {
    readonly hidden: boolean;
    hasFocus(): boolean;
    addEventListener(type: string, listener: Listener): void;
    removeEventListener(type: string, listener: Listener): void;
  };
  win: {
    addEventListener(type: string, listener: Listener, options?: AddEventListenerOptions): void;
    removeEventListener(type: string, listener: Listener, options?: EventListenerOptions): void;
  };
  setTimeout(fn: () => void, ms: number): unknown;
  clearTimeout(id: unknown): void;
  idleMs?: number;
  /**
   * The main process's window-visibility signal (windowVisibility.ts). On Windows a
   * minimized window keeps `document.hidden` false, so the page alone can't tell.
   */
  windowVisible?: { get(): boolean; subscribe(cb: () => void): () => void };
};

/**
 * Keeps the two root attributes in sync with visibility, focus and input.
 * Input only re-arms a timer; it never touches the DOM unless the resting
 * attribute actually changes, so pointer moves stay cheap.
 */
export function wireBuddyMotion(env: MotionEnv): () => void {
  const idleMs = env.idleMs ?? BUDDY_IDLE_MS;
  let idle = false;
  let resting: boolean | null = null;
  let timer: unknown;

  const setResting = (next: boolean) => {
    if (next === resting) return;
    resting = next;
    env.root.toggleAttribute(RESTING_ATTR, next);
  };
  const evaluate = () => setResting(idle || !env.doc.hasFocus());
  const arm = () => {
    env.clearTimeout(timer);
    timer = env.setTimeout(() => {
      idle = true;
      evaluate();
    }, idleMs);
  };
  const onInput = () => {
    if (idle) {
      idle = false;
      evaluate();
    }
    arm();
  };
  const onVisibility = () => {
    const hidden = env.doc.hidden || (env.windowVisible ? !env.windowVisible.get() : false);
    env.root.toggleAttribute(HIDDEN_ATTR, hidden);
    evaluate();
  };

  env.doc.addEventListener("visibilitychange", onVisibility);
  const offWindowVisible = env.windowVisible?.subscribe(onVisibility);
  env.win.addEventListener("focus", evaluate);
  env.win.addEventListener("blur", evaluate);
  for (const type of INPUT_EVENTS) env.win.addEventListener(type, onInput, { capture: true, passive: true });
  onVisibility();
  arm();

  return () => {
    env.clearTimeout(timer);
    offWindowVisible?.();
    env.doc.removeEventListener("visibilitychange", onVisibility);
    env.win.removeEventListener("focus", evaluate);
    env.win.removeEventListener("blur", evaluate);
    for (const type of INPUT_EVENTS) env.win.removeEventListener(type, onInput, { capture: true });
  };
}

// ── Off-screen Buddies (QA FR3) ────────────────────────────────────────────
// Avatars scrolled out of the sidebar list, or in a column that isn't shown, keep
// their CSS animations running even though nobody can see them. One shared
// IntersectionObserver marks them `data-offscreen`, and the stylesheet pauses them.
// Avatars under an inert column (the Quick Preview takeover) are paused by CSS alone.

export const OFFSCREEN_ATTR = "data-offscreen";

type OffscreenTarget = { toggleAttribute(name: string, force: boolean): boolean };
type ObserverEntry<T> = { target: T; isIntersecting: boolean };
export type ObserverFactory<T> = (callback: (entries: ObserverEntry<T>[]) => void) => {
  observe(target: T): void;
  unobserve(target: T): void;
};

export function createOffscreenTracker<T extends OffscreenTarget>(makeObserver: ObserverFactory<T> | null) {
  let observer: ReturnType<ObserverFactory<T>> | null = null;
  const ensure = () => {
    if (!observer && makeObserver) {
      observer = makeObserver((entries) => {
        for (const entry of entries) entry.target.toggleAttribute(OFFSCREEN_ATTR, !entry.isIntersecting);
      });
    }
    return observer;
  };
  return {
    /** Starts watching an avatar; returns a function that stops watching it. */
    watch(target: T): () => void {
      const obs = ensure();
      if (!obs) return () => {};
      obs.observe(target);
      return () => {
        obs.unobserve(target);
        target.toggleAttribute(OFFSCREEN_ATTR, false);
      };
    },
  };
}

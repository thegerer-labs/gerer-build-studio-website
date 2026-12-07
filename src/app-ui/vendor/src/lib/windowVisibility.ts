import { useSyncExternalStore } from "react";

/**
 * Whether this app window is on screen, for pausing decorative animation (QA J5).
 *
 * Combines the Page Visibility API with the main process's minimize/hide signal
 * (electron/window-visibility.mjs). On Windows, minimizing leaves document.hidden
 * false, so the page alone can't tell.
 */
type Bridge = {
  get?: () => Promise<boolean>;
  onChange?: (cb: (visible: boolean) => void) => () => void;
};

export interface WindowVisibilitySource {
  documentHidden: () => boolean;
  addDocumentListener: (cb: () => void) => () => void;
  bridge?: Bridge | null;
}

export function createWindowVisibilityStore(source: WindowVisibilitySource) {
  let windowShown = true;
  const listeners = new Set<() => void>();
  let detach: (() => void) | null = null;
  const emit = () => listeners.forEach((cb) => cb());

  const start = () => {
    const offDoc = source.addDocumentListener(emit);
    const offBridge = source.bridge?.onChange?.((visible) => {
      if (visible === windowShown) return;
      windowShown = visible;
      emit();
    });
    void source.bridge?.get?.().then(
      (visible) => {
        if (typeof visible !== "boolean" || visible === windowShown) return;
        windowShown = visible;
        emit();
      },
      () => {},
    );
    detach = () => {
      offDoc();
      offBridge?.();
    };
  };

  return {
    getSnapshot: () => windowShown && !source.documentHidden(),
    subscribe(cb: () => void) {
      listeners.add(cb);
      if (listeners.size === 1) start();
      return () => {
        listeners.delete(cb);
        if (listeners.size === 0) {
          detach?.();
          detach = null;
        }
      };
    },
  };
}

let shared: ReturnType<typeof createWindowVisibilityStore> | null = null;

function sharedStore() {
  if (!shared) {
    shared = createWindowVisibilityStore({
      documentHidden: () => typeof document !== "undefined" && Boolean(document.hidden),
      addDocumentListener: (cb) => {
        if (typeof document === "undefined") return () => {};
        document.addEventListener("visibilitychange", cb);
        return () => document.removeEventListener("visibilitychange", cb);
      },
      bridge: typeof window !== "undefined" ? window.gbs?.windowVisibility ?? null : null,
    });
  }
  return shared;
}

/** The shared window-visibility store, for non-React callers (Buddy motion). */
export function windowVisibilitySignal(): { get(): boolean; subscribe(cb: () => void): () => void } {
  const store = sharedStore();
  return { get: store.getSnapshot, subscribe: store.subscribe };
}

/** True while the window is on screen (not minimized, hidden or in a background tab). */
export function useWindowVisible(): boolean {
  const store = sharedStore();
  return useSyncExternalStore(store.subscribe, store.getSnapshot, () => true);
}

// ── Idle rest (QA J5) ──────────────────────────────────────────────────────
// Decorative loops play while the user is around and rest on a still frame after a
// stretch with no input, so an untouched start page costs what a static page costs.

/** How long decorative animation keeps playing after the last user input. */
export const DECORATIVE_REST_AFTER_MS = 20_000;

const ACTIVITY_EVENTS = ["pointermove", "pointerdown", "keydown", "wheel", "focus"] as const;

export function createActivityStore(input: {
  now: () => number;
  restAfterMs: number;
  addListeners: (onActivity: () => void) => () => void;
  setTimer: (cb: () => void, ms: number) => unknown;
  clearTimer: (handle: unknown) => void;
}) {
  let awake = true;
  let last = input.now();
  let timer: unknown = null;
  const listeners = new Set<() => void>();
  let detach: (() => void) | null = null;
  const emit = () => listeners.forEach((cb) => cb());
  const arm = () => {
    if (timer !== null) input.clearTimer(timer);
    timer = input.setTimer(() => {
      timer = null;
      if (input.now() - last >= input.restAfterMs) {
        awake = false;
        emit();
      } else {
        arm();
      }
    }, Math.max(0, input.restAfterMs - (input.now() - last)));
  };
  const onActivity = () => {
    last = input.now();
    if (!awake) {
      awake = true;
      emit();
      arm();
    } else if (timer === null) {
      arm();
    }
  };
  return {
    getSnapshot: () => awake,
    subscribe(cb: () => void) {
      listeners.add(cb);
      if (listeners.size === 1) {
        last = input.now();
        awake = true;
        detach = input.addListeners(onActivity);
        arm();
      }
      return () => {
        listeners.delete(cb);
        if (listeners.size === 0) {
          detach?.();
          detach = null;
          if (timer !== null) input.clearTimer(timer);
          timer = null;
        }
      };
    },
  };
}

let sharedActivity: ReturnType<typeof createActivityStore> | null = null;

/** False once the user has been idle for DECORATIVE_REST_AFTER_MS; true again on any input. */
export function useUserRecentlyActive(): boolean {
  if (!sharedActivity) {
    sharedActivity = createActivityStore({
      now: () => Date.now(),
      restAfterMs: DECORATIVE_REST_AFTER_MS,
      addListeners: (onActivity) => {
        if (typeof window === "undefined") return () => {};
        // Pointer moves fire constantly; only the first one per second matters.
        let lastMove = 0;
        const handler = (event: Event) => {
          if (event.type === "pointermove") {
            const t = Date.now();
            if (t - lastMove < 1000) return;
            lastMove = t;
          }
          onActivity();
        };
        for (const name of ACTIVITY_EVENTS) window.addEventListener(name, handler, { capture: true, passive: true });
        return () => {
          for (const name of ACTIVITY_EVENTS) window.removeEventListener(name, handler, { capture: true });
        };
      },
      setTimer: (cb, ms) => window.setTimeout(cb, ms),
      clearTimer: (handle) => window.clearTimeout(handle as number),
    });
  }
  const store = sharedActivity;
  return useSyncExternalStore(store.subscribe, store.getSnapshot, () => true);
}

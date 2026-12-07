import { useCallback, useSyncExternalStore } from "react";

export type ActivityDisplayMode = "plain" | "detailed";

export const ACTIVITY_DISPLAY_STORAGE_KEY = "gbs:activity-display";
const ACTIVITY_DISPLAY_EVENT = "gbs:activity-display-change";

export function readActivityDisplay(storage?: Pick<Storage, "getItem"> | null): ActivityDisplayMode {
  try {
    const store = storage === undefined ? (typeof localStorage !== "undefined" ? localStorage : null) : storage;
    return store?.getItem(ACTIVITY_DISPLAY_STORAGE_KEY) === "detailed" ? "detailed" : "plain";
  } catch {
    return "plain";
  }
}

export function writeActivityDisplay(
  mode: ActivityDisplayMode,
  storage?: Pick<Storage, "setItem"> | null,
): ActivityDisplayMode {
  const normalized: ActivityDisplayMode = mode === "detailed" ? "detailed" : "plain";
  try {
    const store = storage === undefined ? (typeof localStorage !== "undefined" ? localStorage : null) : storage;
    store?.setItem(ACTIVITY_DISPLAY_STORAGE_KEY, normalized);
  } catch {
    // ignore storage quota/privacy failures
  }
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent<ActivityDisplayMode>(ACTIVITY_DISPLAY_EVENT, { detail: normalized }));
  }
  return normalized;
}

function subscribe(onStoreChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === ACTIVITY_DISPLAY_STORAGE_KEY) onStoreChange();
  };
  const onLocal = () => onStoreChange();
  window.addEventListener("storage", onStorage);
  window.addEventListener(ACTIVITY_DISPLAY_EVENT, onLocal);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(ACTIVITY_DISPLAY_EVENT, onLocal);
  };
}

export function useActivityDisplay(): [ActivityDisplayMode, (next: ActivityDisplayMode) => void] {
  const mode = useSyncExternalStore<ActivityDisplayMode>(subscribe, () => readActivityDisplay(), () => "plain");
  const setMode = useCallback((next: ActivityDisplayMode) => {
    writeActivityDisplay(next);
  }, []);
  return [mode, setMode];
}

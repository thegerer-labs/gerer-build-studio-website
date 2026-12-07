// Stub for the app's src/lib/previewTestingStore.ts: no Buddy browser tests run in the demo.
export function useTestingState(): { sessions: Array<{ botId: string; state: "error" | "paused" | "opening" | "ready" | "closed" }> } {
  return { sessions: [] };
}

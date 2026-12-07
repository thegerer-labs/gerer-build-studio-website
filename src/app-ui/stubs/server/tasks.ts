// Demo stand-in for server/tasks.ts: only the TaskActor type (same shape as the app).
export type TaskActor =
  | { kind: "user" }
  | { kind: "bot"; botId: string; name: string }
  | { kind: "sync"; source: string };

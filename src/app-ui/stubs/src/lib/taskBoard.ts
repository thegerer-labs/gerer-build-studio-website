// Stub for the app's src/lib/taskBoard.ts (types only).
export type TaskStatus = "todo" | "doing" | "review" | "done";
export interface TaskRecord {
  id: string;
  mention: string;
  title: string;
  status: TaskStatus;
}

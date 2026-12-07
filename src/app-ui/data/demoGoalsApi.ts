// Scripted goals backend for the showcases. It runs the app's real GoalStore
// (vendor/server/goals.ts) in memory and answers the same routes, with the
// same response shapes, as the room-goals handlers in server/index.ts.
import { ApiError, registerDemoApi } from "@/state/store";
import { writeJsonAtomic } from "../stubs/server/json-file";
import {
  GoalConflictError,
  GoalNotFoundError,
  GoalPermissionError,
  GoalStore,
  GoalValidationError,
  type GoalRecord as ServerGoalRecord,
} from "../vendor/server/goals";
import type { GoalRecord } from "@/lib/goals";
import { DEMO_NOW } from "./northstar";

export interface DemoGoalsBackend {
  store: GoalStore;
  /** Starts answering api() calls; returns the unregister function. */
  register: () => () => void;
  /** Puts the seed back (used by the showcases' Reset link). */
  reset: () => void;
  list: () => GoalRecord[];
}

const USER = { actor: { kind: "user" as const } };

function fail(err: unknown): never {
  if (err instanceof GoalConflictError) throw new ApiError(err.status, { error: err.message, latest: err.latest }, err.message);
  if (err instanceof GoalValidationError || err instanceof GoalPermissionError || err instanceof GoalNotFoundError) {
    throw new ApiError(err.status, { error: err.message }, err.message);
  }
  throw err;
}

let fileSeq = 0;

export function createDemoGoals(roomId: string, seed: GoalRecord[], approval: "main" | "off" = "main"): DemoGoalsBackend {
  const file = `demo-goals-${++fileSeq}.json`;
  const startedAt = Date.now();
  const now = () => DEMO_NOW + (Date.now() - startedAt);
  let store!: GoalStore;
  const reset = () => {
    writeJsonAtomic(file, { version: 1, goals: structuredClone(seed) });
    store = new GoalStore(file, { now });
  };
  reset();
  const list = () => store.list(roomId) as unknown as GoalRecord[];
  const scopeOf = (g: ServerGoalRecord) => g.scope;

  const handler = (path: string, { method, body }: { method: string; body: unknown }) => {
    const b = (body ?? {}) as Record<string, unknown>;
    const base = `/api/rooms/${roomId}/goals`;
    try {
      if (path === base && method === "GET") return { goals: list(), summary: store.summary(roomId) };
      if (path === base && method === "POST") {
        const goal = store.create(
          roomId,
          {
            title: b.title,
            detail: b.detail,
            parentId: (b.parentId as string | null) ?? null,
            ownerBotId: (b.ownerBotId as string | null) ?? null,
            position: b.position,
          } as Parameters<GoalStore["create"]>[1],
          { ...USER, approval },
        );
        return { goal, goals: list() };
      }
      if (path === `${base}/reorder` && method === "POST") {
        if (!Array.isArray(b.ids)) throw new ApiError(400, { error: "ids must be an array of goal IDs" }, "Bad request");
        const parentId = typeof b.parentId === "string" ? b.parentId : null;
        return { goals: store.reorder(roomId, parentId, b.ids as string[], USER) };
      }
      if (path === `${base}/approve` && method === "POST") {
        const ids = Array.isArray(b.ids) ? b.ids.filter((id): id is string => typeof id === "string") : undefined;
        const approved = store.approve(roomId, { ids, all: Boolean(b.all), note: typeof b.note === "string" ? b.note : undefined }, USER);
        return { approved, goals: list() };
      }
      const m = path.match(/^\/api\/goals\/([\w-]+)(?:\/(restore|reject|answer|notes))?$/);
      if (!m) return undefined;
      const [, id, sub] = m;
      if (!sub && method === "PATCH") {
        const goal = store.update(
          id,
          {
            revision: Number(b.revision),
            ...(b.title !== undefined ? { title: b.title } : {}),
            ...(b.detail !== undefined ? { detail: b.detail } : {}),
            ...(b.ownerBotId !== undefined ? { ownerBotId: b.ownerBotId } : {}),
            ...(b.status !== undefined ? { status: b.status } : {}),
            ...(b.parentId !== undefined ? { parentId: b.parentId } : {}),
          } as Parameters<GoalStore["update"]>[1],
          USER,
        );
        return { goal, goals: store.list(scopeOf(goal)) };
      }
      if (!sub && method === "DELETE") {
        const goal = store.softDelete(id, USER);
        return { goal, goals: store.list(scopeOf(goal)) };
      }
      if (sub === "restore") {
        const goal = store.restore(id, USER);
        return { goal, goals: store.list(scopeOf(goal)) };
      }
      if (sub === "reject") {
        const goal = store.reject(id, typeof b.note === "string" ? b.note : "", USER);
        return { goal, goals: store.list(scopeOf(goal)) };
      }
      if (sub === "answer") {
        const goal = store.answer(id, { text: typeof b.text === "string" ? b.text : "", clear: Boolean(b.clear) }, USER);
        return { goal, goals: store.list(scopeOf(goal)) };
      }
      if (sub === "notes") {
        const goal = store.addNote(id, { text: typeof b.text === "string" ? b.text : "" }, USER);
        return { goal, goals: store.list(scopeOf(goal)) };
      }
      return undefined;
    } catch (err) {
      return fail(err);
    }
  };

  return {
    get store() {
      return store;
    },
    register: () => registerDemoApi(handler),
    reset,
    list,
  };
}

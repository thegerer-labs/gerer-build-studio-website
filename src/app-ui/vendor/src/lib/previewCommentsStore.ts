// Client store for Studio Preview document comments. One cached entry per
// (projectId, path), shared through useSyncExternalStore so the comment
// overlay, the side list and the "Send to Buddy" action stay in step.
// Persistence is server-side (/api/preview/comments); documents are never modified.

import { useEffect, useSyncExternalStore } from "react";
import {
  formatCommentsHandoff,
  type CommentsHandoffOptions,
  type PreviewComment,
  type PreviewCommentAnchor,
  type PreviewCommentDocument,
  type PreviewCommentStatus,
} from "../../server/preview-comments-model";

export {
  describeCommentAnchor,
  formatCommentsForBuddy,
  formatCommentsHandoff,
  formatMediaTime,
  numberComments,
  type CommentsHandoffOptions,
  type FormatCommentsOptions,
  type PreviewComment,
  type PreviewCommentAnchor,
  type PreviewCommentDocument,
  type PreviewCommentReply,
  type PreviewCommentStatus,
} from "../../server/preview-comments-model";

export interface PreviewCommentsState {
  status: "idle" | "loading" | "ready" | "error";
  comments: PreviewComment[];
  error?: string;
}

type Fetch = typeof fetch;

const EMPTY: PreviewCommentsState = { status: "idle", comments: [] };
const entries = new Map<string, PreviewCommentsState>();
const listeners = new Set<() => void>();
let fetchImpl: Fetch = (...args) => fetch(...args);

export function commentsKey(projectId: string, path: string): string {
  return `${projectId}\u0000${path.replace(/\\/g, "/")}`;
}

function set(key: string, next: PreviewCommentsState) {
  entries.set(key, next);
  for (const listener of listeners) listener();
}

function patchComments(key: string, update: (comments: PreviewComment[]) => PreviewComment[]) {
  const current = entries.get(key) ?? EMPTY;
  set(key, { ...current, status: current.status === "idle" ? "ready" : current.status, comments: update(current.comments) });
}

async function request<T>(input: string, init?: RequestInit): Promise<T> {
  const res = await fetchImpl(input, init);
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body?.error || "Couldn't update comments.");
  return body as T;
}

const query = (projectId: string, path: string, extra = "") =>
  `/api/preview/comments?projectId=${encodeURIComponent(projectId)}&path=${encodeURIComponent(path)}${extra}`;

const jsonInit = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { "content-type": "application/json" },
  body: JSON.stringify(body),
});

export function getPreviewComments(projectId: string, path: string): PreviewCommentsState {
  return entries.get(commentsKey(projectId, path)) ?? EMPTY;
}

export async function loadPreviewComments(projectId: string, path: string): Promise<PreviewComment[]> {
  const key = commentsKey(projectId, path);
  const current = entries.get(key) ?? EMPTY;
  set(key, { ...current, status: "loading", error: undefined });
  try {
    const doc = await request<PreviewCommentDocument>(query(projectId, path));
    set(key, { status: "ready", comments: doc.comments });
    return doc.comments;
  } catch (error) {
    set(key, { ...current, status: "error", error: (error as Error).message });
    throw error;
  }
}

const refreshSeq = new Map<string, number>();

/**
 * Re-reads a document's comments after someone else changed them (a Buddy's
 * comment tools; the server sends `preview.comments`). Only documents already
 * loaded in this window are fetched, and the status doesn't flip to loading,
 * so the open Preview updates in place.
 */
export async function refreshPreviewComments(projectId: string, path: string): Promise<void> {
  const key = commentsKey(projectId, path);
  if ((entries.get(key) ?? EMPTY).status === "idle") return;
  const seq = (refreshSeq.get(key) ?? 0) + 1;
  refreshSeq.set(key, seq);
  try {
    const doc = await request<PreviewCommentDocument>(query(projectId, path));
    if (refreshSeq.get(key) !== seq) return;
    set(key, { status: "ready", comments: doc.comments });
  } catch {
    // Keep what's shown; the next change or reopen loads again.
  }
}

export async function addPreviewComment(
  projectId: string,
  path: string,
  input: { anchor: PreviewCommentAnchor; body: string; author?: string },
): Promise<PreviewComment> {
  const { comment } = await request<{ comment: PreviewComment }>(
    "/api/preview/comments",
    jsonInit("POST", { projectId, path, ...input }),
  );
  patchComments(commentsKey(projectId, path), (comments) => [...comments, comment]);
  return comment;
}

export async function updatePreviewComment(
  projectId: string,
  path: string,
  id: string,
  patch: { body?: string; anchor?: PreviewCommentAnchor; status?: PreviewCommentStatus },
): Promise<PreviewComment> {
  const { comment } = await request<{ comment: PreviewComment }>(
    "/api/preview/comments",
    jsonInit("PATCH", { projectId, path, id, ...patch }),
  );
  patchComments(commentsKey(projectId, path), (comments) => comments.map((c) => (c.id === id ? comment : c)));
  return comment;
}

/** Adds the user's reply to a comment's thread. */
export async function replyPreviewComment(projectId: string, path: string, id: string, body: string): Promise<PreviewComment> {
  const { comment } = await request<{ comment: PreviewComment }>(
    "/api/preview/comments",
    jsonInit("PATCH", { projectId, path, id, reply: body }),
  );
  patchComments(commentsKey(projectId, path), (comments) => comments.map((c) => (c.id === id ? comment : c)));
  return comment;
}

export const resolvePreviewComment = (projectId: string, path: string, id: string) =>
  updatePreviewComment(projectId, path, id, { status: "resolved" });

export const reopenPreviewComment = (projectId: string, path: string, id: string) =>
  updatePreviewComment(projectId, path, id, { status: "open" });

export async function deletePreviewComment(projectId: string, path: string, id: string): Promise<void> {
  await request(query(projectId, path, `&id=${encodeURIComponent(id)}`), { method: "DELETE" });
  patchComments(commentsKey(projectId, path), (comments) => comments.filter((c) => c.id !== id));
}

/** The short Buddy message for a document's comments, built from the cached list. */
export function buildBuddyHandoff(
  projectId: string,
  path: string,
  options: CommentsHandoffOptions = {},
): string {
  const { comments } = getPreviewComments(projectId, path);
  return formatCommentsHandoff({ projectId, path, comments }, options);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Comments for one document; loads them the first time the document is shown. */
export function usePreviewComments(projectId: string | undefined, path: string | undefined): PreviewCommentsState {
  const key = projectId && path ? commentsKey(projectId, path) : "";
  const read = () => (key ? entries.get(key) ?? EMPTY : EMPTY);
  const state = useSyncExternalStore(subscribe, read, read);
  useEffect(() => {
    if (!projectId || !path) return;
    if ((entries.get(commentsKey(projectId, path)) ?? EMPTY).status === "idle") {
      void loadPreviewComments(projectId, path).catch(() => {});
    }
  }, [projectId, path]);
  return state;
}

export function setPreviewCommentsFetchForTest(impl: Fetch | null) {
  fetchImpl = impl ?? ((...args) => fetch(...args));
  entries.clear();
  refreshSeq.clear();
}

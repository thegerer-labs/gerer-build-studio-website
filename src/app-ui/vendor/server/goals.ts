import { newId } from "./contracts.ts";
import { readJsonFile, writeJsonAtomic } from "./json-file.ts";
import type { Attachment } from "./store.ts";
import type { TaskActor } from "./tasks.ts";

export const GOAL_STATUSES = [
  "proposed",
  "approved",
  "in_progress",
  "needs_input",
  "blocked",
  "in_review",
  "done",
  "dropped",
] as const;

export type GoalStatus = (typeof GOAL_STATUSES)[number];
export type GoalApprovalMode = "main" | "off";

export type GoalScopeKind = "room" | "bot";

export interface GoalScope {
  kind: GoalScopeKind;
  id: string;
}

export type GoalScopeInput = string | GoalScope;

export function normalizeGoalScope(scope: GoalScopeInput): GoalScope {
  return typeof scope === "string" ? { kind: "room", id: scope } : scope;
}

export function sameGoalScope(a: GoalScope, b: GoalScope): boolean {
  return a.kind === b.kind && a.id === b.id;
}

export function goalScopeKey(scope: GoalScope): string {
  return `${scope.kind}:${scope.id}`;
}

export interface GoalAnswer {
  text: string;
  attachments: Attachment[];
  at: number;
}

export interface GoalInputRequest {
  question: string;
  askedBy: string;
  askedAt: number;
  answer?: GoalAnswer;
  deliveredAt?: number;
}

export interface GoalNote {
  id: string;
  text: string;
  attachments: Attachment[];
  at: number;
  deliveredTo: string[];
}

export interface GoalLogEntry {
  at: number;
  actor: TaskActor;
  action: string;
  detail?: string;
}

export interface GoalRecord {
  id: string;
  scope: GoalScope;
  parentId: string | null;
  title: string;
  detail: string;
  ownerBotId: string | null;
  reviewerBotId?: string | null;
  status: GoalStatus;
  position: number;
  inputRequest?: GoalInputRequest;
  notes: GoalNote[];
  revision: number;
  createdBy: TaskActor;
  createdAt: number;
  updatedAt: number;
  approvedAt?: number;
  completedAt?: number;
  deletedAt?: number;
  log: GoalLogEntry[];
}

export interface GoalSummary {
  done: number;
  total: number;
  needsInput: number;
  proposed: number;
}

export interface GoalAccessContext {
  actor: TaskActor;
  approval?: GoalApprovalMode;
  fullManagement?: boolean;
  userRequest?: string;
  /** Set on delegated ask_bot turns: Buddy B is working under Buddy A's scope. */
  delegatedByBotId?: string;
}

export interface CreateGoalInput {
  title: string;
  detail?: string;
  parentId?: string | null;
  ownerBotId?: string | null;
  reviewerBotId?: string | null;
  position?: number;
}

export interface UpdateGoalInput {
  revision: number;
  title?: string;
  detail?: string;
  ownerBotId?: string | null;
  status?: GoalStatus;
  parentId?: string | null;
  note?: string;
}

export type ManageGoalAction =
  | "create"
  | "edit"
  | "approve"
  | "reject"
  | "reassign"
  | "reorder"
  | "drop"
  | "delete"
  | "reopen"
  | "set_status";

export interface ManageGoalChange {
  action: ManageGoalAction;
  goalId?: string;
  parentId?: string | null;
  title?: string;
  detail?: string;
  ownerBotId?: string | null;
  status?: GoalStatus;
  note?: string;
  ids?: string[];
}

export class GoalValidationError extends Error {
  readonly status = 400;
  constructor(message: string) {
    super(message);
    this.name = "GoalValidationError";
  }
}

export class GoalPermissionError extends Error {
  readonly status = 403;
  constructor(message: string) {
    super(message);
    this.name = "GoalPermissionError";
  }
}

export class GoalNotFoundError extends Error {
  readonly status = 404;
  constructor(message: string) {
    super(message);
    this.name = "GoalNotFoundError";
  }
}

export class GoalConflictError extends Error {
  readonly status = 409;
  latest: GoalRecord;
  constructor(message: string, latest: GoalRecord) {
    super(message);
    this.name = "GoalConflictError";
    this.latest = latest;
  }
}

interface GoalsFile {
  version: 1;
  goals: GoalRecord[];
}

const MAX_TITLE = 200;
const MAX_DETAIL = 4000;
const MAX_NOTE = 4000;
const MAX_LOG = 100;
const POSITION_STEP = 1024;
export const SOFT_DELETE_TTL_MS = 30_000;

const BOT_WRITABLE_STATUSES = new Set<GoalStatus>(["in_progress", "blocked", "in_review", "done"]);
const ROLLUP_READY_STATUSES = new Set<GoalStatus>(["done", "in_review", "dropped"]);

function cloneGoal(goal: GoalRecord): GoalRecord {
  return structuredClone(goal);
}

function canManageAll(ctx: GoalAccessContext): boolean {
  return ctx.actor.kind === "user" || Boolean(ctx.fullManagement);
}

function logDetail(ctx: GoalAccessContext, detail?: string): string | undefined {
  if (ctx.actor.kind === "bot" && ctx.fullManagement) {
    const prefix = ctx.userRequest?.trim()
      ? `${ctx.actor.name} · on your request: "${ctx.userRequest.trim().slice(0, 120)}"`
      : `${ctx.actor.name} · on your request`;
    return detail ? `${prefix} (${detail})` : prefix;
  }
  return detail;
}

function appendLog(goal: GoalRecord, ctx: GoalAccessContext, action: string, detail?: string, at = Date.now()) {
  const entry: GoalLogEntry = {
    at,
    actor: ctx.actor,
    action,
    ...(logDetail(ctx, detail) ? { detail: logDetail(ctx, detail) } : {}),
  };
  goal.log.push(entry);
  if (goal.log.length > MAX_LOG) goal.log = goal.log.slice(-MAX_LOG);
}

function sanitizeAttachments(attachments?: Attachment[]): Attachment[] {
  if (!Array.isArray(attachments)) return [];
  return attachments
    .filter((item): item is Attachment => Boolean(item && typeof item.name === "string"))
    .slice(0, 20)
    .map((item) => ({ ...item }));
}

function validateTitle(raw: unknown): string {
  if (typeof raw !== "string") throw new GoalValidationError("Goal title is required.");
  const trimmed = raw.trim();
  if (!trimmed) throw new GoalValidationError("Goal title is required.");
  if (trimmed.length > MAX_TITLE) throw new GoalValidationError(`Goal title must be ${MAX_TITLE} characters or fewer.`);
  return trimmed;
}

function validateDetail(raw: unknown): string {
  if (raw === undefined || raw === null) return "";
  if (typeof raw !== "string") throw new GoalValidationError("Goal detail must be text.");
  const trimmed = raw.trim();
  if (trimmed.length > MAX_DETAIL) throw new GoalValidationError(`Goal detail must be ${MAX_DETAIL} characters or fewer.`);
  return trimmed;
}

function validateStatus(raw: unknown): GoalStatus {
  if (typeof raw !== "string" || !GOAL_STATUSES.includes(raw as GoalStatus)) {
    throw new GoalValidationError(`Invalid goal status: ${String(raw)}`);
  }
  return raw as GoalStatus;
}

export class GoalStore {
  private file: string;
  private goals: GoalRecord[] = [];
  private now: () => number;

  constructor(file: string, opts?: { now?: () => number; load?: boolean }) {
    this.file = file;
    this.now = opts?.now ?? (() => Date.now());
    if (opts?.load !== false) this.load();
  }

  private load() {
    const raw = readJsonFile<Partial<GoalsFile> | null>(this.file, null);
    if (!raw || !Array.isArray(raw.goals)) {
      this.goals = [];
      return;
    }
    this.goals = raw.goals.filter((g): g is GoalRecord =>
      Boolean(g && typeof g.id === "string" && g.scope && (g.scope.kind === "room" || g.scope.kind === "bot") && typeof g.scope.id === "string"),
    );
    this.purgeDeleted();
  }

  private save() {
    const payload: GoalsFile = { version: 1, goals: this.goals };
    writeJsonAtomic(this.file, payload);
  }

  purgeDeleted(): number {
    const cutoff = this.now() - SOFT_DELETE_TTL_MS;
    const before = this.goals.length;
    this.goals = this.goals.filter((g) => !g.deletedAt || g.deletedAt > cutoff);
    const removed = before - this.goals.length;
    if (removed > 0) this.save();
    return removed;
  }

  list(scopeInput: GoalScopeInput): GoalRecord[] {
    const scope = normalizeGoalScope(scopeInput);
    this.purgeDeleted();
    return this.goals
      .filter((g) => sameGoalScope(g.scope, scope) && !g.deletedAt)
      .sort((a, b) => a.position - b.position || a.createdAt - b.createdAt)
      .map(cloneGoal);
  }

  get(id: string, opts?: { includeDeleted?: boolean }): GoalRecord | null {
    this.purgeDeleted();
    const goal = this.goals.find((g) => g.id === id && (opts?.includeDeleted || !g.deletedAt));
    return goal ? cloneGoal(goal) : null;
  }

  summary(scopeInput: GoalScopeInput): GoalSummary {
    const scope = normalizeGoalScope(scopeInput);
    this.purgeDeleted();
    let done = 0;
    let total = 0;
    let needsInput = 0;
    let proposed = 0;
    const scoped = this.goals.filter((g) => sameGoalScope(g.scope, scope));
    // sub-goals of a dropped or deleted main goal are hidden with it, so they don't count
    const inactiveParents = new Set(scoped.filter((g) => g.deletedAt || g.status === "dropped").map((g) => g.id));
    for (const g of scoped) {
      if (g.deletedAt || g.status === "dropped") continue;
      if (g.parentId && inactiveParents.has(g.parentId)) continue;
      if (g.status === "proposed") {
        if (g.parentId === null) proposed++;
        continue;
      }
      total++;
      if (g.status === "done") done++;
      if (g.status === "needs_input" && !g.inputRequest?.answer) needsInput++;
    }
    return { done, total, needsInput, proposed };
  }

  private nextPosition(scope: GoalScope, parentId: string | null): number {
    let max = 0;
    for (const g of this.goals) {
      if (sameGoalScope(g.scope, scope) && !g.deletedAt && g.parentId === parentId && g.position > max) {
        max = g.position;
      }
    }
    return max + POSITION_STEP;
  }

  private requireGoal(id: string, includeDeleted = false): GoalRecord {
    this.purgeDeleted();
    const goal = this.goals.find((g) => g.id === id && (includeDeleted || !g.deletedAt));
    if (!goal) throw new GoalNotFoundError("Goal not found.");
    return goal;
  }

  private maybeRollUpParent(parentId: string | null, ctx: GoalAccessContext, at: number) {
    if (!parentId) return;
    const parent = this.goals.find((g) => g.id === parentId && !g.deletedAt);
    if (!parent) return;
    if (parent.status !== "approved" && parent.status !== "in_progress") return;
    const children = this.goals.filter((g) => g.parentId === parent.id && !g.deletedAt);
    if (children.length === 0) return;
    if (children.every((child) => ROLLUP_READY_STATUSES.has(child.status))) {
      parent.status = "in_review";
      parent.revision += 1;
      parent.updatedAt = at;
      appendLog(parent, ctx, "auto_review", "All sub-goals finished", at);
    }
  }

  create(scopeInput: GoalScopeInput, input: CreateGoalInput, ctx: GoalAccessContext): GoalRecord {
    const scope = normalizeGoalScope(scopeInput);
    this.purgeDeleted();
    const title = validateTitle(input.title);
    const detail = validateDetail(input.detail);
    const parentId = input.parentId ?? null;
    const approval: GoalApprovalMode = ctx.approval ?? "main";
    const full = canManageAll(ctx);

    if (ctx.delegatedByBotId && parentId === null) {
      throw new GoalPermissionError("During a delegated turn you can only add sub-goals under an approved or in-progress main goal.");
    }

    let status: GoalStatus;
    if (parentId !== null) {
      const parent = this.goals.find((g) => g.id === parentId && sameGoalScope(g.scope, scope) && !g.deletedAt);
      if (!parent) throw new GoalValidationError("Parent goal not found in this chat or room.");
      if (parent.parentId !== null) throw new GoalValidationError("Sub-goals can only be nested one level deep.");
      if (!full) {
        if (parent.status !== "approved" && parent.status !== "in_progress") {
          throw new GoalValidationError("Sub-goals can only be created under an approved or in-progress main goal.");
        }
      } else if (parent.status === "proposed" || parent.status === "dropped") {
        throw new GoalValidationError("Sub-goals cannot be added under a proposed or dropped goal.");
      }
      status = "approved";
    } else if (full) {
      status = "approved";
    } else {
      status = approval === "main" ? "proposed" : "approved";
    }

    const at = this.now();
    const isDelegated = Boolean(ctx.delegatedByBotId);
    const ownerBotId = isDelegated
      ? (ctx.actor.kind === "bot" ? ctx.actor.botId : null)
      : scope.kind === "bot"
        ? (parentId !== null && input.ownerBotId && input.reviewerBotId === scope.id ? input.ownerBotId : scope.id)
        : (input.ownerBotId ?? null);
    const reviewerBotId = isDelegated
      ? ctx.delegatedByBotId!
      : input.reviewerBotId !== undefined
        ? input.reviewerBotId
        : ctx.actor.kind === "bot" && !full && ownerBotId && ownerBotId !== ctx.actor.botId
          ? ctx.actor.botId
          : null;
    const goal: GoalRecord = {
      id: newId(),
      scope: { kind: scope.kind, id: scope.id },
      parentId,
      title,
      detail,
      ownerBotId,
      ...(reviewerBotId ? { reviewerBotId } : {}),
      status,
      position: typeof input.position === "number" && Number.isFinite(input.position)
        ? input.position
        : this.nextPosition(scope, parentId),
      notes: [],
      revision: 1,
      createdBy: ctx.actor,
      createdAt: at,
      updatedAt: at,
      ...(status === "approved" ? { approvedAt: at } : {}),
      log: [],
    };
    appendLog(goal, ctx, status === "proposed" ? "proposed" : "created", undefined, at);
    this.goals.push(goal);
    this.save();
    return cloneGoal(goal);
  }

  update(id: string, input: UpdateGoalInput, ctx: GoalAccessContext): GoalRecord {
    const goal = this.requireGoal(id);
    if (!Number.isInteger(input.revision) || input.revision !== goal.revision) {
      throw new GoalConflictError("Goal was modified by someone else. Reload and try again.", cloneGoal(goal));
    }

    const full = canManageAll(ctx);
    const at = this.now();

    if (!full) {
      if (ctx.actor.kind !== "bot") throw new GoalPermissionError("Permission denied.");
      if (input.title !== undefined || input.ownerBotId !== undefined || input.parentId !== undefined) {
        throw new GoalPermissionError("Buddies can only update status or detail on goals they own.");
      }
      const nextStatus = input.status !== undefined ? validateStatus(input.status) : undefined;
      if (nextStatus !== undefined && !BOT_WRITABLE_STATUSES.has(nextStatus)) {
        throw new GoalPermissionError(`Buddies cannot set goal status to "${nextStatus}".`);
      }
      const isOwner = goal.ownerBotId === ctx.actor.botId;
      const isReviewer = Boolean(goal.reviewerBotId && goal.reviewerBotId === ctx.actor.botId);
      const canClaim = !ctx.delegatedByBotId && goal.ownerBotId === null && nextStatus === "in_progress";
      if (!isOwner && !isReviewer && !canClaim) {
        throw new GoalPermissionError("Buddies can only update goals they own (or claim an unassigned goal by starting it).");
      }
      if (isOwner && !isReviewer && goal.reviewerBotId && nextStatus === "done") {
        throw new GoalPermissionError(
          "This delegated goal must be reviewed before it can be marked done — set status to in_review instead.",
        );
      }
      if (isReviewer && !isOwner) {
        if (nextStatus !== undefined && nextStatus !== "done" && nextStatus !== "in_progress") {
          throw new GoalPermissionError("Reviewers can only approve a goal (done) or send it back (in_progress).");
        }
      }
      if (canClaim) {
        goal.ownerBotId = ctx.actor.botId;
      }
      if (input.detail !== undefined) goal.detail = validateDetail(input.detail);
      const reviewNote = typeof input.note === "string" ? input.note.trim() : "";
      if (reviewNote) {
        if (reviewNote.length > MAX_NOTE) throw new GoalValidationError(`Note must be ${MAX_NOTE} characters or fewer.`);
        goal.notes.push({ id: newId(), text: reviewNote, attachments: [], at, deliveredTo: [] });
      }
      if (nextStatus !== undefined && nextStatus !== goal.status) {
        const prev = goal.status;
        goal.status = nextStatus;
        if (nextStatus === "done") goal.completedAt = at;
        else if (prev === "done") delete goal.completedAt;
        if (prev === "needs_input") delete goal.inputRequest;
        appendLog(goal, ctx, "status_changed", reviewNote ? `${prev} → ${nextStatus} (${reviewNote.slice(0, 120)})` : `${prev} → ${nextStatus}`, at);
      } else if (reviewNote) {
        appendLog(goal, ctx, "review_note", reviewNote.slice(0, 120), at);
      } else if (input.detail !== undefined) {
        appendLog(goal, ctx, "updated", "detail", at);
      }
      goal.revision += 1;
      goal.updatedAt = at;
      this.maybeRollUpParent(goal.parentId, ctx, at);
      this.save();
      return cloneGoal(goal);
    }

    // Full management (user or user-requested Buddy)
    const changes: string[] = [];
    if (input.title !== undefined) {
      const title = validateTitle(input.title);
      if (title !== goal.title) {
        goal.title = title;
        changes.push("title");
      }
    }
    if (input.detail !== undefined) {
      const detail = validateDetail(input.detail);
      if (detail !== goal.detail) {
        goal.detail = detail;
        changes.push("detail");
      }
    }
    if (input.ownerBotId !== undefined && input.ownerBotId !== goal.ownerBotId) {
      goal.ownerBotId = input.ownerBotId;
      changes.push("owner");
    }
    if (input.parentId !== undefined && input.parentId !== goal.parentId) {
      if (input.parentId !== null) {
        if (input.parentId === goal.id) throw new GoalValidationError("A goal cannot be its own parent.");
        const hasChildren = this.goals.some((g) => g.parentId === goal.id && !g.deletedAt);
        if (hasChildren) throw new GoalValidationError("A main goal with sub-goals cannot become a sub-goal.");
        const parent = this.goals.find((g) => g.id === input.parentId && sameGoalScope(g.scope, goal.scope) && !g.deletedAt);
        if (!parent || parent.parentId !== null) throw new GoalValidationError("Invalid parent goal.");
      }
      goal.parentId = input.parentId;
      goal.position = this.nextPosition(goal.scope, goal.parentId);
      changes.push("parent");
    }
    if (input.status !== undefined) {
      const nextStatus = validateStatus(input.status);
      if (nextStatus !== goal.status) {
        const prev = goal.status;
        goal.status = nextStatus;
        if (nextStatus === "approved" && !goal.approvedAt) goal.approvedAt = at;
        if (nextStatus === "done") goal.completedAt = at;
        else if (prev === "done") delete goal.completedAt;
        if (prev === "needs_input" && nextStatus !== "needs_input") delete goal.inputRequest;
        changes.push(`${prev} → ${nextStatus}`);
      }
    }

    goal.revision += 1;
    goal.updatedAt = at;
    appendLog(goal, ctx, "updated", changes.join(", ") || undefined, at);
    this.maybeRollUpParent(goal.parentId, ctx, at);
    this.save();
    return cloneGoal(goal);
  }

  requestInput(id: string, question: string, ctx: GoalAccessContext): GoalRecord {
    const goal = this.requireGoal(id);
    const trimmed = question.trim();
    if (!trimmed) throw new GoalValidationError("Question is required.");
    if (ctx.actor.kind === "bot" && !ctx.fullManagement && goal.ownerBotId !== ctx.actor.botId) {
      throw new GoalPermissionError("Buddies can only request input on goals they own.");
    }
    const at = this.now();
    goal.status = "needs_input";
    goal.inputRequest = {
      question: trimmed,
      askedBy: ctx.actor.kind === "bot" ? ctx.actor.botId : "user",
      askedAt: at,
    };
    goal.revision += 1;
    goal.updatedAt = at;
    appendLog(goal, ctx, "requested_input", trimmed.slice(0, 120), at);
    this.save();
    return cloneGoal(goal);
  }

  approve(
    scopeInput: GoalScopeInput,
    opts: { ids?: string[]; all?: boolean; note?: string },
    ctx: GoalAccessContext,
  ): GoalRecord[] {
    if (!canManageAll(ctx)) throw new GoalPermissionError("Only the user (or a user-requested Buddy) can approve goals.");
    const scope = normalizeGoalScope(scopeInput);
    this.purgeDeleted();
    const idSet = opts.ids ? new Set(opts.ids) : null;
    const targets = this.goals.filter(
      (g) =>
        sameGoalScope(g.scope, scope) &&
        !g.deletedAt &&
        g.status === "proposed" &&
        (opts.all || (idSet ? idSet.has(g.id) : false)),
    );
    const at = this.now();
    const noteText = opts.note?.trim();
    for (const goal of targets) {
      goal.status = "approved";
      goal.approvedAt = at;
      goal.revision += 1;
      goal.updatedAt = at;
      if (noteText) {
        goal.notes.push({ id: newId(), text: noteText, attachments: [], at, deliveredTo: [] });
      }
      appendLog(goal, ctx, "approved", noteText || undefined, at);
    }
    if (targets.length > 0) this.save();
    return targets.map(cloneGoal);
  }

  reject(id: string, note: string, ctx: GoalAccessContext): GoalRecord {
    if (!canManageAll(ctx)) throw new GoalPermissionError("Only the user (or a user-requested Buddy) can reject goals.");
    const goal = this.requireGoal(id);
    const at = this.now();
    const trimmed = note.trim();
    goal.status = "dropped";
    goal.revision += 1;
    goal.updatedAt = at;
    if (trimmed) {
      goal.notes.push({ id: newId(), text: trimmed, attachments: [], at, deliveredTo: [] });
    }
    appendLog(goal, ctx, "rejected", trimmed || undefined, at);
    this.maybeRollUpParent(goal.parentId, ctx, at);
    this.save();
    return cloneGoal(goal);
  }

  answer(
    id: string,
    input: { text: string; attachments?: Attachment[]; clear?: boolean },
    ctx: GoalAccessContext,
  ): GoalRecord {
    if (ctx.actor.kind !== "user") throw new GoalPermissionError("Only the user can answer input requests.");
    const goal = this.requireGoal(id);
    if (!goal.inputRequest) throw new GoalValidationError("This goal does not have an active input request.");
    const at = this.now();
    if (input.clear) {
      delete goal.inputRequest.answer;
      delete goal.inputRequest.deliveredAt;
      goal.revision += 1;
      goal.updatedAt = at;
      appendLog(goal, ctx, "answer_removed", undefined, at);
      this.save();
      return cloneGoal(goal);
    }
    const text = (input.text ?? "").trim();
    const attachments = sanitizeAttachments(input.attachments);
    if (!text && attachments.length === 0) {
      throw new GoalValidationError("Answer text or at least one attachment is required.");
    }
    if (text.length > MAX_NOTE) throw new GoalValidationError(`Answer must be ${MAX_NOTE} characters or fewer.`);
    goal.inputRequest.answer = { text, attachments, at };
    delete goal.inputRequest.deliveredAt;
    goal.revision += 1;
    goal.updatedAt = at;
    appendLog(goal, ctx, "answered", text.slice(0, 120) || `${attachments.length} attachment(s)`, at);
    this.save();
    return cloneGoal(goal);
  }

  addNote(
    id: string,
    input: { text: string; attachments?: Attachment[] },
    ctx: GoalAccessContext,
  ): GoalRecord {
    const goal = this.requireGoal(id);
    const text = (input.text ?? "").trim();
    const attachments = sanitizeAttachments(input.attachments);
    if (!text && attachments.length === 0) {
      throw new GoalValidationError("Note text or at least one attachment is required.");
    }
    if (text.length > MAX_NOTE) throw new GoalValidationError(`Note must be ${MAX_NOTE} characters or fewer.`);
    const at = this.now();
    goal.notes.push({ id: newId(), text, attachments, at, deliveredTo: [] });
    goal.revision += 1;
    goal.updatedAt = at;
    appendLog(goal, ctx, "note_added", text.slice(0, 120) || `${attachments.length} attachment(s)`, at);
    this.save();
    return cloneGoal(goal);
  }

  reorder(scopeInput: GoalScopeInput, parentId: string | null, orderedIds: string[], ctx: GoalAccessContext): GoalRecord[] {
    if (!canManageAll(ctx)) throw new GoalPermissionError("Only the user (or a user-requested Buddy) can reorder goals.");
    const scope = normalizeGoalScope(scopeInput);
    this.purgeDeleted();
    const siblings = this.goals.filter(
      (g) => sameGoalScope(g.scope, scope) && !g.deletedAt && g.parentId === parentId,
    );
    const byId = new Map(siblings.map((g) => [g.id, g]));
    const seen = new Set<string>();
    const ordered: GoalRecord[] = [];
    for (const id of orderedIds) {
      const item = byId.get(id);
      if (item && !seen.has(id)) {
        seen.add(id);
        ordered.push(item);
      }
    }
    for (const item of siblings) {
      if (!seen.has(item.id)) ordered.push(item);
    }
    const at = this.now();
    ordered.forEach((goal, index) => {
      const nextPos = (index + 1) * POSITION_STEP;
      if (goal.position !== nextPos) {
        goal.position = nextPos;
        goal.revision += 1;
        goal.updatedAt = at;
      }
    });
    this.save();
    return this.list(scope);
  }

  softDelete(id: string, ctx: GoalAccessContext): GoalRecord {
    if (!canManageAll(ctx)) throw new GoalPermissionError("Only the user (or a user-requested Buddy) can delete goals.");
    const goal = this.requireGoal(id);
    const at = this.now();
    goal.deletedAt = at;
    goal.revision += 1;
    goal.updatedAt = at;
    appendLog(goal, ctx, "deleted", undefined, at);
    for (const child of this.goals) {
      if (child.parentId === goal.id && !child.deletedAt) {
        child.deletedAt = at;
        child.revision += 1;
        child.updatedAt = at;
        appendLog(child, ctx, "deleted", "parent deleted", at);
      }
    }
    this.maybeRollUpParent(goal.parentId, ctx, at);
    this.save();
    return cloneGoal(goal);
  }

  restore(id: string, ctx: GoalAccessContext): GoalRecord {
    if (!canManageAll(ctx)) throw new GoalPermissionError("Only the user (or a user-requested Buddy) can restore goals.");
    const goal = this.requireGoal(id, true);
    if (!goal.deletedAt) return cloneGoal(goal);
    const deletedAt = goal.deletedAt;
    const at = this.now();
    delete goal.deletedAt;
    goal.revision += 1;
    goal.updatedAt = at;
    appendLog(goal, ctx, "restored", undefined, at);
    for (const child of this.goals) {
      if (child.parentId === goal.id && child.deletedAt === deletedAt) {
        delete child.deletedAt;
        child.revision += 1;
        child.updatedAt = at;
        appendLog(child, ctx, "restored", "parent restored", at);
      }
    }
    this.save();
    return cloneGoal(goal);
  }

  markDelivered(scopeInput: GoalScopeInput, botId: string): {
    answers: Array<{ goalId: string; title: string; question: string; answer: GoalAnswer }>;
    notes: Array<{ goalId: string; title: string; note: GoalNote }>;
  } {
    const scope = normalizeGoalScope(scopeInput);
    this.purgeDeleted();
    const at = this.now();
    const answers: Array<{ goalId: string; title: string; question: string; answer: GoalAnswer }> = [];
    const notes: Array<{ goalId: string; title: string; note: GoalNote }> = [];
    let dirty = false;

    for (const goal of this.goals) {
      if (!sameGoalScope(goal.scope, scope) || goal.deletedAt || goal.status === "dropped") continue;
      if (goal.ownerBotId !== botId) continue;

      if (goal.inputRequest?.answer && !goal.inputRequest.deliveredAt) {
        goal.inputRequest.deliveredAt = at;
        if (goal.status === "needs_input") {
          goal.status = "in_progress";
          goal.revision += 1;
          goal.updatedAt = at;
          goal.log.push({
            at,
            actor: { kind: "user" },
            action: "input_delivered",
            detail: "needs_input → in_progress",
          });
        }
        answers.push({
          goalId: goal.id,
          title: goal.title,
          question: goal.inputRequest.question,
          answer: structuredClone(goal.inputRequest.answer),
        });
        dirty = true;
      }

      for (const note of goal.notes) {
        if (!note.deliveredTo.includes(botId)) {
          note.deliveredTo.push(botId);
          notes.push({ goalId: goal.id, title: goal.title, note: structuredClone(note) });
          dirty = true;
        }
      }
    }

    if (dirty) this.save();
    return { answers, notes };
  }

  rejectionsSinceLastApproval(scopeInput: GoalScopeInput): Array<{ title: string; note: string }> {
    const scope = normalizeGoalScope(scopeInput);
    this.purgeDeleted();
    const scopedGoals = this.goals.filter((g) => sameGoalScope(g.scope, scope) && !g.deletedAt);
    let lastApprovedAt = 0;
    for (const g of scopedGoals) {
      for (const entry of g.log) {
        if (entry.action === "approved" && entry.at > lastApprovedAt) lastApprovedAt = entry.at;
      }
    }
    const recent: Array<{ title: string; note: string }> = [];
    for (const g of scopedGoals) {
      if (g.status !== "dropped") continue;
      const rej = [...g.log].reverse().find((entry) => entry.action === "rejected" && entry.detail);
      if (rej && rej.at > lastApprovedAt) {
        recent.push({ title: g.title, note: rej.detail! });
      }
    }
    return recent;
  }

  deleteScope(scopeInput: GoalScopeInput): void {
    const scope = normalizeGoalScope(scopeInput);
    const before = this.goals.length;
    this.goals = this.goals.filter((g) => !sameGoalScope(g.scope, scope));
    if (this.goals.length !== before) this.save();
  }

  deleteRoom(roomId: string): void {
    this.deleteScope({ kind: "room", id: roomId });
  }

  deleteBot(botId: string): void {
    this.deleteScope({ kind: "bot", id: botId });
  }

  proposeGoals(
    scopeInput: GoalScopeInput,
    items: CreateGoalInput[],
    ctx: GoalAccessContext,
  ): { created: GoalRecord[]; proposedMainCount: number } {
    if (!Array.isArray(items) || items.length === 0) {
      throw new GoalValidationError("At least one goal is required.");
    }
    const scope = normalizeGoalScope(scopeInput);
    const snapshot = structuredClone(this.goals);
    try {
      const created: GoalRecord[] = [];
      let proposedMainCount = 0;
      for (const item of items) {
        const goal = this.create(scope, item, ctx);
        created.push(goal);
        if (goal.parentId === null && goal.status === "proposed") proposedMainCount++;
      }
      return { created, proposedMainCount };
    } catch (err) {
      this.goals = snapshot;
      this.save();
      throw err;
    }
  }

  manageGoals(
    scopeInput: GoalScopeInput,
    changes: ManageGoalChange[],
    ctx: GoalAccessContext,
  ): { applied: number; goals: GoalRecord[] } {
    if (!canManageAll(ctx)) {
      throw new GoalPermissionError("manage_goals is only allowed during a user-started request in this chat or room.");
    }
    if (ctx.actor.kind === "bot" && !ctx.userRequest?.trim()) {
      throw new GoalValidationError("user_request quoting the user's ask is required for manage_goals.");
    }
    if (!Array.isArray(changes) || changes.length === 0) {
      throw new GoalValidationError("At least one change is required.");
    }
    const scope = normalizeGoalScope(scopeInput);
    const snapshot = structuredClone(this.goals);
    try {
      let applied = 0;
      for (const change of changes) {
        const requireScopedGoal = (goalId?: string): GoalRecord => {
          if (!goalId) throw new GoalValidationError(`Action "${change.action}" requires goal_id.`);
          const g = this.get(goalId);
          if (!g || !sameGoalScope(g.scope, scope)) {
            throw new GoalNotFoundError(`Goal ${goalId} not found in this chat or room.`);
          }
          return g;
        };

        switch (change.action) {
          case "create":
            this.create(
              scope,
              {
                title: change.title ?? "",
                detail: change.detail,
                parentId: change.parentId ?? null,
                ownerBotId: scope.kind === "bot" ? scope.id : (change.ownerBotId ?? null),
              },
              ctx,
            );
            applied++;
            break;
          case "edit": {
            const target = requireScopedGoal(change.goalId);
            this.update(
              target.id,
              {
                revision: target.revision,
                ...(change.title !== undefined ? { title: change.title } : {}),
                ...(change.detail !== undefined ? { detail: change.detail } : {}),
                ...(change.ownerBotId !== undefined && scope.kind === "room" ? { ownerBotId: change.ownerBotId } : {}),
                ...(change.parentId !== undefined ? { parentId: change.parentId } : {}),
              },
              ctx,
            );
            applied++;
            break;
          }
          case "approve": {
            const ids = change.ids?.length ? change.ids : change.goalId ? [change.goalId] : undefined;
            const res = this.approve(scope, { ids, all: !ids, note: change.note }, ctx);
            applied += res.length;
            break;
          }
          case "reject": {
            const target = requireScopedGoal(change.goalId);
            this.reject(target.id, change.note ?? "", ctx);
            applied++;
            break;
          }
          case "reassign": {
            if (scope.kind === "bot") {
              throw new GoalValidationError("Goals in a 1:1 Buddy chat are always owned by that Buddy and cannot be reassigned.");
            }
            const target = requireScopedGoal(change.goalId);
            this.update(target.id, { revision: target.revision, ownerBotId: change.ownerBotId ?? null }, ctx);
            applied++;
            break;
          }
          case "reorder": {
            if (!Array.isArray(change.ids) || change.ids.length === 0) {
              throw new GoalValidationError("reorder requires ids.");
            }
            this.reorder(scope, change.parentId ?? null, change.ids, ctx);
            applied++;
            break;
          }
          case "drop": {
            const target = requireScopedGoal(change.goalId);
            this.update(target.id, { revision: target.revision, status: "dropped" }, ctx);
            applied++;
            break;
          }
          case "delete": {
            const target = requireScopedGoal(change.goalId);
            this.softDelete(target.id, ctx);
            applied++;
            break;
          }
          case "reopen": {
            const target = requireScopedGoal(change.goalId);
            this.update(target.id, { revision: target.revision, status: "approved" }, ctx);
            applied++;
            break;
          }
          case "set_status": {
            const target = requireScopedGoal(change.goalId);
            if (!change.status) throw new GoalValidationError("set_status requires status.");
            this.update(target.id, { revision: target.revision, status: change.status }, ctx);
            applied++;
            break;
          }
          default:
            throw new GoalValidationError(`Unknown manage_goals action: ${String((change as { action?: unknown }).action)}`);
        }
      }
      return { applied, goals: this.list(scope) };
    } catch (err) {
      this.goals = snapshot;
      this.save();
      throw err;
    }
  }
}

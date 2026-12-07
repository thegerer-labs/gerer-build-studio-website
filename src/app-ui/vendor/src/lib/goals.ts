import type { Attachment } from "@/state/store";

export type GoalStatus =
  | "proposed"
  | "approved"
  | "in_progress"
  | "needs_input"
  | "blocked"
  | "in_review"
  | "done"
  | "dropped";

export type GoalApprovalMode = "main" | "off";

export type GoalActor =
  | { kind: "user" }
  | { kind: "bot"; botId: string; name: string }
  | { kind: "sync"; source: string };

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
  actor: GoalActor;
  action: string;
  detail?: string;
}

export type GoalScopeKind = "room" | "bot";

export interface GoalScope {
  kind: GoalScopeKind;
  id: string;
}

export function goalScopeKey(scope: GoalScope): string {
  return `${scope.kind}:${scope.id}`;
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
  createdBy: GoalActor;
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

export function summarizeGoals(goals: readonly GoalRecord[]): GoalSummary {
  let done = 0;
  let total = 0;
  let needsInput = 0;
  let proposed = 0;
  // sub-goals of a dropped or deleted main goal are hidden with it, so they don't count
  const inactiveParents = new Set(goals.filter((g) => g.deletedAt || g.status === "dropped").map((g) => g.id));
  for (const g of goals) {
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

export const GOAL_STATUS_META: Record<
  GoalStatus,
  { label: string; pillClass: string; iconClass: string }
> = {
  proposed: {
    label: "Proposed",
    pillClass: "text-accent border-accent/35 bg-accent/10",
    iconClass: "text-accent",
  },
  approved: {
    label: "Approved",
    pillClass: "text-ink-secondary border-hairline/60 bg-raised/70",
    iconClass: "text-ink-secondary",
  },
  in_progress: {
    label: "In progress",
    pillClass: "text-accent border-accent/35 bg-accent/10",
    iconClass: "text-accent",
  },
  needs_input: {
    label: "Needs input",
    pillClass: "text-warning border-warning/40 bg-warning/12",
    iconClass: "text-warning",
  },
  blocked: {
    label: "Blocked",
    pillClass: "text-danger border-danger/35 bg-danger/10",
    iconClass: "text-danger",
  },
  in_review: {
    label: "In review",
    pillClass: "text-violet-600 dark:text-violet-300 border-violet-500/35 bg-violet-500/10",
    iconClass: "text-violet-600 dark:text-violet-300",
  },
  done: {
    label: "Done",
    pillClass: "text-success border-success/35 bg-success/10",
    iconClass: "text-success",
  },
  dropped: {
    label: "Dropped",
    pillClass: "text-ink-secondary border-hairline/50 bg-raised/60",
    iconClass: "text-ink-secondary",
  },
};

export function migrateRoomGoalsOpenKey(storage: Pick<Storage, "getItem" | "setItem" | "removeItem">): boolean | null {
  try {
    const existing = storage.getItem("room-goals-open");
    if (existing !== null) return existing === "true";
    const legacy = storage.getItem("room-activity-open");
    if (legacy !== null) {
      storage.setItem("room-goals-open", legacy);
      storage.removeItem("room-activity-open");
      return legacy === "true";
    }
    return null;
  } catch {
    return null;
  }
}

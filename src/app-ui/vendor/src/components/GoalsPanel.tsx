import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type DragEvent, type KeyboardEvent } from "react";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Circle,
  Clock3,
  Eye,
  GripVertical,
  Loader2,
  MessageCircleQuestion,
  MinusCircle,
  MoreHorizontal,
  OctagonAlert,
  Paperclip,
  Pencil,
  Plus,
  RotateCcw,
  Sparkles,
  Target,
  Trash2,
  UserRound,
  X,
} from "lucide-react";

import { cn } from "@/lib/cn";
import { GOAL_STATUS_META, summarizeGoals, type GoalRecord, type GoalStatus } from "@/lib/goals";
import { SHARED_HEADER_HEIGHT_CLASS } from "@/lib/layoutTokens";
import { usePanelResize } from "@/lib/usePanelResize";
import { ApiError, api, formatTime, useRoomActivity, useStore, type Attachment, type Bot, type Group, type Message } from "@/state/store";
import { LiveBuddyAvatar, RoomBuddyAvatar } from "./LiveBuddyAvatar";
import { ResizeHandle } from "./ResizeHandle";
import { AgentActivityCard, EntryIcon } from "./RoomActivityPanel";

export type GoalsPanelScope =
  | { kind: "room"; group: Group; members: Bot[] }
  | { kind: "bot"; bot: Bot };

function ScopedBuddyAvatar({ bot, group, size }: { bot: Bot; group?: Group; size: number }) {
  return group ? <RoomBuddyAvatar bot={bot} group={group} size={size} /> : <LiveBuddyAvatar bot={bot} size={size} />;
}

type PanelTab = "goals" | "activity";

const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;
const UNDO_TOAST_MS = 8_000;

async function readFilesAsAttachments(files: FileList | null): Promise<Attachment[]> {
  if (!files || files.length === 0) return [];
  const results: Attachment[] = [];
  for (const file of Array.from(files).slice(0, 6)) {
    if (file.size > MAX_ATTACHMENT_BYTES) continue;
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : "");
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(file);
    }).catch(() => "");
    if (!dataUrl) continue;
    const comma = dataUrl.indexOf(",");
    const base64 = comma >= 0 ? dataUrl.slice(comma + 1) : "";
    results.push({
      id: crypto.randomUUID(),
      name: file.name,
      mimeType: file.type || "application/octet-stream",
      size: file.size,
      ...(base64 ? { data: base64 } : {}),
    });
  }
  return results;
}

function StatusIcon({ status, size = 14, reducedMotion }: { status: GoalStatus; size?: number; reducedMotion: boolean }) {
  const cls = GOAL_STATUS_META[status].iconClass;
  switch (status) {
    case "proposed":
      return <Sparkles size={size} className={cls} aria-hidden="true" />;
    case "approved":
      return <Circle size={size} className={cls} aria-hidden="true" />;
    case "in_progress":
      return reducedMotion ? (
        <Clock3 size={size} className={cls} aria-hidden="true" />
      ) : (
        <Loader2 size={size} className={cn(cls, "animate-spin motion-reduce:animate-none")} aria-hidden="true" />
      );
    case "needs_input":
      return <MessageCircleQuestion size={size} className={cls} aria-hidden="true" />;
    case "blocked":
      return <OctagonAlert size={size} className={cls} aria-hidden="true" />;
    case "in_review":
      return <Eye size={size} className={cls} aria-hidden="true" />;
    case "done":
      return <CheckCircle2 size={size} className={cls} aria-hidden="true" />;
    case "dropped":
      return <MinusCircle size={size} className={cls} aria-hidden="true" />;
  }
}

function GoalWorkLog({
  entries,
  open,
  onToggle,
  onViewAllActivity,
  indentClass = "pl-7 pt-1",
}: {
  entries: Message[];
  open: boolean;
  onToggle: () => void;
  onViewAllActivity: () => void;
  indentClass?: string;
}) {
  const [showAll, setShowAll] = useState(false);
  if (entries.length === 0) return null;
  const newestFirst = [...entries].reverse();
  const visible = showAll ? newestFirst : newestFirst.slice(0, 50);
  return (
    <div className={indentClass}>
      <button
        type="button"
        aria-expanded={open}
        onClick={onToggle}
        className="flex items-center gap-1.5 text-[11px] text-ink-secondary hover:text-ink"
      >
        {open ? <ChevronDown size={12} aria-hidden="true" /> : <ChevronRight size={12} aria-hidden="true" />}
        <span>Work log ({entries.length})</span>
      </button>
      {open && (
        <div className="mt-1.5 space-y-1.5 rounded-lg bg-inset px-2.5 py-2">
          {visible.map((entry) => (
            <div key={entry.id} className="flex items-start gap-2 text-[11px] text-ink-secondary">
              <EntryIcon
                entry={{
                  kind: "tool",
                  status: entry.tool?.ok === false ? "failed" : "completed",
                }}
              />
              <span className="min-w-0 flex-1 truncate font-mono" title={entry.tool?.name}>
                {entry.tool?.name}
              </span>
              <span className="shrink-0 text-[10px] tabular-nums text-ink-secondary/80">
                {formatTime(entry.at)}
              </span>
            </div>
          ))}
          <div className="flex items-center justify-between pt-0.5">
            {newestFirst.length > 50 && !showAll ? (
              <button
                type="button"
                onClick={() => setShowAll(true)}
                className="text-[11px] font-medium text-ink-secondary hover:text-ink"
              >
                Show all ({newestFirst.length})
              </button>
            ) : (
              <span />
            )}
            <button
              type="button"
              onClick={onViewAllActivity}
              className="text-[11px] font-medium text-accent hover:underline"
            >
              View full activity →
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function formatRelative(timestamp: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (diffSec < 60) return "just now";
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  return new Date(timestamp).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function OwnerButton({
  owner,
  members,
  group,
  size = 20,
  goalTitle,
  onReassign,
}: {
  owner: Bot | undefined;
  members: Bot[];
  group: Group;
  size?: number;
  goalTitle: string;
  onReassign: (botId: string | null) => void;
}) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        setOpen(false);
      }
    };
    window.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey, true);
    };
  }, [open]);

  return (
    <div ref={wrapRef} className="relative shrink-0">
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        aria-label={`Reassign ${goalTitle}, currently ${owner?.name ?? "Unassigned"}`}
        aria-expanded={open}
        title={`Owner: ${owner?.name ?? "Unassigned"} · Click to reassign`}
        className="flex items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
      >
        {owner ? (
          <RoomBuddyAvatar bot={owner} group={group} size={size} />
        ) : (
          <span
            style={{ width: size, height: size }}
            className="flex items-center justify-center rounded-full border border-dashed border-hairline/70 text-ink-secondary hover:border-accent/60 hover:text-ink"
          >
            <UserRound size={Math.max(10, size - 8)} aria-hidden="true" />
          </span>
        )}
      </button>
      {open && (
        <div
          role="menu"
          aria-label="Reassign owner"
          className="absolute right-0 top-full z-40 mt-1 w-48 rounded-xl border border-hairline/60 bg-card p-1 shadow-xl"
        >
          {members.map((member) => (
            <button
              key={member.id}
              type="button"
              role="menuitem"
              onClick={(e) => {
                e.stopPropagation();
                onReassign(member.id);
                setOpen(false);
              }}
              className={cn(
                "flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[12px] hover:bg-raised/70",
                owner?.id === member.id ? "bg-accent/10 text-ink font-medium" : "text-ink",
              )}
            >
              <RoomBuddyAvatar bot={member} group={group} size={18} />
              <span className="min-w-0 flex-1 truncate">
                {member.name}
                {member.title ? <span className="text-ink-secondary"> · {member.title}</span> : null}
              </span>
              {owner?.id === member.id && <Check size={12} className="shrink-0 text-accent" />}
            </button>
          ))}
          <button
            type="button"
            role="menuitem"
            onClick={(e) => {
              e.stopPropagation();
              onReassign(null);
              setOpen(false);
            }}
            className={cn(
              "flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[12px] text-ink-secondary hover:bg-raised/70 hover:text-ink",
              !owner && "bg-accent/10 text-ink font-medium",
            )}
          >
            <span className="flex size-[18px] items-center justify-center rounded-full border border-dashed border-hairline/70">
              <UserRound size={10} />
            </span>
            <span className="flex-1">Unassigned</span>
            {!owner && <Check size={12} className="shrink-0 text-accent" />}
          </button>
        </div>
      )}
    </div>
  );
}

function GoalOverflowMenu({
  goal,
  canAddSubGoal,
  canMoveUp,
  canMoveDown,
  onEdit,
  onAddSubGoal,
  onAddNote,
  onToggleDone,
  onMoveUp,
  onMoveDown,
  onDrop,
  onReopen,
  onDelete,
}: {
  goal: GoalRecord;
  canAddSubGoal: boolean;
  canMoveUp: boolean;
  canMoveDown: boolean;
  onEdit: () => void;
  onAddSubGoal?: () => void;
  onAddNote: () => void;
  onToggleDone: () => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onDrop: () => void;
  onReopen: () => void;
  onDelete: () => void;
}) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        setOpen(false);
      }
    };
    window.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey, true);
    };
  }, [open]);

  const item = (label: string, onClick: () => void, opts?: { danger?: boolean; disabled?: boolean }) => (
    <button
      key={label}
      type="button"
      role="menuitem"
      disabled={opts?.disabled}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
        setOpen(false);
      }}
      className={cn(
        "flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[12px]",
        opts?.danger ? "text-danger" : "text-ink",
        opts?.disabled ? "cursor-default opacity-40" : "hover:bg-raised/70",
      )}
    >
      {label}
    </button>
  );

  return (
    <div ref={wrapRef} className="relative shrink-0">
      <button
        type="button"
        aria-label={`More actions for ${goal.title}`}
        aria-expanded={open}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        className="flex size-6 items-center justify-center rounded-md text-ink-secondary opacity-70 hover:bg-raised hover:text-ink hover:opacity-100 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
      >
        <MoreHorizontal size={14} aria-hidden="true" />
      </button>
      {open && (
        <div
          role="menu"
          className="absolute right-0 top-full z-40 mt-1 w-44 rounded-xl border border-hairline/60 bg-card p-1 shadow-xl"
        >
          {item("Edit", onEdit)}
          {canAddSubGoal && onAddSubGoal && item("Add sub-goal", onAddSubGoal)}
          {goal.status !== "dropped" && item("Add note or file…", onAddNote)}
          {goal.status === "done" || goal.status === "dropped"
            ? item("Reopen goal", onReopen)
            : item("Mark done", onToggleDone)}
          <div className="my-1 border-t border-hairline/40" />
          {item("Move up", onMoveUp, { disabled: !canMoveUp })}
          {item("Move down", onMoveDown, { disabled: !canMoveDown })}
          <div className="my-1 border-t border-hairline/40" />
          {goal.status !== "dropped" && item("Drop goal", onDrop)}
          {item("Delete", onDelete, { danger: true })}
        </div>
      )}
    </div>
  );
}

function NeedsInputCard({
  goal,
  asker,
  group,
  onSubmitAnswer,
  onClearAnswer,
}: {
  goal: GoalRecord;
  asker: Bot | undefined;
  group?: Group;
  onSubmitAnswer: (goalId: string, text: string, attachments: Attachment[]) => Promise<void>;
  onClearAnswer: (goalId: string) => Promise<void>;
}) {
  const req = goal.inputRequest;
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(req?.answer?.text ?? "");
  const [attachments, setAttachments] = useState<Attachment[]>(req?.answer?.attachments ?? []);
  const [submitting, setSubmitting] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  if (!req) return null;
  const buddyName = asker?.name ?? "Buddy";
  const hasQueuedAnswer = Boolean(req.answer) && !editing;

  const submit = async () => {
    if (submitting || (!text.trim() && attachments.length === 0)) return;
    setSubmitting(true);
    try {
      await onSubmitAnswer(goal.id, text.trim(), attachments);
      setEditing(false);
    } finally {
      setSubmitting(false);
    }
  };

  const onAttach = async (e: ChangeEvent<HTMLInputElement>) => {
    const added = await readFilesAsAttachments(e.target.files);
    if (added.length) setAttachments((prev) => [...prev, ...added]);
    e.target.value = "";
  };

  if (hasQueuedAnswer && req.answer) {
    return (
      <div className="mt-2 rounded-xl border border-accent/30 bg-accent/[0.06] p-3">
        <div role="status" className="flex items-center gap-1.5 text-[11.5px] font-medium text-accent">
          <Clock3 size={13} aria-hidden="true" />
          <span>Queued for {buddyName} when they reach this goal</span>
        </div>
        {req.answer.text && (
          <p className="mt-1.5 whitespace-pre-wrap text-[12px] leading-relaxed text-ink">{req.answer.text}</p>
        )}
        {req.answer.attachments.length > 0 && (
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {req.answer.attachments.map((att, idx) => (
              <span key={`${att.name}-${idx}`} className="inline-flex items-center gap-1 rounded-md border border-hairline/60 bg-card px-2 py-0.5 text-[11px] text-ink-secondary">
                <Paperclip size={10} />
                {att.name}
              </span>
            ))}
          </div>
        )}
        <div className="mt-2 flex items-center gap-2 text-[11.5px]">
          <button
            type="button"
            onClick={() => {
              setText(req.answer?.text ?? "");
              setAttachments(req.answer?.attachments ?? []);
              setEditing(true);
            }}
            className="font-medium text-accent hover:underline"
          >
            Edit
          </button>
          <button
            type="button"
            onClick={() => void onClearAnswer(goal.id)}
            className="text-ink-secondary hover:text-danger"
          >
            Remove
          </button>
        </div>
      </div>
    );
  }

  return (
    <div data-needs-input-goal={goal.id} className="mt-2 rounded-xl border border-warning/40 bg-warning/[0.07] p-3">
      <div className="flex items-center gap-2">
        {asker && <ScopedBuddyAvatar bot={asker} group={group} size={18} />}
        <span className="text-[12px] font-semibold text-warning">{buddyName} needs your input</span>
        <span className="ml-auto text-[10.5px] text-ink-secondary">{formatRelative(req.askedAt)}</span>
      </div>
      <blockquote className="mt-1.5 text-[12.5px] leading-relaxed text-ink">
        “{req.question}”
      </blockquote>
      <textarea
        rows={2}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
            e.preventDefault();
            void submit();
          }
        }}
        placeholder={`Reply to ${buddyName}…`}
        aria-label={`Answer ${buddyName}'s question for ${goal.title}`}
        className="mt-2 w-full resize-y rounded-lg border border-hairline/60 bg-card px-2.5 py-2 text-[12.5px] text-ink placeholder:text-ink-secondary focus:border-accent/60 focus:outline-none"
      />
      {attachments.length > 0 && (
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {attachments.map((att, idx) => (
            <span key={`${att.name}-${idx}`} className="inline-flex items-center gap-1 rounded-md border border-hairline/60 bg-card px-2 py-0.5 text-[11px] text-ink-secondary">
              <Paperclip size={10} />
              <span className="max-w-[140px] truncate">{att.name}</span>
              <button
                type="button"
                aria-label={`Remove ${att.name}`}
                onClick={() => setAttachments((prev) => prev.filter((_, i) => i !== idx))}
                className="text-ink-secondary hover:text-danger"
              >
                <X size={10} />
              </button>
            </span>
          ))}
        </div>
      )}
      <div className="mt-2 flex items-center justify-between gap-2">
        <div>
          <input ref={fileRef} type="file" multiple className="hidden" onChange={(e) => void onAttach(e)} />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11.5px] text-ink-secondary hover:bg-raised hover:text-ink"
          >
            <Paperclip size={13} aria-hidden="true" />
            Attach
          </button>
        </div>
        <div className="flex items-center gap-1.5">
          {editing && (
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="rounded-lg px-2.5 py-1.5 text-[12px] text-ink-secondary hover:bg-raised"
            >
              Cancel
            </button>
          )}
          <button
            type="button"
            disabled={submitting || (!text.trim() && attachments.length === 0)}
            onClick={() => void submit()}
            aria-label={`Queue answer for ${buddyName}`}
            className="rounded-lg bg-accent px-3 py-1.5 text-[12px] font-semibold text-white hover:brightness-110 disabled:opacity-40"
          >
            Queue answer
          </button>
        </div>
      </div>
      <p className="mt-1.5 text-[11px] text-ink-secondary">
        Doesn&apos;t interrupt the current turn — delivered when {buddyName} reaches this goal.
      </p>
    </div>
  );
}

function ApprovePlanCard({
  proposed,
  hasActiveGoals,
  members,
  group,
  onApprove,
  onReject,
  onUpdate,
}: {
  proposed: GoalRecord[];
  hasActiveGoals: boolean;
  members: Bot[];
  group?: Group;
  onApprove: (ids: string[] | "all") => Promise<void>;
  onReject: (ids: string[], note: string) => Promise<void>;
  onUpdate: (goal: GoalRecord, patch: { title?: string; detail?: string; ownerBotId?: string | null }) => Promise<void>;
}) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editDetail, setEditDetail] = useState("");
  const [editOwner, setEditOwner] = useState<string>("");
  const [rejectingIds, setRejectingIds] = useState<string[] | null>(null);
  const [rejectNote, setRejectNote] = useState("");
  const [busy, setBusy] = useState(false);

  const firstCreator = proposed[0]?.createdBy;
  const leadName =
    firstCreator?.kind === "bot"
      ? firstCreator.name
      : (group ? members.find((m) => m.id === group.defaultResponderId)?.name : undefined) ?? members[0]?.name ?? "Your team";

  const heading = hasActiveGoals
    ? proposed.length === 1
      ? "New goal proposed"
      : "New goals proposed"
    : "Approve plan";
  const subtitle = hasActiveGoals
    ? `${leadName} spotted extra work outside the approved plan.`
    : `${leadName} proposed these main goals. Approve to start work, or edit before approving.`;

  const startEdit = (goal: GoalRecord) => {
    setEditingId(goal.id);
    setEditTitle(goal.title);
    setEditDetail(goal.detail);
    setEditOwner(goal.ownerBotId ?? "");
  };

  const saveEdit = async (goal: GoalRecord) => {
    if (!editTitle.trim() || busy) return;
    setBusy(true);
    try {
      await onUpdate(goal, {
        title: editTitle.trim(),
        detail: editDetail.trim(),
        ownerBotId: editOwner || null,
      });
      setEditingId(null);
    } finally {
      setBusy(false);
    }
  };

  const submitReject = async () => {
    if (!rejectingIds || busy) return;
    setBusy(true);
    try {
      await onReject(rejectingIds, rejectNote.trim());
      setRejectingIds(null);
      setRejectNote("");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-label={heading} className="rounded-xl border border-accent/35 bg-accent/[0.06] p-3.5">
      <div className="flex items-center gap-2">
        <Sparkles size={14} className="shrink-0 text-accent" aria-hidden="true" />
        <h3 className="text-[13px] font-semibold text-ink">{heading}</h3>
        <span className="rounded-full border border-accent/35 bg-accent/10 px-2 py-0.5 text-[10.5px] font-medium text-accent">
          {proposed.length} proposed
        </span>
      </div>
      <p className="mt-1 text-[11.5px] leading-relaxed text-ink-secondary">{subtitle}</p>

      <ul className="mt-2.5 space-y-2">
        {proposed.map((goal) => {
          const owner = members.find((m) => m.id === goal.ownerBotId);
          const isEditing = editingId === goal.id;
          return (
            <li key={goal.id} className="rounded-lg border border-hairline/50 bg-card p-2.5">
              {isEditing ? (
                <div className="space-y-2">
                  <input
                    autoFocus
                    aria-label="Edit goal title"
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") void saveEdit(goal);
                      if (e.key === "Escape") setEditingId(null);
                    }}
                    className="w-full rounded-md border border-hairline/60 bg-inset px-2 py-1 text-[12.5px] text-ink focus:border-accent/60 focus:outline-none"
                  />
                  <textarea
                    rows={2}
                    value={editDetail}
                    onChange={(e) => setEditDetail(e.target.value)}
                    placeholder="Details (optional)"
                    className="w-full resize-y rounded-md border border-hairline/60 bg-inset px-2 py-1 text-[12px] text-ink focus:border-accent/60 focus:outline-none"
                  />
                  <div className="flex items-center justify-between gap-2">
                    {group ? (
                      <select
                        value={editOwner}
                        onChange={(e) => setEditOwner(e.target.value)}
                        className="rounded-md border border-hairline/60 bg-inset px-2 py-1 text-[11.5px] text-ink"
                      >
                        <option value="">Unassigned</option>
                        {members.map((m) => (
                          <option key={m.id} value={m.id}>{m.name}</option>
                        ))}
                      </select>
                    ) : <span />}
                    <div className="flex items-center gap-1.5">
                      <button type="button" onClick={() => setEditingId(null)} className="rounded-md px-2 py-1 text-[11.5px] text-ink-secondary hover:bg-raised">
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={!editTitle.trim() || busy}
                        onClick={() => void saveEdit(goal)}
                        className="rounded-md bg-accent px-2.5 py-1 text-[11.5px] font-semibold text-white disabled:opacity-40"
                      >
                        Save
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="flex items-start gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="text-[12.5px] font-medium text-ink">{goal.title}</div>
                    {goal.detail && (
                      <div className="mt-0.5 truncate text-[11.5px] text-ink-secondary">{goal.detail}</div>
                    )}
                  </div>
                  {group && owner && <RoomBuddyAvatar bot={owner} group={group} size={18} />}
                  <div className="flex shrink-0 items-center gap-0.5">
                    <button
                      type="button"
                      disabled={busy}
                      aria-label={`Approve ${goal.title}`}
                      title="Approve"
                      onClick={() => void onApprove([goal.id])}
                      className="flex size-6 items-center justify-center rounded-md text-ink-secondary hover:bg-success/15 hover:text-success"
                    >
                      <Check size={13} />
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      aria-label={`Edit ${goal.title}`}
                      title="Edit"
                      onClick={() => startEdit(goal)}
                      className="flex size-6 items-center justify-center rounded-md text-ink-secondary hover:bg-raised hover:text-ink"
                    >
                      <Pencil size={12} />
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      aria-label={`Reject ${goal.title}`}
                      title="Reject"
                      onClick={() => {
                        setRejectingIds([goal.id]);
                        setRejectNote("");
                      }}
                      className="flex size-6 items-center justify-center rounded-md text-ink-secondary hover:bg-danger/10 hover:text-danger"
                    >
                      <X size={13} />
                    </button>
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ul>

      {rejectingIds && (
        <div className="mt-2.5 space-y-2 rounded-lg border border-hairline/60 bg-card p-2.5">
          <textarea
            autoFocus
            rows={2}
            value={rejectNote}
            onChange={(e) => setRejectNote(e.target.value)}
            onKeyDown={(e) => {
              if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                e.preventDefault();
                void submitReject();
              }
              if (e.key === "Escape") setRejectingIds(null);
            }}
            placeholder={`Optional note for ${leadName} (e.g. skip for now, split in two)…`}
            className="w-full resize-y rounded-md border border-hairline/60 bg-inset px-2 py-1.5 text-[12px] text-ink placeholder:text-ink-secondary focus:border-accent/60 focus:outline-none"
          />
          <div className="flex items-center justify-end gap-1.5">
            <button
              type="button"
              onClick={() => setRejectingIds(null)}
              className="rounded-md px-2.5 py-1 text-[11.5px] text-ink-secondary hover:bg-raised"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void submitReject()}
              className="rounded-md bg-danger px-2.5 py-1 text-[11.5px] font-semibold text-white hover:brightness-110 disabled:opacity-40"
            >
              {rejectingIds.length > 1 ? "Send feedback" : "Reject goal"}
            </button>
          </div>
        </div>
      )}

      <div className="mt-3 flex items-center gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={() => void onApprove("all")}
          className="rounded-lg bg-accent px-3 py-1.5 text-[12px] font-semibold text-white hover:brightness-110 disabled:opacity-40"
        >
          {proposed.length >= 2 ? `Approve all (${proposed.length})` : "Approve"}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            setRejectingIds(proposed.map((g) => g.id));
            setRejectNote("");
          }}
          className="rounded-lg px-2.5 py-1.5 text-[12px] font-medium text-ink-secondary hover:bg-raised hover:text-ink"
        >
          {proposed.length >= 2 ? "Reject all…" : "Reject with note…"}
        </button>
      </div>
    </section>
  );
}

export function GoalsPanel({
  scope,
  onClose,
  docked = true,
  className,
  touchesRightEdge = true,
}: {
  scope: GoalsPanelScope;
  onClose?: () => void;
  docked?: boolean;
  className?: string;
  touchesRightEdge?: boolean;
}) {
  const { state, dispatch } = useStore();
  const isRoom = scope.kind === "room";
  const group = isRoom ? scope.group : undefined;
  const soloBot = !isRoom ? scope.bot : undefined;
  const members = useMemo(() => (isRoom ? scope.members : [scope.bot]), [isRoom, scope]);
  const scopeKey = isRoom ? `room:${scope.group.id}` : `bot:${scope.bot.id}`;
  const goalsApiBase = isRoom ? `/api/rooms/${scope.group.id}/goals` : `/api/bots/${scope.bot.id}/goals`;
  const threadId = isRoom ? scope.group.threadId : scope.bot.threadId;
  const scopeMessages = isRoom ? scope.group.messages : scope.bot.messages;

  const roomActivity = useRoomActivity(threadId);
  const [tab, setTab] = useState<PanelTab>("goals");
  const [loading, setLoading] = useState(!state.goalsLoadedScopes[scopeKey]);
  const [error, setError] = useState<{ message: string; retryable?: boolean } | null>(null);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editDetail, setEditDetail] = useState("");
  const [addingMain, setAddingMain] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newDetail, setNewDetail] = useState("");
  const [newOwner, setNewOwner] = useState<string>("");
  const [addingSubFor, setAddingSubFor] = useState<string | null>(null);
  const [subTitle, setSubTitle] = useState("");
  const [subOwner, setSubOwner] = useState<string>("");
  const [noteForId, setNoteForId] = useState<string | null>(null);
  const [noteText, setNoteText] = useState("");
  const [noteAttachments, setNoteAttachments] = useState<Attachment[]>([]);
  const [droppedOpen, setDroppedOpen] = useState(false);
  const [workLogOpen, setWorkLogOpen] = useState<Record<string, boolean>>({});
  const [openSubsHintFor, setOpenSubsHintFor] = useState<string | null>(null);
  const [undoToast, setUndoToast] = useState<{ id: string; title: string } | null>(null);
  const [liveMessage, setLiveMessage] = useState("");
  const [dragState, setDragState] = useState<{ id: string; parentId: string | null } | null>(null);
  const [dropTargetId, setDropTargetId] = useState<string | null>(null);
  const [reducedMotion] = useState(() =>
    typeof window !== "undefined" && typeof window.matchMedia === "function"
      ? window.matchMedia("(prefers-reduced-motion: reduce)").matches
      : false,
  );
  const undoTimerRef = useRef<number | null>(null);
  const noteFileRef = useRef<HTMLInputElement>(null);

  const { width: panelWidth, handleProps: resizeHandleProps } = usePanelResize({
    id: "goals",
    defaultWidth: 400,
    minWidth: 340,
    maxWidth: 520,
    edge: "left",
    label: "Resize goals panel",
    docked,
  });

  useEffect(() => {
    const refit = () => window.dispatchEvent(new CustomEvent("gbs-panel-resize", { detail: { id: "goals" } }));
    refit();
    return () => void requestAnimationFrame(refit);
  }, []);

  const fetchGoals = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data: { goals: GoalRecord[] } = await api(goalsApiBase);
      dispatch({ type: "goalsSet", scopeKey, goals: data.goals });
    } catch (err) {
      setError({
        message: err instanceof ApiError ? err.message : "Couldn't load goals.",
        retryable: true,
      });
    } finally {
      setLoading(false);
    }
  }, [dispatch, goalsApiBase, scopeKey]);

  useEffect(() => {
    if (!state.goalsLoadedScopes[scopeKey]) {
      void fetchGoals();
    } else {
      setLoading(false);
    }
  }, [fetchGoals, scopeKey, state.goalsLoadedScopes]);

  useEffect(() => {
    return () => {
      if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
    };
  }, []);

  const announce = useCallback((text: string) => {
    setLiveMessage("");
    requestAnimationFrame(() => setLiveMessage(text));
  }, []);

  const goals = state.goalsByScope[scopeKey] ?? [];
  const summary = useMemo(() => summarizeGoals(goals), [goals]);
  const mainGoals = useMemo(
    () => goals.filter((g) => g.parentId === null && g.status !== "dropped" && g.status !== "proposed"),
    [goals],
  );
  const proposedMainGoals = useMemo(
    () => goals.filter((g) => g.parentId === null && g.status === "proposed"),
    [goals],
  );
  const droppedMainGoals = useMemo(
    () => goals.filter((g) => g.parentId === null && g.status === "dropped"),
    [goals],
  );
  const subGoalsByParent = useMemo(() => {
    const map = new Map<string, GoalRecord[]>();
    for (const g of goals) {
      if (!g.parentId) continue;
      const list = map.get(g.parentId) ?? [];
      list.push(g);
      map.set(g.parentId, list);
    }
    return map;
  }, [goals]);

  const needsInputGoals = useMemo(
    () => goals.filter((g) => g.status === "needs_input" && !g.inputRequest?.answer),
    [goals],
  );

  // Live timer for Activity tab
  const liveTimerNeeded =
    tab === "activity" &&
    (Boolean(group ? group.busyBotId : soloBot?.busy) || Object.values(roomActivity).some((item) => item.status === "approval"));
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!liveTimerNeeded) return;
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 1_000);
    return () => window.clearInterval(timer);
  }, [liveTimerNeeded]);

  const queued = group?.queuedBotIds ?? [];
  const orderedMembers = useMemo(
    () =>
      group
        ? [...members].sort((a, b) => {
            if (a.id === group.busyBotId) return -1;
            if (b.id === group.busyBotId) return 1;
            const aQueue = queued.indexOf(a.id);
            const bQueue = queued.indexOf(b.id);
            if (aQueue >= 0 || bQueue >= 0) return aQueue < 0 ? 1 : bQueue < 0 ? -1 : aQueue - bQueue;
            return members.indexOf(a) - members.indexOf(b);
          })
        : members,
    [group, members, queued],
  );
  const activeActivityCount = group
    ? Number(Boolean(group.busyBotId)) + queued.length
    : Number(Boolean(soloBot?.busy));

  const isExpanded = (goal: GoalRecord) => {
    if (expanded[goal.id] !== undefined) return expanded[goal.id];
    return goal.status === "in_progress" || goal.status === "needs_input" || goal.status === "proposed";
  };

  const toggleExpand = (id: string, currentlyOpen: boolean) => {
    setExpanded((prev) => ({ ...prev, [id]: !currentlyOpen }));
  };

  // Mutation helpers with optimistic updates + rollback
  const mutateGoals = async (
    optimistic: GoalRecord[],
    request: () => Promise<{ goals: GoalRecord[] }>,
    announcement?: string,
  ) => {
    const previous = goals;
    setError(null);
    dispatch({ type: "goalsSet", scopeKey, goals: optimistic });
    try {
      const res = await request();
      dispatch({ type: "goalsSet", scopeKey, goals: res.goals });
      if (announcement) announce(announcement);
    } catch (err) {
      dispatch({ type: "goalsSet", scopeKey, goals: previous });
      setError({ message: err instanceof ApiError ? err.message : "Couldn't update goal." });
      if (err instanceof ApiError && err.status === 409) {
        void fetchGoals();
      }
    }
  };

  const handleCreateGoal = async (parentId: string | null, title: string, detail = "", ownerBotId: string | null = null) => {
    const trimmed = title.trim();
    if (!trimmed) return;
    setError(null);
    try {
      const res: { goals: GoalRecord[] } = await api(goalsApiBase, {
        method: "POST",
        body: JSON.stringify({
          title: trimmed,
          detail: detail.trim(),
          parentId,
          ownerBotId: isRoom ? ownerBotId : soloBot!.id,
        }),
      });
      dispatch({ type: "goalsSet", scopeKey, goals: res.goals });
      announce(`Added ${parentId ? "sub-goal" : "goal"} ${trimmed}`);
    } catch (err) {
      setError({ message: err instanceof ApiError ? err.message : "Couldn't create goal." });
    }
  };

  const handlePatchGoal = async (
    goal: GoalRecord,
    patch: { title?: string; detail?: string; ownerBotId?: string | null; status?: GoalStatus },
    announcement?: string,
  ) => {
    const optimistic = goals.map((g) => (g.id === goal.id ? { ...g, ...patch } : g));
    await mutateGoals(
      optimistic,
      () =>
        api(`/api/goals/${goal.id}`, {
          method: "PATCH",
          body: JSON.stringify({ revision: goal.revision, ...patch }),
        }),
      announcement,
    );
  };

  const handleToggleDone = async (goal: GoalRecord) => {
    const nextStatus: GoalStatus = goal.status === "done" || goal.status === "dropped" ? "approved" : "done";
    if (nextStatus === "done" && goal.parentId === null) {
      const openSubs = (subGoalsByParent.get(goal.id) ?? []).filter((s) => s.status !== "done" && s.status !== "dropped");
      if (openSubs.length > 0) setOpenSubsHintFor(goal.id);
    } else if (openSubsHintFor === goal.id) {
      setOpenSubsHintFor(null);
    }
    await handlePatchGoal(
      goal,
      { status: nextStatus },
      nextStatus === "done" ? `Marked ${goal.title} done` : `Reopened ${goal.title}`,
    );
  };

  const handleMarkAllSubGoalsDone = async (parentId: string) => {
    const openSubs = (subGoalsByParent.get(parentId) ?? []).filter((s) => s.status !== "done" && s.status !== "dropped");
    setOpenSubsHintFor(null);
    for (const sub of openSubs) {
      await handlePatchGoal(sub, { status: "done" });
    }
    announce(`Marked ${openSubs.length} sub-goals done`);
  };

  const handleReorder = async (parentId: string | null, siblings: GoalRecord[], fromIndex: number, toIndex: number) => {
    if (toIndex < 0 || toIndex >= siblings.length || fromIndex === toIndex) return;
    const reordered = [...siblings];
    const [moved] = reordered.splice(fromIndex, 1);
    reordered.splice(toIndex, 0, moved);
    const ids = reordered.map((g) => g.id);
    const orderMap = new Map(ids.map((id, idx) => [id, (idx + 1) * 1024]));
    const optimistic = goals
      .map((g) => (orderMap.has(g.id) ? { ...g, position: orderMap.get(g.id)! } : g))
      .sort((a, b) => a.position - b.position);
    await mutateGoals(
      optimistic,
      () =>
        api(`${goalsApiBase}/reorder`, {
          method: "POST",
          body: JSON.stringify({ parentId, ids }),
        }),
      `Moved ${moved.title} to position ${toIndex + 1} of ${reordered.length}`,
    );
  };

  const handleDelete = async (goal: GoalRecord) => {
    const optimistic = goals.filter((g) => g.id !== goal.id && g.parentId !== goal.id);
    await mutateGoals(
      optimistic,
      () => api(`/api/goals/${goal.id}`, { method: "DELETE" }),
      `Deleted ${goal.title}`,
    );
    if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
    setUndoToast({ id: goal.id, title: goal.title });
    undoTimerRef.current = window.setTimeout(() => setUndoToast(null), UNDO_TOAST_MS);
  };

  const handleUndoDelete = async () => {
    if (!undoToast) return;
    const { id, title } = undoToast;
    setUndoToast(null);
    if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
    try {
      const res: { goals: GoalRecord[] } = await api(`/api/goals/${id}/restore`, { method: "POST" });
      dispatch({ type: "goalsSet", scopeKey, goals: res.goals });
      announce(`Restored ${title}`);
    } catch (err) {
      setError({ message: err instanceof ApiError ? err.message : "Couldn't restore goal." });
    }
  };

  const handleApprove = async (ids: string[] | "all") => {
    try {
      const res: { goals: GoalRecord[] } = await api(`${goalsApiBase}/approve`, {
        method: "POST",
        body: JSON.stringify(ids === "all" ? { all: true } : { ids }),
      });
      dispatch({ type: "goalsSet", scopeKey, goals: res.goals });
      announce(ids === "all" ? "Approved proposed plan" : "Approved goal");
    } catch (err) {
      setError({ message: err instanceof ApiError ? err.message : "Couldn't approve goals." });
    }
  };

  const handleReject = async (ids: string[], note: string) => {
    try {
      let latestGoals = goals;
      for (const id of ids) {
        const res: { goals: GoalRecord[] } = await api(`/api/goals/${id}/reject`, {
          method: "POST",
          body: JSON.stringify({ note }),
        });
        latestGoals = res.goals;
      }
      dispatch({ type: "goalsSet", scopeKey, goals: latestGoals });
      announce(ids.length > 1 ? `Rejected ${ids.length} goals` : "Rejected goal");
    } catch (err) {
      setError({ message: err instanceof ApiError ? err.message : "Couldn't reject goal." });
    }
  };

  const handleSubmitAnswer = async (goalId: string, text: string, attachments: Attachment[]) => {
    const res: { goals: GoalRecord[] } = await api(`/api/goals/${goalId}/answer`, {
      method: "POST",
      body: JSON.stringify({ text, attachments }),
    });
    dispatch({ type: "goalsSet", scopeKey, goals: res.goals });
    const goal = res.goals.find((g) => g.id === goalId);
    const ownerName = members.find((m) => m.id === goal?.ownerBotId)?.name ?? "your Buddy";
    announce(`Answer queued for ${ownerName} when they reach this goal`);
  };

  const handleClearAnswer = async (goalId: string) => {
    const res: { goals: GoalRecord[] } = await api(`/api/goals/${goalId}/answer`, {
      method: "POST",
      body: JSON.stringify({ clear: true }),
    });
    dispatch({ type: "goalsSet", scopeKey, goals: res.goals });
    announce("Removed queued answer");
  };

  const handleAddNote = async (goalId: string) => {
    if (!noteText.trim() && noteAttachments.length === 0) return;
    try {
      const res: { goals: GoalRecord[] } = await api(`/api/goals/${goalId}/notes`, {
        method: "POST",
        body: JSON.stringify({ text: noteText.trim(), attachments: noteAttachments }),
      });
      dispatch({ type: "goalsSet", scopeKey, goals: res.goals });
      setNoteForId(null);
      setNoteText("");
      setNoteAttachments([]);
      announce("Saved note for goal");
    } catch (err) {
      setError({ message: err instanceof ApiError ? err.message : "Couldn't save note." });
    }
  };

  const handleRowKeyDown = (
    e: KeyboardEvent<HTMLElement>,
    goal: GoalRecord,
    siblings: GoalRecord[],
    index: number,
  ) => {
    if (e.altKey && e.key === "ArrowUp") {
      e.preventDefault();
      void handleReorder(goal.parentId, siblings, index, index - 1);
    } else if (e.altKey && e.key === "ArrowDown") {
      e.preventDefault();
      void handleReorder(goal.parentId, siblings, index, index + 1);
    }
  };

  const onDragStart = (e: DragEvent, goal: GoalRecord) => {
    setDragState({ id: goal.id, parentId: goal.parentId });
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", goal.id);
  };

  const onDragOver = (e: DragEvent, target: GoalRecord) => {
    if (!dragState || dragState.parentId !== target.parentId || dragState.id === target.id) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    setDropTargetId(target.id);
  };

  const onDrop = (e: DragEvent, target: GoalRecord, siblings: GoalRecord[]) => {
    e.preventDefault();
    if (!dragState || dragState.parentId !== target.parentId) return;
    const fromIdx = siblings.findIndex((g) => g.id === dragState.id);
    const toIdx = siblings.findIndex((g) => g.id === target.id);
    setDragState(null);
    setDropTargetId(null);
    if (fromIdx >= 0 && toIdx >= 0 && fromIdx !== toIdx) {
      void handleReorder(target.parentId, siblings, fromIdx, toIdx);
    }
  };

  const progressPct = summary.total > 0 ? Math.round((summary.done / summary.total) * 100) : 0;

  return (
    <aside
      data-panel="goals"
      aria-label="Room goals"
      style={docked ? { width: `${panelWidth}px` } : undefined}
      className={cn(
        "relative flex h-full shrink-0 flex-col border-l border-hairline/40 bg-panel",
        !docked && "w-[400px] max-w-full shadow-2xl",
        className,
      )}
    >
      {docked && <ResizeHandle {...resizeHandleProps} />}

      {/* Live screen-reader announcements */}
      <div aria-live="polite" className="sr-only">{liveMessage}</div>

      {/* Header */}
      <div className={cn("flex shrink-0 items-center justify-between gap-2 border-b border-hairline/40 px-4", SHARED_HEADER_HEIGHT_CLASS, touchesRightEdge && "gbs-caption-inset")}>
        <div className="flex min-w-0 items-center gap-2">
          <Target size={16} className="shrink-0 text-accent" aria-hidden="true" />
          <h2 className="truncate text-[14px] font-semibold text-ink">Goals</h2>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            aria-label="Add goal"
            title="Add goal"
            onClick={() => {
              setTab("goals");
              setAddingMain(true);
            }}
            className="flex size-7 items-center justify-center rounded-lg text-ink-secondary hover:bg-raised hover:text-ink"
          >
            <Plus size={16} aria-hidden="true" />
          </button>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close goals panel"
              title="Close goals panel"
              className="flex size-7 items-center justify-center rounded-lg text-ink-secondary hover:bg-raised hover:text-ink"
            >
              <X size={16} aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {/* Segmented Tabs + Progress Strip */}
      <div className="shrink-0 border-b border-hairline/40 px-3 py-2">
        <div role="tablist" aria-label="Goals panel views" className="grid grid-cols-2 gap-1 rounded-lg bg-inset p-0.5">
          <button
            type="button"
            role="tab"
            aria-selected={tab === "goals"}
            onClick={() => setTab("goals")}
            className={cn(
              "flex items-center justify-center gap-1.5 rounded-md px-2.5 py-1 text-[12px] font-medium transition-colors motion-reduce:transition-none",
              tab === "goals" ? "bg-card text-ink shadow-sm" : "text-ink-secondary hover:text-ink",
            )}
          >
            <span>Goals</span>
            {summary.total > 0 && (
              <span className="font-mono text-[10.5px] text-ink-secondary">
                {summary.done}/{summary.total}
              </span>
            )}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "activity"}
            onClick={() => setTab("activity")}
            className={cn(
              "flex items-center justify-center gap-1.5 rounded-md px-2.5 py-1 text-[12px] font-medium transition-colors motion-reduce:transition-none",
              tab === "activity" ? "bg-card text-ink shadow-sm" : "text-ink-secondary hover:text-ink",
            )}
          >
            <span>Activity</span>
            {activeActivityCount > 0 && (
              <span className="flex min-w-4 items-center justify-center rounded-full bg-accent px-1 text-[10px] font-semibold text-white">
                {activeActivityCount}
              </span>
            )}
          </button>
        </div>

        {tab === "goals" && (summary.total > 0 || summary.proposed > 0) && (
          <div className="mt-2.5">
            <div className="h-[3px] w-full overflow-hidden rounded-full bg-raised">
              <div
                style={{ width: `${progressPct}%` }}
                className={cn(
                  "h-full rounded-full transition-all motion-reduce:transition-none",
                  progressPct === 100 && summary.total > 0 ? "bg-success" : "bg-accent",
                )}
              />
            </div>
            <div className="mt-1 flex items-center justify-between text-[11px] text-ink-secondary">
              <span>
                {summary.done} of {summary.total} done
                {summary.needsInput > 0 ? ` · ${summary.needsInput} needs you` : ""}
                {summary.proposed > 0 ? ` · ${summary.proposed} to approve` : ""}
              </span>
              {summary.total > 0 && <span className="tabular-nums">{progressPct}%</span>}
            </div>
          </div>
        )}
      </div>

      {/* Panel Body */}
      <div role="tabpanel" className="min-h-0 flex-1 overflow-y-auto p-3 space-y-3">
        {tab === "goals" ? (
          <>
            {error && (
              <div
                role="alert"
                className="flex items-start justify-between gap-2 rounded-xl border border-danger/35 bg-danger/10 px-3 py-2.5 text-[12px] text-danger"
              >
                <span className="flex items-start gap-2">
                  <AlertCircle size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
                  <span>{error.message}</span>
                </span>
                {error.retryable ? (
                  <button type="button" onClick={() => void fetchGoals()} className="shrink-0 font-semibold underline">
                    Retry
                  </button>
                ) : (
                  <button type="button" aria-label="Dismiss error" onClick={() => setError(null)} className="shrink-0">
                    <X size={13} />
                  </button>
                )}
              </div>
            )}

            {loading ? (
              <div className="space-y-2.5" aria-busy="true">
                {[0, 1, 2].map((i) => (
                  <div key={i} className="gbs-skeleton-pulse motion-reduce:animate-none rounded-xl border border-hairline/40 bg-card p-3">
                    <div className="flex items-center gap-2">
                      <div className="h-3.5 flex-1 rounded bg-raised" />
                      <div className="size-5 rounded-full bg-raised" />
                    </div>
                    <div className="mt-2 h-2.5 w-24 rounded bg-raised" />
                  </div>
                ))}
              </div>
            ) : (
              <>
                {proposedMainGoals.length > 0 && (
                  <ApprovePlanCard
                    proposed={proposedMainGoals}
                    hasActiveGoals={mainGoals.some((g) => g.status !== "done")}
                    members={members}
                    group={group}
                    onApprove={handleApprove}
                    onReject={handleReject}
                    onUpdate={(goal, patch) => handlePatchGoal(goal, patch, `Updated ${goal.title}`)}
                  />
                )}

                {needsInputGoals.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      const target = needsInputGoals[0];
                      setExpanded((prev) => ({ ...prev, [target.parentId ?? target.id]: true }));
                      requestAnimationFrame(() => {
                        document
                          .querySelector(`[data-needs-input-goal="${target.id}"]`)
                          ?.scrollIntoView({ behavior: reducedMotion ? "auto" : "smooth", block: "nearest" });
                      });
                    }}
                    className="sticky top-0 z-10 flex w-full items-center justify-between rounded-lg border border-warning/35 bg-warning/15 px-3 py-1.5 text-[11.5px] font-medium text-warning backdrop-blur-sm hover:bg-warning/20"
                  >
                    <span>
                      {needsInputGoals.length} {needsInputGoals.length === 1 ? "goal needs" : "goals need"} your input
                    </span>
                    <span>Jump ↓</span>
                  </button>
                )}

                {mainGoals.length === 0 && proposedMainGoals.length === 0 && !addingMain && droppedMainGoals.length === 0 ? (
                  <div className="px-6 py-12 text-center">
                    <div className="mx-auto flex size-10 items-center justify-center rounded-xl bg-accent/10 text-accent">
                      <Target size={20} aria-hidden="true" />
                    </div>
                    <h3 className="mt-3 text-[13.5px] font-semibold text-ink">No goals yet</h3>
                    <p className="mt-1.5 text-[12px] leading-relaxed text-ink-secondary">
                      Ask your Buddies to plan a multi-step task, or add a goal yourself. Quick one-turn questions run directly without goals.
                    </p>
                    <button
                      type="button"
                      onClick={() => setAddingMain(true)}
                      className="mt-4 inline-flex items-center gap-1.5 rounded-lg border border-hairline/60 bg-card px-3 py-1.5 text-[12px] font-medium text-ink hover:bg-raised"
                    >
                      <Plus size={13} aria-hidden="true" />
                      Add goal
                    </button>
                  </div>
                ) : (
                  <ul className="space-y-2.5">
                    {mainGoals.map((goal, index) => {
                      const owner = members.find((m) => m.id === goal.ownerBotId);
                      const subs = subGoalsByParent.get(goal.id) ?? [];
                      const activeSubs = subs.filter((s) => s.status !== "dropped");
                      const doneSubs = activeSubs.filter((s) => s.status === "done").length;
                      const open = isExpanded(goal);
                      const isEditing = editingId === goal.id;
                      const goalWorkEntries = scopeMessages.filter(
                        (m) => m.kind === "activity" && m.goalId === goal.id && m.tool,
                      );
                      const showStatusPill = goal.status !== "approved";

                      return (
                        <li
                          key={goal.id}
                          draggable={!isEditing}
                          onDragStart={(e) => onDragStart(e, goal)}
                          onDragOver={(e) => onDragOver(e, goal)}
                          onDragLeave={() => setDropTargetId((cur) => (cur === goal.id ? null : cur))}
                          onDrop={(e) => onDrop(e, goal, mainGoals)}
                          onDragEnd={() => {
                            setDragState(null);
                            setDropTargetId(null);
                          }}
                          onKeyDown={(e) => handleRowKeyDown(e, goal, mainGoals, index)}
                          className={cn(
                            "group relative rounded-xl border p-3 transition-colors motion-reduce:transition-none",
                            goal.status === "needs_input"
                              ? "border-warning/40 bg-warning/[0.05] before:absolute before:inset-y-2 before:left-0 before:w-[3px] before:rounded-r before:bg-warning"
                              : goal.status === "in_progress"
                                ? "border-hairline/50 bg-card before:absolute before:inset-y-2 before:left-0 before:w-[3px] before:rounded-r before:bg-accent"
                                : goal.status === "blocked"
                                  ? "border-danger/35 bg-card before:absolute before:inset-y-2 before:left-0 before:w-[3px] before:rounded-r before:bg-danger"
                                  : goal.status === "in_review"
                                    ? "border-violet-500/35 bg-card"
                                    : goal.status === "done"
                                      ? "border-hairline/40 bg-card/65"
                                      : "border-hairline/50 bg-card",
                            dropTargetId === goal.id && "ring-2 ring-accent",
                          )}
                        >
                          {/* Top row */}
                          <div className="flex items-start gap-1.5">
                            <span
                              aria-hidden="true"
                              className="mt-1 -ml-1 cursor-grab text-ink-secondary/60 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100"
                            >
                              <GripVertical size={13} />
                            </span>
                            <button
                              type="button"
                              aria-expanded={open}
                              aria-label={open ? `Collapse ${goal.title}` : `Expand ${goal.title}`}
                              onClick={() => toggleExpand(goal.id, open)}
                              className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded text-ink-secondary hover:bg-raised hover:text-ink"
                            >
                              {open ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleToggleDone(goal)}
                              aria-label={goal.status === "done" ? `Reopen ${goal.title}` : `Mark ${goal.title} done`}
                              title={goal.status === "done" ? "Reopen goal" : "Mark done"}
                              className="-m-1 mt-0 flex size-7 shrink-0 items-center justify-center rounded-md hover:bg-raised/70"
                            >
                              <StatusIcon status={goal.status} size={14} reducedMotion={reducedMotion} />
                            </button>

                            <div className="min-w-0 flex-1 pt-0.5">
                              {isEditing ? (
                                <div className="space-y-1.5">
                                  <input
                                    autoFocus
                                    aria-label="Edit goal title"
                                    value={editTitle}
                                    onChange={(e) => setEditTitle(e.target.value)}
                                    onKeyDown={(e) => {
                                      if (e.key === "Enter") {
                                        e.preventDefault();
                                        void handlePatchGoal(goal, { title: editTitle.trim(), detail: editDetail.trim() }, `Updated ${editTitle.trim()}`);
                                        setEditingId(null);
                                      }
                                      if (e.key === "Escape") setEditingId(null);
                                    }}
                                    className="w-full rounded-md border border-accent/60 bg-inset px-2 py-1 text-[13px] font-semibold text-ink focus:outline-none"
                                  />
                                  <textarea
                                    rows={2}
                                    value={editDetail}
                                    onChange={(e) => setEditDetail(e.target.value)}
                                    onKeyDown={(e) => {
                                      if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                                        e.preventDefault();
                                        void handlePatchGoal(goal, { title: editTitle.trim(), detail: editDetail.trim() }, `Updated ${editTitle.trim()}`);
                                        setEditingId(null);
                                      }
                                      if (e.key === "Escape") setEditingId(null);
                                    }}
                                    placeholder="Details or acceptance criteria (optional)"
                                    className="w-full resize-y rounded-md border border-hairline/60 bg-inset px-2 py-1 text-[12px] text-ink focus:border-accent/60 focus:outline-none"
                                  />
                                  <div className="flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      disabled={!editTitle.trim()}
                                      onClick={() => {
                                        void handlePatchGoal(goal, { title: editTitle.trim(), detail: editDetail.trim() }, `Updated ${editTitle.trim()}`);
                                        setEditingId(null);
                                      }}
                                      className="rounded-md bg-accent px-2.5 py-1 text-[11.5px] font-semibold text-white disabled:opacity-40"
                                    >
                                      Save
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setEditingId(null)}
                                      className="rounded-md px-2 py-1 text-[11.5px] text-ink-secondary hover:bg-raised"
                                    >
                                      Cancel
                                    </button>
                                  </div>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setEditingId(goal.id);
                                    setEditTitle(goal.title);
                                    setEditDetail(goal.detail);
                                  }}
                                  title="Click to edit goal"
                                  className={cn(
                                    "w-full text-left text-[13px] font-semibold leading-snug hover:text-accent/90",
                                    goal.status === "done" ? "text-ink-secondary" : "text-ink",
                                  )}
                                >
                                  {goal.title}
                                </button>
                              )}
                            </div>

                            {group && (
                              <OwnerButton
                                owner={owner}
                                members={members}
                                group={group}
                                size={20}
                                goalTitle={goal.title}
                                onReassign={(botId) =>
                                  void handlePatchGoal(
                                    goal,
                                    { ownerBotId: botId },
                                    `Reassigned ${goal.title} to ${members.find((m) => m.id === botId)?.name ?? "Unassigned"}`,
                                  )
                                }
                              />
                            )}

                            <GoalOverflowMenu
                              goal={goal}
                              canAddSubGoal={goal.status !== "proposed" && goal.status !== "dropped"}
                              canMoveUp={index > 0}
                              canMoveDown={index < mainGoals.length - 1}
                              onEdit={() => {
                                setEditingId(goal.id);
                                setEditTitle(goal.title);
                                setEditDetail(goal.detail);
                              }}
                              onAddSubGoal={() => {
                                setExpanded((prev) => ({ ...prev, [goal.id]: true }));
                                setAddingSubFor(goal.id);
                                setSubTitle("");
                                setSubOwner(goal.ownerBotId ?? "");
                              }}
                              onAddNote={() => {
                                setExpanded((prev) => ({ ...prev, [goal.id]: true }));
                                setNoteForId(goal.id);
                                setNoteText("");
                                setNoteAttachments([]);
                              }}
                              onToggleDone={() => void handleToggleDone(goal)}
                              onMoveUp={() => void handleReorder(null, mainGoals, index, index - 1)}
                              onMoveDown={() => void handleReorder(null, mainGoals, index, index + 1)}
                              onDrop={() => void handlePatchGoal(goal, { status: "dropped" }, `Dropped ${goal.title}`)}
                              onReopen={() => void handlePatchGoal(goal, { status: "approved" }, `Reopened ${goal.title}`)}
                              onDelete={() => void handleDelete(goal)}
                            />
                          </div>

                          {/* Meta line */}
                          <div className="mt-1 flex flex-wrap items-center gap-1.5 pl-7 text-[11px]">
                            {showStatusPill && (
                              <span
                                className={cn(
                                  "rounded-full border px-2 py-0.5 text-[10.5px] font-medium",
                                  GOAL_STATUS_META[goal.status].pillClass,
                                )}
                              >
                                {goal.status === "in_review" && goal.reviewerBotId
                                  ? `Waiting for ${state.bots.find((b) => b.id === goal.reviewerBotId)?.name ?? "Buddy"}'s review`
                                  : GOAL_STATUS_META[goal.status].label}
                              </span>
                            )}
                            {activeSubs.length > 0 && (
                              <span className="font-mono text-[10.5px] text-ink-secondary">
                                {doneSubs}/{activeSubs.length} sub-goals
                              </span>
                            )}
                            {goal.notes.length > 0 && (
                              <span className="inline-flex items-center gap-1 text-ink-secondary">
                                <Paperclip size={10} aria-hidden="true" />
                                {goal.notes.length} {goal.notes.length === 1 ? "note" : "notes"}
                              </span>
                            )}
                            {goal.inputRequest?.answer && !goal.inputRequest.deliveredAt && (
                              <span className="text-accent">
                                Answer queued for {owner?.name ?? "Buddy"}
                              </span>
                            )}
                          </div>

                          {/* Open sub-goals hint after checking off parent */}
                          {openSubsHintFor === goal.id && (
                            <div className="mt-2 ml-7 flex items-center justify-between gap-2 rounded-lg border border-hairline/50 bg-inset px-2.5 py-1.5 text-[11.5px] text-ink-secondary">
                              <span>
                                {activeSubs.length - doneSubs} sub-goals still open
                              </span>
                              <button
                                type="button"
                                onClick={() => void handleMarkAllSubGoalsDone(goal.id)}
                                className="font-medium text-accent hover:underline"
                              >
                                Mark all done
                              </button>
                            </div>
                          )}

                          {/* Needs input inline card */}
                          {goal.status === "needs_input" && goal.inputRequest && (
                            <NeedsInputCard
                              goal={goal}
                              asker={members.find((m) => m.id === goal.inputRequest?.askedBy) ?? owner}
                              group={group}
                              onSubmitAnswer={handleSubmitAnswer}
                              onClearAnswer={handleClearAnswer}
                            />
                          )}

                          {/* Expanded detail, notes, sub-goals & work log */}
                          {open && (
                            <div className="mt-2.5 space-y-2">
                              {goal.detail && !isEditing && (
                                <p className="pl-7 whitespace-pre-wrap text-[12px] leading-relaxed text-ink-secondary">
                                  {goal.detail}
                                </p>
                              )}

                              {goal.notes.length > 0 && (
                                <div className="space-y-1 pl-7">
                                  {goal.notes.map((note) => (
                                    <div key={note.id} className="rounded-lg border border-hairline/40 bg-inset px-2.5 py-1.5 text-[11.5px] text-ink">
                                      <div className="text-[10.5px] font-medium text-ink-secondary">
                                        Note{owner ? ` for ${owner.name}` : ""}
                                      </div>
                                      {note.text && <p className="mt-0.5 whitespace-pre-wrap">{note.text}</p>}
                                      {note.attachments.length > 0 && (
                                        <div className="mt-1 flex flex-wrap gap-1">
                                          {note.attachments.map((att, idx) => (
                                            <span key={`${att.name}-${idx}`} className="inline-flex items-center gap-1 rounded bg-card px-1.5 py-0.5 text-[10.5px] text-ink-secondary">
                                              <Paperclip size={10} /> {att.name}
                                            </span>
                                          ))}
                                        </div>
                                      )}
                                    </div>
                                  ))}
                                </div>
                              )}

                              {noteForId === goal.id && (
                                <div className="ml-7 space-y-1.5 rounded-lg border border-hairline/60 bg-inset p-2">
                                  <textarea
                                    autoFocus
                                    rows={2}
                                    value={noteText}
                                    onChange={(e) => setNoteText(e.target.value)}
                                    onKeyDown={(e) => {
                                      if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                                        e.preventDefault();
                                        void handleAddNote(goal.id);
                                      }
                                      if (e.key === "Escape") setNoteForId(null);
                                    }}
                                    placeholder="Add context or instructions ahead of time…"
                                    className="w-full resize-y rounded-md border border-hairline/60 bg-card px-2 py-1.5 text-[12px] text-ink placeholder:text-ink-secondary focus:border-accent/60 focus:outline-none"
                                  />
                                  {noteAttachments.length > 0 && (
                                    <div className="flex flex-wrap gap-1">
                                      {noteAttachments.map((att, idx) => (
                                        <span key={`${att.name}-${idx}`} className="inline-flex items-center gap-1 rounded bg-card px-1.5 py-0.5 text-[10.5px] text-ink-secondary">
                                          <Paperclip size={10} /> {att.name}
                                          <button type="button" onClick={() => setNoteAttachments((p) => p.filter((_, i) => i !== idx))}>
                                            <X size={10} />
                                          </button>
                                        </span>
                                      ))}
                                    </div>
                                  )}
                                  <div className="flex items-center justify-between">
                                    <div>
                                      <input
                                        ref={noteFileRef}
                                        type="file"
                                        multiple
                                        className="hidden"
                                        onChange={async (e) => {
                                          const added = await readFilesAsAttachments(e.target.files);
                                          if (added.length) setNoteAttachments((p) => [...p, ...added]);
                                          e.target.value = "";
                                        }}
                                      />
                                      <button
                                        type="button"
                                        onClick={() => noteFileRef.current?.click()}
                                        className="inline-flex items-center gap-1 rounded px-1.5 py-1 text-[11px] text-ink-secondary hover:bg-raised hover:text-ink"
                                      >
                                        <Paperclip size={12} /> Attach
                                      </button>
                                    </div>
                                    <div className="flex items-center gap-1.5">
                                      <button type="button" onClick={() => setNoteForId(null)} className="rounded px-2 py-1 text-[11px] text-ink-secondary hover:bg-raised">
                                        Cancel
                                      </button>
                                      <button
                                        type="button"
                                        disabled={!noteText.trim() && noteAttachments.length === 0}
                                        onClick={() => void handleAddNote(goal.id)}
                                        className="rounded bg-accent px-2.5 py-1 text-[11px] font-semibold text-white disabled:opacity-40"
                                      >
                                        Save note
                                      </button>
                                    </div>
                                  </div>
                                </div>
                              )}

                              {/* Sub-goals tree */}
                              <div className="ml-3.5 mt-2 space-y-1 border-l border-hairline/50 pl-3">
                                {subs.length > 0 && (
                                  <ul className="space-y-1">
                                    {subs.map((sub, subIdx) => {
                                      const subOwnerBot = members.find((m) => m.id === sub.ownerBotId);
                                      const subEditing = editingId === sub.id;
                                      const showSubPill =
                                        sub.status === "in_progress" ||
                                        sub.status === "needs_input" ||
                                        sub.status === "blocked" ||
                                        sub.status === "in_review";

                                      return (
                                        <li
                                          key={sub.id}
                                          draggable={!subEditing}
                                          onDragStart={(e) => onDragStart(e, sub)}
                                          onDragOver={(e) => onDragOver(e, sub)}
                                          onDragLeave={() => setDropTargetId((cur) => (cur === sub.id ? null : cur))}
                                          onDrop={(e) => onDrop(e, sub, subs)}
                                          onDragEnd={() => {
                                            setDragState(null);
                                            setDropTargetId(null);
                                          }}
                                          onKeyDown={(e) => handleRowKeyDown(e, sub, subs, subIdx)}
                                          className={cn(
                                            "group/sub rounded-lg px-2 py-1.5 hover:bg-raised/50",
                                            sub.status === "dropped" && "opacity-70",
                                            dropTargetId === sub.id && "ring-2 ring-accent",
                                          )}
                                        >
                                          <div className="flex items-center gap-1.5">
                                            <span aria-hidden="true" className="cursor-grab text-ink-secondary/50 opacity-0 group-hover/sub:opacity-100">
                                              <GripVertical size={11} />
                                            </span>
                                            <button
                                              type="button"
                                              onClick={() => void handleToggleDone(sub)}
                                              aria-label={sub.status === "done" ? `Reopen ${sub.title}` : `Mark ${sub.title} done`}
                                              className="flex size-5 shrink-0 items-center justify-center rounded hover:bg-raised"
                                            >
                                              <StatusIcon status={sub.status} size={13} reducedMotion={reducedMotion} />
                                            </button>
                                            {subEditing ? (
                                              <input
                                                autoFocus
                                                aria-label="Edit sub-goal title"
                                                value={editTitle}
                                                onChange={(e) => setEditTitle(e.target.value)}
                                                onBlur={() => {
                                                  if (editTitle.trim()) {
                                                    void handlePatchGoal(sub, { title: editTitle.trim() }, `Updated ${editTitle.trim()}`);
                                                  }
                                                  setEditingId(null);
                                                }}
                                                onKeyDown={(e) => {
                                                  if (e.key === "Enter") {
                                                    e.preventDefault();
                                                    if (editTitle.trim()) {
                                                      void handlePatchGoal(sub, { title: editTitle.trim() }, `Updated ${editTitle.trim()}`);
                                                    }
                                                    setEditingId(null);
                                                  }
                                                  if (e.key === "Escape") setEditingId(null);
                                                }}
                                                className="min-w-0 flex-1 rounded border border-accent/60 bg-inset px-1.5 py-0.5 text-[12px] text-ink focus:outline-none"
                                              />
                                            ) : (
                                              <button
                                                type="button"
                                                onClick={() => {
                                                  setEditingId(sub.id);
                                                  setEditTitle(sub.title);
                                                  setEditDetail(sub.detail);
                                                }}
                                                className={cn(
                                                  "min-w-0 flex-1 truncate text-left text-[12px] hover:text-accent/90",
                                                  sub.status === "dropped"
                                                    ? "line-through text-ink-secondary"
                                                    : sub.status === "done"
                                                      ? "text-ink-secondary"
                                                      : "text-ink",
                                                )}
                                                title={`${sub.title} · Click to edit`}
                                              >
                                                {sub.title}
                                              </button>
                                            )}
                                            {showSubPill && (
                                              <span className={cn("shrink-0 rounded-full border px-1.5 py-0.5 text-[9.5px] font-medium", GOAL_STATUS_META[sub.status].pillClass)}>
                                                {sub.status === "in_review" && sub.reviewerBotId
                                                  ? `Waiting for ${state.bots.find((b) => b.id === sub.reviewerBotId)?.name ?? "Buddy"}'s review`
                                                  : GOAL_STATUS_META[sub.status].label}
                                              </span>
                                            )}
                                            {group && (
                                              <OwnerButton
                                                owner={subOwnerBot}
                                                members={members}
                                                group={group}
                                                size={18}
                                                goalTitle={sub.title}
                                                onReassign={(botId) =>
                                                  void handlePatchGoal(sub, { ownerBotId: botId })
                                                }
                                              />
                                            )}
                                            <GoalOverflowMenu
                                              goal={sub}
                                              canAddSubGoal={false}
                                              canMoveUp={subIdx > 0}
                                              canMoveDown={subIdx < subs.length - 1}
                                              onEdit={() => {
                                                setEditingId(sub.id);
                                                setEditTitle(sub.title);
                                                setEditDetail(sub.detail);
                                              }}
                                              onAddNote={() => {
                                                setNoteForId(sub.id);
                                                setNoteText("");
                                                setNoteAttachments([]);
                                              }}
                                              onToggleDone={() => void handleToggleDone(sub)}
                                              onMoveUp={() => void handleReorder(goal.id, subs, subIdx, subIdx - 1)}
                                              onMoveDown={() => void handleReorder(goal.id, subs, subIdx, subIdx + 1)}
                                              onDrop={() => void handlePatchGoal(sub, { status: "dropped" }, `Dropped ${sub.title}`)}
                                              onReopen={() => void handlePatchGoal(sub, { status: "approved" }, `Reopened ${sub.title}`)}
                                              onDelete={() => void handleDelete(sub)}
                                            />
                                          </div>
                                          {sub.status === "needs_input" && sub.inputRequest && (
                                            <NeedsInputCard
                                              goal={sub}
                                              asker={members.find((m) => m.id === sub.inputRequest?.askedBy) ?? subOwnerBot}
                                              group={group}
                                              onSubmitAnswer={handleSubmitAnswer}
                                              onClearAnswer={handleClearAnswer}
                                            />
                                          )}
                                          <GoalWorkLog
                                            entries={scopeMessages.filter((m) => m.kind === "activity" && m.goalId === sub.id && m.tool)}
                                            open={Boolean(workLogOpen[sub.id])}
                                            onToggle={() => setWorkLogOpen((prev) => ({ ...prev, [sub.id]: !prev[sub.id] }))}
                                            onViewAllActivity={() => setTab("activity")}
                                            indentClass="pl-6 pt-1"
                                          />
                                        </li>
                                      );
                                    })}
                                  </ul>
                                )}

                                {addingSubFor === goal.id ? (
                                  <div className="flex items-center gap-1.5 pt-1">
                                    <input
                                      autoFocus
                                      value={subTitle}
                                      onChange={(e) => setSubTitle(e.target.value)}
                                      onKeyDown={(e) => {
                                        if (e.key === "Enter" && subTitle.trim()) {
                                          e.preventDefault();
                                          void handleCreateGoal(goal.id, subTitle, "", subOwner || null).then(() => {
                                            setSubTitle("");
                                            setAddingSubFor(null);
                                          });
                                        }
                                        if (e.key === "Escape") setAddingSubFor(null);
                                      }}
                                      placeholder="Sub-goal title…"
                                      className="min-w-0 flex-1 rounded-md border border-hairline/60 bg-inset px-2 py-1 text-[12px] text-ink placeholder:text-ink-secondary focus:border-accent/60 focus:outline-none"
                                    />
                                    {isRoom && (
                                      <select
                                        value={subOwner}
                                        onChange={(e) => setSubOwner(e.target.value)}
                                        aria-label="Sub-goal owner"
                                        className="rounded-md border border-hairline/60 bg-inset px-1.5 py-1 text-[11px] text-ink"
                                      >
                                        <option value="">Any</option>
                                        {members.map((m) => (
                                          <option key={m.id} value={m.id}>{m.name}</option>
                                        ))}
                                      </select>
                                    )}
                                    <button
                                      type="button"
                                      disabled={!subTitle.trim()}
                                      onClick={() =>
                                        void handleCreateGoal(goal.id, subTitle, "", subOwner || null).then(() => {
                                          setSubTitle("");
                                          setAddingSubFor(null);
                                        })
                                      }
                                      className="rounded-md bg-accent px-2 py-1 text-[11px] font-semibold text-white disabled:opacity-40"
                                    >
                                      Add
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setAddingSubFor(null)}
                                      className="rounded-md px-1.5 py-1 text-[11px] text-ink-secondary hover:bg-raised"
                                    >
                                      Cancel
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setAddingSubFor(goal.id);
                                      setSubTitle("");
                                      setSubOwner(goal.ownerBotId ?? "");
                                    }}
                                    className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-[11.5px] text-ink-secondary hover:bg-raised/60 hover:text-ink"
                                  >
                                    <Plus size={12} aria-hidden="true" />
                                    Add sub-goal
                                  </button>
                                )}
                              </div>

                              {/* Per-goal collapsible Work log */}
                              <GoalWorkLog
                                entries={goalWorkEntries}
                                open={Boolean(workLogOpen[goal.id])}
                                onToggle={() => setWorkLogOpen((prev) => ({ ...prev, [goal.id]: !prev[goal.id] }))}
                                onViewAllActivity={() => setTab("activity")}
                              />
                            </div>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}

                {/* Inline Add Main Goal form */}
                {addingMain && (
                  <div className="space-y-2 rounded-xl border border-accent/40 bg-card p-3">
                    <input
                      autoFocus
                      value={newTitle}
                      onChange={(e) => setNewTitle(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && newTitle.trim()) {
                          e.preventDefault();
                          void handleCreateGoal(null, newTitle, newDetail, newOwner || null).then(() => {
                            setNewTitle("");
                            setNewDetail("");
                            setNewOwner("");
                            setAddingMain(false);
                          });
                        }
                        if (e.key === "Escape") setAddingMain(false);
                      }}
                      placeholder="Goal title"
                      aria-label="Goal title"
                      className="w-full rounded-lg border border-hairline/60 bg-inset px-2.5 py-1.5 text-[13px] text-ink placeholder:text-ink-secondary focus:border-accent/60 focus:outline-none"
                    />
                    <textarea
                      rows={2}
                      value={newDetail}
                      onChange={(e) => setNewDetail(e.target.value)}
                      placeholder="Details or acceptance criteria (optional)"
                      aria-label="Goal details"
                      className="w-full resize-y rounded-lg border border-hairline/60 bg-inset px-2.5 py-1.5 text-[12px] text-ink placeholder:text-ink-secondary focus:border-accent/60 focus:outline-none"
                    />
                    <div className="flex items-center justify-between gap-2">
                      {isRoom ? (
                        <select
                          value={newOwner}
                          onChange={(e) => setNewOwner(e.target.value)}
                          aria-label="Goal owner"
                          className="rounded-lg border border-hairline/60 bg-inset px-2 py-1 text-[12px] text-ink"
                        >
                          <option value="">Unassigned</option>
                          {members.map((m) => (
                            <option key={m.id} value={m.id}>{m.name}</option>
                          ))}
                        </select>
                      ) : <span />}
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setAddingMain(false)}
                          className="rounded-lg px-2.5 py-1 text-[12px] text-ink-secondary hover:bg-raised"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={!newTitle.trim()}
                          onClick={() =>
                            void handleCreateGoal(null, newTitle, newDetail, newOwner || null).then(() => {
                              setNewTitle("");
                              setNewDetail("");
                              setNewOwner("");
                              setAddingMain(false);
                            })
                          }
                          className="rounded-lg bg-accent px-3 py-1 text-[12px] font-semibold text-white hover:brightness-110 disabled:opacity-40"
                        >
                          Add goal
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {/* Collapsed Dropped disclosure */}
                {droppedMainGoals.length > 0 && (
                  <div className="pt-1">
                    <button
                      type="button"
                      aria-expanded={droppedOpen}
                      onClick={() => setDroppedOpen((v) => !v)}
                      className="flex w-full items-center gap-1.5 rounded-lg px-2 py-1.5 text-[11.5px] font-medium text-ink-secondary hover:bg-raised/50 hover:text-ink"
                    >
                      {droppedOpen ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                      <span>Dropped ({droppedMainGoals.length})</span>
                    </button>
                    {droppedOpen && (
                      <ul className="mt-1.5 space-y-1.5">
                        {droppedMainGoals.map((goal) => (
                          <li
                            key={goal.id}
                            className="flex items-center gap-2 rounded-xl border border-hairline/40 bg-card/60 px-3 py-2 opacity-75"
                          >
                            <MinusCircle size={13} className="shrink-0 text-ink-secondary" aria-hidden="true" />
                            <span className="min-w-0 flex-1 truncate text-[12.5px] line-through text-ink-secondary">
                              {goal.title}
                            </span>
                            <button
                              type="button"
                              aria-label={`Reopen ${goal.title}`}
                              title="Reopen goal"
                              onClick={() => void handlePatchGoal(goal, { status: "approved" }, `Reopened ${goal.title}`)}
                              className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium text-ink-secondary hover:bg-raised hover:text-ink"
                            >
                              <RotateCcw size={11} /> Reopen
                            </button>
                            <button
                              type="button"
                              aria-label={`Delete ${goal.title}`}
                              title="Delete"
                              onClick={() => void handleDelete(goal)}
                              className="flex size-6 items-center justify-center rounded-md text-ink-secondary hover:bg-danger/10 hover:text-danger"
                            >
                              <Trash2 size={12} />
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </>
            )}
          </>
        ) : (
          <div className="space-y-2">
            {orderedMembers.length > 0 ? (
              orderedMembers.map((bot) => <AgentActivityCard key={bot.id} bot={bot} group={group} now={now} />)
            ) : (
              <div className="flex flex-col items-center justify-center px-5 py-12 text-center text-[12px] leading-5 text-ink-secondary">
                <Circle size={20} className="mb-3 text-ink-secondary/60" />
                Agent turns and tools will appear here.
              </div>
            )}
          </div>
        )}
      </div>

      {/* Ephemeral 8s Undo Delete Toast */}
      {undoToast && (
        <div
          role="status"
          className="mx-3 mb-3 flex items-center justify-between gap-2 rounded-xl border border-hairline/60 bg-card px-3 py-2 text-[12px] text-ink shadow-lg"
        >
          <span className="min-w-0 flex-1 truncate">Deleted “{undoToast.title}”</span>
          <button
            type="button"
            onClick={() => void handleUndoDelete()}
            className="shrink-0 font-semibold text-accent hover:underline"
          >
            Undo
          </button>
        </div>
      )}
    </aside>
  );
}

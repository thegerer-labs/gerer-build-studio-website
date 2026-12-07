import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Check, MapPin, MessageSquare, MessageSquarePlus, Pencil, Play, Plus, Reply, RotateCcw, Send, SquareDashed, TextQuote, Trash2, X } from "lucide-react";
import { cn } from "@/lib/cn";
import { formatShortcut } from "@/lib/shortcuts";
import type { DrawerLayout } from "@/lib/previewAnnotations";
import { ANNOTATION_CHROME_ATTR } from "@/lib/previewAnnotationsDom";
import { formatMediaTime, type PreviewComment, type PreviewCommentReply } from "@/lib/previewCommentsStore";
import { useOptionalStore } from "@/state/store";
import { MausAvatar } from "../Avatar";
import { anchorLocationLabel } from "./CommentPopover";

export type CommentFilter = "open" | "resolved";

function relativeTime(at: number, now = Date.now()): string {
  const s = Math.max(0, Math.round((now - at) / 1000));
  if (s < 60) return "now";
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  return `${Math.floor(s / 86400)}d`;
}

/**
 * "by <Buddy>" with that Buddy's avatar for comments and replies written
 * through the Buddy comment tools. The user's own comments show no byline.
 */
function BuddyByline({ item, className }: { item: Pick<PreviewComment | PreviewCommentReply, "author" | "authorKind" | "authorBotId">; className?: string }) {
  const store = useOptionalStore();
  if (item.authorKind !== "buddy") return null;
  const bot = item.authorBotId ? store?.state.bots.find((b) => b.id === item.authorBotId) : undefined;
  const name = bot?.name || item.author || "Buddy";
  return (
    <span data-testid="comment-buddy-author" className={cn("inline-flex min-w-0 items-center gap-1 font-medium text-accent", className)}>
      {bot ? <MausAvatar color={bot.color} size={14} animated={false} trackPointer={false} label={name} /> : null}
      <span className="truncate">{name}</span>
    </span>
  );
}

const ANCHOR_ICON = { text: TextQuote, area: SquareDashed, pin: MapPin, general: MessageSquare } as const;

export interface CommentsDrawerProps {
  layout: DrawerLayout;
  comments: PreviewComment[];
  numbers: Map<string, number>;
  filter: CommentFilter;
  onFilterChange: (filter: CommentFilter) => void;
  hoveredId: string | null;
  activeId: string | null;
  onHover: (id: string | null) => void;
  onActivate: (id: string) => void;
  onClose: () => void;
  onEdit: (id: string, body: string) => Promise<unknown>;
  onSetStatus: (id: string, status: "open" | "resolved") => void;
  onDelete: (id: string) => void;
  onAddGeneral: (body: string) => Promise<unknown>;
  /** Adds the user's reply under a comment. */
  onReply?: (id: string, body: string) => Promise<unknown>;
  /** Audio/video: jump the player to a comment's time. */
  onSeek?: (time: number) => void;
  onSend?: (ids?: string[]) => void;
  recipientName?: string;
  error?: string;
  /** A Buddy comment that just arrived: its card pulses once. */
  pulseId?: string | null;
  /**
   * Picked open comments. The shell owns this so its Escape chain can clear it
   * wherever focus is in the Preview; the drawer only ever shows open ones.
   */
  selectedIds?: ReadonlySet<string>;
  onSelectedIdsChange?: (ids: Set<string>) => void;
}

/** Drawer-local multi-select (open comments only), passed down to each card. */
interface SelectionProps {
  selected: ReadonlySet<string>;
  selecting: boolean;
  onToggleSelect: (id: string, event: { shiftKey: boolean }) => void;
}

const EMPTY_SELECTION: ReadonlySet<string> = new Set();

export function CommentsDrawer(props: CommentsDrawerProps) {
  const { layout, comments, numbers, filter, onFilterChange, activeId, onClose, onSend, recipientName } = props;
  const open = comments.filter((c) => c.status === "open");
  const resolved = comments.filter((c) => c.status === "resolved");
  const shown = (filter === "open" ? open : resolved).slice().sort((a, b) => (numbers.get(a.id) ?? 0) - (numbers.get(b.id) ?? 0));
  const listRef = useRef<HTMLDivElement>(null);
  const [addingGeneral, setAddingGeneral] = useState(false);

  // ── Multi-select: checkbox, ⌘/Ctrl-click to toggle, Shift-click for a range ──
  // Ids come pre-filtered by the shell (Open tab, open comments only).
  const selected = props.selectedIds ?? EMPTY_SELECTION;
  const setSelected = (next: Set<string>) => props.onSelectedIdsChange?.(next);
  const rangeAnchorRef = useRef<string | null>(null);
  useEffect(() => {
    if (!selected.size) rangeAnchorRef.current = null;
  }, [selected.size]);
  const clearSelection = () => {
    setSelected(new Set());
    rangeAnchorRef.current = null;
  };
  const toggleSelect = (id: string, event: { shiftKey: boolean }) => {
    const order = shown.map((c) => c.id);
    const anchor = rangeAnchorRef.current;
    const next = new Set(selected);
    if (event.shiftKey && anchor && order.includes(anchor) && order.includes(id)) {
      const [from, to] = [order.indexOf(anchor), order.indexOf(id)].sort((a, b) => a - b);
      for (const rangeId of order.slice(from, to + 1)) next.add(rangeId);
    } else if (next.has(id)) {
      next.delete(id);
    } else {
      next.add(id);
    }
    setSelected(next);
    if (!event.shiftKey) rangeAnchorRef.current = id;
  };
  const sendSelected = () => {
    if (!onSend || !selected.size) return;
    onSend(shown.filter((c) => selected.has(c.id)).map((c) => c.id));
    clearSelection();
  };
  const selection: SelectionProps = { selected, selecting: selected.size > 0, onToggleSelect: toggleSelect };
  const canPick = Boolean(props.onSelectedIdsChange);

  useEffect(() => {
    if (!activeId) return;
    listRef.current?.querySelector(`[data-comment-id="${CSS.escape(activeId)}"]`)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [activeId]);

  const tab = (id: CommentFilter, label: string) => (
    <button
      type="button"
      role="tab"
      aria-selected={filter === id}
      onClick={() => onFilterChange(id)}
      className={cn(
        "rounded-md px-2 py-0.5 text-[11.5px] transition-colors",
        filter === id ? "bg-raised font-medium text-ink shadow-xs" : "text-ink-secondary hover:text-ink",
      )}
    >
      {label}
    </button>
  );

  return (
    <aside
      {...{ [ANNOTATION_CHROME_ATTR]: "" }}
      aria-label="Comments"
      data-testid="comments-drawer"
      className={cn(
        "flex flex-col bg-panel",
        layout === "docked" && "w-[300px] shrink-0 border-l border-hairline/60",
        layout === "slide-over" && "animate-panel-in absolute inset-y-0 right-0 z-[25] w-[min(300px,88%)] border-l border-hairline/70 shadow-2xl",
        layout === "full" && "absolute inset-0 z-[25]",
      )}
    >
      <div className="flex h-10 shrink-0 items-center justify-between border-b border-hairline/50 px-2.5">
        <div className="flex items-center gap-1">
          {layout === "full" && (
            <button type="button" onClick={onClose} aria-label="Back to document" className="flex h-7 w-7 items-center justify-center rounded-md text-ink-secondary hover:bg-raised-hover hover:text-ink">
              <ArrowLeft className="h-3.5 w-3.5" />
            </button>
          )}
          <div role="tablist" aria-label="Comment filter" className="inline-flex items-center rounded-lg border border-hairline/50 bg-inset p-0.5">
            {tab("open", `Open (${open.length})`)}
            {tab("resolved", `Resolved (${resolved.length})`)}
          </div>
        </div>
        <button type="button" onClick={onClose} aria-label="Close comments" className="flex h-7 w-7 items-center justify-center rounded-md text-ink-secondary hover:bg-raised-hover hover:text-ink">
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <div ref={listRef} className="min-h-0 flex-1 space-y-2 overflow-y-auto p-2.5">
        {filter === "open" && (
          addingGeneral ? (
            <InlineEditor
              placeholder="A note about the whole document…"
              submitLabel="Comment"
              onCancel={() => setAddingGeneral(false)}
              onSubmit={async (body) => {
                await props.onAddGeneral(body);
                setAddingGeneral(false);
              }}
            />
          ) : (
            <button
              type="button"
              onClick={() => setAddingGeneral(true)}
              className="inline-flex h-7 w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-hairline/70 text-[11.5px] text-ink-secondary hover:bg-raised-hover hover:text-ink"
            >
              <Plus className="h-3.5 w-3.5" />
              General comment
            </button>
          )
        )}
        {props.error && <p role="alert" className="text-[11px] text-danger">{props.error}</p>}
        {shown.length === 0 ? (
          <div className="flex flex-col items-center gap-2 px-3 py-8 text-center">
            <MessageSquarePlus className="h-6 w-6 text-ink-secondary/60" />
            <p className="text-[12px] leading-relaxed text-ink-secondary">
              {filter === "open"
                ? "No open comments yet. Highlight text, draw a box, or drop a pin to leave feedback for your Buddy."
                : "No resolved comments."}
            </p>
          </div>
        ) : (
          shown.map((comment) => <CommentCard key={comment.id} comment={comment} {...props} {...selection} canPick={canPick} />)
        )}
      </div>

      {open.length > 0 && onSend && (
        <div className="shrink-0 border-t border-hairline/50 bg-panel p-2.5">
          {filter === "open" && selected.size > 0 ? (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                data-testid="comments-send-selected"
                onClick={sendSelected}
                className="flex h-8 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-lg bg-accent px-2 text-[12px] font-medium text-white hover:brightness-110"
              >
                <Send className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">Send {selected.size} to {recipientName || "Buddy"}</span>
              </button>
              <button
                type="button"
                onClick={clearSelection}
                title="Clear selection (Esc)"
                className="h-8 shrink-0 rounded-lg px-2.5 text-[12px] text-ink-secondary hover:bg-raised-hover hover:text-ink"
              >
                Clear
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => onSend()}
              title={`Send all open comments (${formatShortcut({ mod: true, shift: true, key: "Enter" })}) · ⌘/Ctrl-click cards to pick some`}
              className="flex h-8 w-full items-center justify-center gap-1.5 rounded-lg bg-accent px-2 text-[12px] font-medium text-white hover:brightness-110"
            >
              <Send className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">Send all open ({open.length}) to {recipientName || "Buddy"}</span>
            </button>
          )}
        </div>
      )}
    </aside>
  );
}

function CommentCard({
  comment,
  numbers,
  hoveredId,
  activeId,
  onHover,
  onActivate,
  onEdit,
  onSetStatus,
  onDelete,
  onSend,
  onReply,
  onSeek,
  recipientName,
  pulseId,
  selected,
  selecting,
  onToggleSelect,
  canPick,
}: CommentsDrawerProps & SelectionProps & { comment: PreviewComment; canPick: boolean }) {
  const [editing, setEditing] = useState(false);
  const [replying, setReplying] = useState(false);
  const time = "time" in comment.anchor ? comment.anchor.time : undefined;
  const Icon = ANCHOR_ICON[comment.anchor.kind];
  const location = anchorLocationLabel(comment.anchor);
  const lit = hoveredId === comment.id || activeId === comment.id;
  const isOpen = comment.status === "open";
  const isSelected = selected.has(comment.id);
  const canSelect = canPick && isOpen && Boolean(onSend);
  const number = numbers.get(comment.id);
  const iconButton = "flex h-6 w-6 items-center justify-center rounded-md text-ink-secondary hover:bg-raised-hover hover:text-ink";

  return (
    <div
      data-comment-id={comment.id}
      role="button"
      tabIndex={0}
      onMouseEnter={() => onHover(comment.id)}
      onMouseLeave={() => onHover(null)}
      aria-pressed={canSelect ? isSelected : undefined}
      onClick={(e) => {
        if (editing) return;
        if (canSelect && (e.metaKey || e.ctrlKey || (e.shiftKey && selecting))) {
          e.preventDefault();
          onToggleSelect(comment.id, { shiftKey: e.shiftKey });
          return;
        }
        onActivate(comment.id);
      }}
      onKeyDown={(e) => {
        if (!editing && (e.key === "Enter" || e.key === " ") && e.target === e.currentTarget) {
          e.preventDefault();
          onActivate(comment.id);
        }
      }}
      className={cn(
        "group cursor-pointer rounded-lg border p-2.5 transition-colors",
        isSelected
          ? "border-accent/70 bg-accent/[0.07] ring-1 ring-accent/40"
          : lit ? "border-[var(--color-annotation-border)] bg-raised/70" : "border-hairline/55 bg-card/70",
        !isOpen && "opacity-80",
        pulseId === comment.id && "gbs-annotation-pulse",
      )}
    >
      <div className="flex items-center gap-1.5 text-[10.5px] text-ink-secondary">
        {canSelect && (
          <button
            type="button"
            role="checkbox"
            aria-checked={isSelected}
            aria-label={`Select comment #${number}`}
            title="Select (⌘/Ctrl-click a card, Shift-click for a range)"
            data-testid="comment-select"
            onClick={(e) => { e.stopPropagation(); onToggleSelect(comment.id, { shiftKey: e.shiftKey }); }}
            className={cn(
              "-ml-0.5 flex h-[18px] shrink-0 items-center justify-center overflow-hidden rounded transition-[width,opacity] duration-150",
              selecting ? "w-[18px] opacity-100" : "w-0 opacity-0 group-hover:w-[18px] group-hover:opacity-100 group-focus-within:w-[18px] group-focus-within:opacity-100",
            )}
          >
            <span
              className={cn(
                "flex h-3.5 w-3.5 items-center justify-center rounded-[4px] border transition-colors",
                isSelected ? "border-accent bg-accent text-white" : "border-ink-secondary/50 bg-inset hover:border-ink-secondary",
              )}
            >
              {isSelected && <Check className="h-2.5 w-2.5" strokeWidth={3} />}
            </span>
          </button>
        )}
        <span
          className={cn(
            "flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1 text-[10.5px] font-bold tabular-nums",
            isOpen ? "bg-[var(--color-annotation)] text-[var(--color-annotation-ink)]" : "border border-dashed border-ink-secondary/40 bg-ink-secondary/10 text-ink-secondary",
          )}
        >
          {number}
        </span>
        <Icon className="h-3 w-3 shrink-0" />
        <BuddyByline item={comment} className="shrink-0 max-w-[45%]" />
        <span className="min-w-0 truncate">{location ?? (comment.anchor.kind === "area" ? "Area" : comment.anchor.kind === "pin" ? "Pin" : comment.anchor.kind === "general" ? "Whole document" : "Text")}</span>
        <span className="shrink-0">· {relativeTime(comment.createdAt)}</span>
        <span className="ml-auto flex shrink-0 items-center opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100">
          <button type="button" aria-label="Edit comment" title="Edit" className={iconButton} onClick={(e) => { e.stopPropagation(); setEditing(true); }}>
            <Pencil className="h-3 w-3" />
          </button>
          {isOpen ? (
            <button type="button" aria-label="Resolve comment" title="Resolve" className={iconButton} onClick={(e) => { e.stopPropagation(); onSetStatus(comment.id, "resolved"); }}>
              <Check className="h-3 w-3" />
            </button>
          ) : (
            <button type="button" aria-label="Reopen comment" title="Reopen" className={iconButton} onClick={(e) => { e.stopPropagation(); onSetStatus(comment.id, "open"); }}>
              <RotateCcw className="h-3 w-3" />
            </button>
          )}
          <button type="button" aria-label="Delete comment" title="Delete" className={cn(iconButton, "hover:text-danger")} onClick={(e) => { e.stopPropagation(); onDelete(comment.id); }}>
            <Trash2 className="h-3 w-3" />
          </button>
        </span>
      </div>

      {comment.anchor.kind === "text" && (
        <p className="my-1.5 line-clamp-2 border-l-2 border-[var(--color-annotation)] pl-2 text-[11.5px] italic text-ink-secondary">{comment.anchor.quote}</p>
      )}
      {time !== undefined && (
        <button
          type="button"
          data-gbs-control="comment-time"
          title={onSeek ? "Play from here" : undefined}
          disabled={!onSeek}
          onClick={(e) => { e.stopPropagation(); onSeek?.(time); }}
          className="my-1.5 mr-1 inline-flex items-center gap-1 rounded bg-[var(--color-annotation-fill)] px-1.5 py-0.5 font-mono text-[10.5px] tabular-nums font-medium text-[var(--color-annotation-text)] hover:bg-[var(--color-annotation-fill-active)] disabled:cursor-default"
        >
          <Play className="h-2.5 w-2.5" />
          {formatMediaTime(time)}
        </button>
      )}
      {(comment.anchor.kind === "area" || comment.anchor.kind === "pin") && (
        <span className="my-1.5 inline-flex items-center gap-1 rounded bg-inset px-1.5 py-0.5 text-[10.5px] text-ink-secondary">
          {comment.anchor.kind === "area"
            ? `Area · ${Math.round(comment.anchor.width * 100)}% × ${Math.round(comment.anchor.height * 100)}%`
            : `Pin · ${Math.round(comment.anchor.x * 100)}%, ${Math.round(comment.anchor.y * 100)}%`}
        </span>
      )}

      {editing ? (
        <InlineEditor
          initial={comment.body}
          submitLabel="Save"
          onCancel={() => setEditing(false)}
          onSubmit={async (body) => {
            await onEdit(comment.id, body);
            setEditing(false);
          }}
        />
      ) : (
        <p className="whitespace-pre-wrap text-[12.5px] leading-relaxed text-ink">{comment.body}</p>
      )}

      {comment.replies?.length ? (
        <ul aria-label="Replies" className="mt-2 space-y-1.5 border-l-2 border-hairline/60 pl-2">
          {comment.replies.map((reply) => (
            <li key={reply.id} className="text-[12px] leading-relaxed text-ink">
              <div className="flex items-center gap-1 text-[10.5px] text-ink-secondary">
                {reply.authorKind === "buddy" ? <BuddyByline item={reply} /> : <span className="font-medium">{reply.author || "You"}</span>}
                <span className="shrink-0">· {relativeTime(reply.createdAt)}</span>
              </div>
              <p className="whitespace-pre-wrap">{reply.body}</p>
            </li>
          ))}
        </ul>
      ) : null}

      {replying && onReply && (
        <InlineEditor
          placeholder="Reply…"
          submitLabel="Reply"
          onCancel={() => setReplying(false)}
          onSubmit={async (body) => {
            await onReply(comment.id, body);
            setReplying(false);
          }}
        />
      )}

      {isOpen && !editing && !replying && (
        <div className="mt-2 flex items-center justify-between border-t border-hairline/35 pt-1.5">
          {onReply && (
            <button
              type="button"
              data-gbs-control="comment-reply"
              onClick={(e) => { e.stopPropagation(); setReplying(true); }}
              className="inline-flex h-6 items-center gap-1 rounded-md px-1.5 text-[11px] text-ink-secondary hover:bg-raised-hover hover:text-ink"
            >
              <Reply className="h-3 w-3" />
              Reply
            </button>
          )}
          {onSend ? (
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); onSend([comment.id]); }}
              className="inline-flex h-6 items-center gap-1 rounded-md px-1.5 text-[11px] font-medium text-accent hover:bg-accent/12"
            >
              <Send className="h-3 w-3" />
              <span className="max-w-[110px] truncate">Send to {recipientName || "Buddy"}</span>
            </button>
          ) : <span />}
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); onSetStatus(comment.id, "resolved"); }}
            className="inline-flex h-6 items-center gap-1 rounded-md px-1.5 text-[11px] text-ink-secondary hover:bg-success/15 hover:text-success"
          >
            <Check className="h-3 w-3" />
            Resolve
          </button>
        </div>
      )}
    </div>
  );
}

/** Card edit / general comment composer. Escape is handled by the shell's chain via data-inline-edit. */
function InlineEditor({
  initial = "",
  placeholder,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  initial?: string;
  placeholder?: string;
  submitLabel: string;
  onSubmit: (body: string) => Promise<void>;
  onCancel: () => void;
}) {
  const [body, setBody] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const submit = async () => {
    if (!body.trim() || busy) return;
    setBusy(true);
    setError("");
    try {
      await onSubmit(body.trim());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save the comment.");
      setBusy(false);
    }
  };
  return (
    <div data-inline-edit="" className="mt-1.5" onClick={(e) => e.stopPropagation()}>
      <textarea
        autoFocus
        rows={2}
        value={body}
        placeholder={placeholder}
        aria-label="Comment"
        onChange={(e) => setBody(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
            e.preventDefault();
            e.stopPropagation();
            void submit();
          } else if (e.key === "Escape") {
            // First step of the Escape chain: cancel the edit only.
            e.preventDefault();
            e.stopPropagation();
            onCancel();
          }
        }}
        className="max-h-[120px] w-full resize-none rounded-lg border border-hairline/60 bg-inset px-2.5 py-1.5 text-[12.5px] text-ink placeholder:text-ink-secondary/70 focus:border-accent focus:outline-none"
      />
      {error && <p role="alert" className="text-[11px] text-danger">{error}</p>}
      <div className="mt-1 flex justify-end gap-1">
        <button type="button" onClick={onCancel} className="h-[26px] rounded-md px-2 text-[11.5px] text-ink-secondary hover:bg-raised-hover hover:text-ink">
          Cancel
        </button>
        <button type="button" disabled={!body.trim() || busy} onClick={() => void submit()} className="h-[26px] rounded-md bg-accent px-2.5 text-[11.5px] font-medium text-white hover:brightness-110 disabled:opacity-40">
          {busy ? "Saving…" : submitLabel}
        </button>
      </div>
    </div>
  );
}

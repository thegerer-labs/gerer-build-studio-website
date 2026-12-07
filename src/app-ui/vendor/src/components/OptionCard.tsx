import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronRight,
  Clock3,
  Coins,
  Info,
  ShieldCheck,
  X,
} from "lucide-react";
import { api, usePermissionAutoApprove, useStore, type Message } from "@/state/store";
import type { DefaultAlwaysAllowScope, PermissionGrantScope, PermissionRisk } from "../../server/permission-types";
import { cn } from "@/lib/cn";

const LETTERS = ["A", "B", "C", "D", "E", "F"];
const COST_CLAUSE_RE = /\s+(Uses\s+[^.?!]+credits?\.?|This charges your card\.?|This can spend workspace credits\.?)\s*$/i;

function collapsedLabel(subtitle: string, title: string): string {
  const firstLine = (subtitle || title).split("\n")[0]?.trim() ?? "";
  return firstLine
    .replace(COST_CLAUSE_RE, "")
    .replace(/\s+This can't be undone\.?\s*$/i, "")
    .replace(/\s+The old file can't be recovered\.?\s*$/i, "")
    .replace(/\?+$/, "")
    .trim() || title;
}

function scopeShortLabel(scope: DefaultAlwaysAllowScope): string {
  if (scope === "room") return "This room";
  if (scope === "global") return "Everywhere";
  return "This chat";
}

function scopeCollapsedPhrase(scope?: PermissionGrantScope): string {
  if (!scope || scope.kind === "chat") return "in this chat";
  if (scope.kind === "room") return "in this room";
  if (scope.kind === "session") return "for this session";
  return "everywhere";
}

function riskDisplay(risk?: PermissionRisk): string {
  if (risk === "spending") return "Spending";
  if (risk === "destructive") return "Deleting";
  return "Everyday";
}

function CompactApprovalCard({
  botId,
  threadId,
  message,
}: {
  botId: string;
  threadId?: string;
  message: Message;
}) {
  const { state, dispatch } = useStore();
  const { countdown, cancel } = usePermissionAutoApprove();
  const card = message.card!;
  const timerKey = `${threadId ?? botId}:${message.id}`;
  const timer = countdown[timerKey];

  const room = threadId ? state.groups.find((g) => g.threadId === threadId) : undefined;
  const inRoom = Boolean(room);
  const configuredDefault = state.permissions.defaults.defaultAlwaysAllowScope;
  const initialScope: DefaultAlwaysAllowScope =
    configuredDefault === "room" && !inRoom ? "chat" : configuredDefault;

  const [selectedScope, setSelectedScope] = useState<DefaultAlwaysAllowScope>(initialScope);
  const [scopeMenuOpen, setScopeMenuOpen] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [undoSeconds, setUndoSeconds] = useState<number>(0);
  const [undoneNote, setUndoneNote] = useState<string | null>(null);
  const [undoing, setUndoing] = useState(false);
  const [clickedScope, setClickedScope] = useState<PermissionGrantScope | undefined>(undefined);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setSelectedScope(configuredDefault === "room" && !inRoom ? "chat" : configuredDefault);
  }, [configuredDefault, inRoom]);

  useEffect(() => {
    if (!scopeMenuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setScopeMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setScopeMenuOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [scopeMenuOpen]);

  // 5-second Undo countdown for "Always allow" grants
  useEffect(() => {
    if (undoSeconds <= 0) return;
    const id = window.setTimeout(() => setUndoSeconds((s) => Math.max(0, s - 1)), 1000);
    return () => window.clearTimeout(id);
  }, [undoSeconds]);

  const firstLine = (card.subtitle || card.title).split("\n")[0]?.trim() || card.title;
  const label = collapsedLabel(card.subtitle, card.title);
  const risk = card.risk ?? "everyday";
  // Z #3: Strip duplicated cost clause from the headline when the "Uses credits" pill is shown (full text stays in Details).
  const headline = risk === "spending" ? firstLine.replace(COST_CLAUSE_RE, "").trim() || firstLine : firstLine;
  const batchCount = card.batchCount ?? 1;
  const canAlwaysAllow = card.options.includes("Always allow");

  const selectedAnswer = card.answered
    ? card.options.find((opt) => opt.toLowerCase() === card.answered?.toLowerCase()) ?? card.answered
    : undefined;

  const decide = (answer: "Allow" | "Deny" | "Always allow", scope?: DefaultAlwaysAllowScope) => {
    if (card.answered || card.dismissed || timer?.firing) return;
    cancel(timerKey);
    setScopeMenuOpen(false);
    if (answer === "Always allow") {
      const chosen = scope ?? selectedScope;
      setSelectedScope(chosen);
      setClickedScope(
        chosen === "room" && room
          ? { kind: "room", groupId: room.id }
          : chosen === "global"
            ? { kind: "global" }
            : { kind: "chat", threadId: threadId ?? botId },
      );
      setUndoSeconds(5);
    }
    dispatch({
      type: "answerCard",
      botId,
      threadId,
      messageId: message.id,
      answer,
      ...(answer === "Always allow" ? { scope: scope ?? selectedScope } : {}),
    });
  };

  const handleUndo = async () => {
    const grantId = card.grantId;
    if (!grantId || undoing) return;
    setUndoing(true);
    try {
      await api(`/api/permissions/grants/${encodeURIComponent(grantId)}`, { method: "DELETE" });
      setUndoSeconds(0);
      setUndoneNote("Undone. You'll be asked again.");
    } catch {
      setUndoSeconds(0);
    } finally {
      setUndoing(false);
    }
  };

  const detailsBlock = detailsOpen && (
    <div className="mt-2.5 space-y-1 rounded-lg border border-hairline/50 bg-inset p-2.5 font-mono text-[11px] leading-relaxed text-ink-secondary">
      {(card.details?.what || card.tool) && (
        <div className="flex items-baseline justify-between gap-3">
          <span className="shrink-0 text-ink-secondary/70">What</span>
          <span className="min-w-0 truncate text-right text-ink">{card.details?.what ?? card.tool}</span>
        </div>
      )}
      {card.details?.where && (
        <div className="flex items-baseline justify-between gap-3">
          <span className="shrink-0 text-ink-secondary/70">Where</span>
          <span className="min-w-0 truncate text-right text-ink">{card.details.where}</span>
        </div>
      )}
      {card.details?.buddy && (
        <div className="flex items-baseline justify-between gap-3">
          <span className="shrink-0 text-ink-secondary/70">Buddy</span>
          <span className="min-w-0 truncate text-right text-ink">{card.details.buddy}</span>
        </div>
      )}
      {card.details?.project && (
        <div className="flex items-baseline justify-between gap-3">
          <span className="shrink-0 text-ink-secondary/70">Project</span>
          <span className="min-w-0 truncate text-right text-ink">{card.details.project}</span>
        </div>
      )}
      <div className="flex items-baseline justify-between gap-3">
        <span className="shrink-0 text-ink-secondary/70">Risk</span>
        <span className="text-right text-ink">{riskDisplay(card.details?.risk ?? risk)}</span>
      </div>
      {card.batchItems && card.batchItems.length > 1 && (
        <ol className="mt-1.5 list-decimal space-y-0.5 border-t border-hairline/40 pt-1.5 pl-4 text-ink-secondary">
          {card.batchItems.map((item, idx) => (
            <li key={idx} className="break-words">{item.split("\n")[0]}</li>
          ))}
        </ol>
      )}
      {card.subtitle && card.subtitle.includes("\n") && !card.batchItems?.length && (
        <div className="mt-1 border-t border-hairline/40 pt-1.5 whitespace-pre-wrap break-words text-ink-secondary/90">
          {card.subtitle}
        </div>
      )}
    </div>
  );

  // ── Collapsed post-decision states ────────────────────────────────────
  if (card.answered || card.dismissed) {
    const isExpiredOrCancelled = Boolean(card.dismissed) && !card.autoApproved;
    const isAlways = selectedAnswer === "Always allow" && !isExpiredOrCancelled;
    const isDenied = selectedAnswer === "Deny" && !isExpiredOrCancelled;
    const isAllowed = !isExpiredOrCancelled && !isDenied && !isAlways;
    const effectiveScope = card.grantScope ?? clickedScope;

    if (isExpiredOrCancelled) {
      const isExpired = card.dismissReason === "expired";
      return (
        <div className="w-full max-w-[560px] rounded-[10px] border border-hairline/40 bg-panel/80 px-3 py-2 text-[12.5px] text-ink-secondary">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <Clock3 size={14} className="shrink-0 opacity-70" aria-hidden />
              <span className="min-w-0 truncate">{isExpired ? "Expired" : "Cancelled"} · {label}</span>
            </div>
            <span className="shrink-0 text-[11.5px] text-ink-secondary/70">{isExpired ? "Timed out" : "Cancelled"}</span>
          </div>
        </div>
      );
    }

    if (isDenied) {
      return (
        <div className="w-full max-w-[560px] rounded-[10px] border border-danger/30 bg-inset px-3 py-2 text-[12.5px]">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-danger/15 text-danger">
                <X size={12} strokeWidth={2.5} aria-hidden />
              </span>
              <span className="min-w-0 truncate text-ink">
                <span className="font-medium text-danger">Denied</span> · {label}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setDetailsOpen((o) => !o)}
              className="inline-flex shrink-0 items-center gap-0.5 text-[11.5px] text-ink-secondary hover:text-ink"
            >
              <span>Details</span>
              {detailsOpen ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
            </button>
          </div>
          {detailsBlock}
        </div>
      );
    }

    return (
      <div className="w-full max-w-[560px] rounded-[10px] border border-success/30 bg-inset px-3 py-2 text-[12.5px]">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-success/15 text-success">
              {isAlways ? <CheckCheck size={12} strokeWidth={2.5} aria-hidden /> : <Check size={12} strokeWidth={2.5} aria-hidden />}
            </span>
            <span className="min-w-0 truncate text-ink">
              <span className="font-medium text-success">
                {isAlways
                  ? `Always allowed ${scopeCollapsedPhrase(effectiveScope)}`
                  : card.autoApproved
                    ? "Auto-allowed"
                    : "Allowed"}
              </span>
              {" · "}
              {label}
            </span>
          </div>
          {isAlways && undoSeconds > 0 && card.grantId && !undoneNote && (
            <button
              type="button"
              disabled={undoing}
              onClick={() => void handleUndo()}
              className="shrink-0 rounded-md border border-hairline/70 bg-raised px-2 py-0.5 text-[11.5px] font-medium text-ink hover:bg-raised-hover disabled:opacity-50"
            >
              Undo · {undoSeconds}s
            </button>
          )}
          {isAllowed && card.autoApproved && (
            <span className="shrink-0 text-[11.5px] text-ink-secondary">After inactivity</span>
          )}
        </div>
        {undoneNote && (
          <p role="status" className="mt-1 pl-7 text-[11.5px] text-ink-secondary">{undoneNote}</p>
        )}
      </div>
    );
  }

  // ── Pending compact approval card ─────────────────────────────────────
  const riskIcon =
    risk === "spending" ? (
      <span className="flex size-5 shrink-0 items-center justify-center rounded-[6px] bg-warning/15 text-warning">
        <Coins size={12} aria-hidden />
      </span>
    ) : risk === "destructive" ? (
      <span className="flex size-5 shrink-0 items-center justify-center rounded-[6px] bg-danger/15 text-danger">
        <AlertTriangle size={12} aria-hidden />
      </span>
    ) : (
      <span className="flex size-5 shrink-0 items-center justify-center rounded-[6px] bg-accent/15 text-accent-border">
        <ShieldCheck size={12} aria-hidden />
      </span>
    );

  return (
    <div className="@container min-w-0 w-full max-w-[560px]">
    <div className="chat-card min-w-0 w-full rounded-xl border border-hairline bg-card px-3.5 py-3 @max-[440px]:p-2.5">
      {/* Top row: non-wrapping risk icon + inner flex-wrap summary & pills + Details toggle */}
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 flex-1 items-start gap-2">
          <div className="mt-0.5 shrink-0 @max-[340px]:hidden">{riskIcon}</div>
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1">
            <span className="min-w-0 break-words text-[13.5px] font-medium leading-snug text-ink">
              {headline}
            </span>
            {risk === "spending" && (
              <span className="shrink-0 rounded-full border border-warning/35 bg-warning/12 px-2 py-0.5 text-[11px] font-medium text-warning">
                Uses credits
              </span>
            )}
            {risk === "destructive" && (
              <span className="shrink-0 rounded-full border border-danger/35 bg-danger/12 px-2 py-0.5 text-[11px] font-medium text-danger">
                Deletes files
              </span>
            )}
            {batchCount > 1 && (
              <span className="shrink-0 rounded-full border border-hairline bg-inset px-2 py-0.5 text-[11px] font-medium text-ink-secondary">
                Batched · {batchCount}
              </span>
            )}
          </div>
        </div>
        <button
          type="button"
          aria-expanded={detailsOpen}
          aria-label="Toggle approval details"
          onClick={() => setDetailsOpen((o) => !o)}
          className="inline-flex shrink-0 cursor-pointer items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[11.5px] text-ink-secondary hover:bg-raised hover:text-ink"
        >
          <span className="@max-[440px]:hidden">Details</span>
          <Info size={14} className="hidden @max-[440px]:inline" aria-hidden />
          {detailsOpen ? <ChevronDown size={12} className="@max-[440px]:hidden" /> : <ChevronRight size={12} className="@max-[440px]:hidden" />}
        </button>
      </div>

      {detailsBlock}

      {/* Auto-approve countdown (provider asks only) */}
      {timer?.remaining !== undefined && (
        <div className="mt-2 flex items-center justify-between gap-3 text-[11.5px] text-ink-secondary">
          <span>Auto-approving in {timer.remaining}s</span>
          <button type="button" onClick={() => cancel(timerKey)} className="font-medium text-accent hover:underline">
            Cancel auto-approve
          </button>
        </div>
      )}
      {timer?.cancelled && (
        <div className="mt-2 text-[11.5px] text-ink-secondary">Auto-approve cancelled. Choose Allow or Deny.</div>
      )}
      {timer?.firing && (
        <div className="mt-2 text-[11.5px] text-ink-secondary">Auto-approving…</div>
      )}

      {/* Horizontal action row: Allow · Deny · Always allow | Scope ▾ */}
      <div className="mt-2.5 flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={Boolean(timer?.firing)}
          onClick={() => decide("Allow")}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-[12.5px] font-semibold text-white hover:brightness-110 disabled:opacity-50 @max-[440px]:px-2.5 @max-[440px]:py-1 @max-[440px]:text-[12px]"
        >
          <Check size={13} strokeWidth={2.5} aria-hidden />
          <span>{batchCount > 1 ? `Allow all ${batchCount}` : "Allow"}</span>
        </button>

        <button
          type="button"
          disabled={Boolean(timer?.firing)}
          onClick={() => decide("Deny")}
          className="cursor-pointer rounded-lg border border-hairline bg-raised px-3 py-1.5 text-[12.5px] font-medium text-ink hover:bg-raised-hover disabled:opacity-50 @max-[440px]:px-2.5 @max-[440px]:py-1 @max-[440px]:text-[12px]"
        >
          Deny
        </button>

        {canAlwaysAllow && (
          <div ref={menuRef} className="relative inline-flex">
            <div
              className={cn(
                "inline-flex overflow-hidden rounded-lg border transition-colors",
                scopeMenuOpen
                  ? "border-accent-border bg-raised-hover"
                  : "border-hairline bg-raised",
              )}
            >
              <button
                type="button"
                disabled={Boolean(timer?.firing)}
                onClick={() => decide("Always allow", selectedScope)}
                className="cursor-pointer px-2.5 py-1.5 text-[12.5px] font-medium text-ink hover:bg-raised-hover disabled:opacity-50 @max-[440px]:px-2 @max-[440px]:py-1 @max-[440px]:text-[12px]"
              >
                <span className="@max-[440px]:hidden">Always allow</span>
                <span className="hidden @max-[440px]:inline">Always</span>
              </button>
              <button
                type="button"
                disabled={Boolean(timer?.firing)}
                aria-haspopup="menu"
                aria-expanded={scopeMenuOpen}
                aria-label="Choose Always allow scope"
                onClick={() => setScopeMenuOpen((o) => !o)}
                className={cn(
                  "inline-flex cursor-pointer items-center gap-1 border-l px-2 py-1.5 text-[12px] hover:bg-raised-hover hover:text-ink disabled:opacity-50 @max-[440px]:px-1.5 @max-[440px]:py-1",
                  scopeMenuOpen ? "border-accent-border/60 text-ink" : "border-hairline text-ink-secondary",
                )}
              >
                <span className="@max-[440px]:hidden">{scopeShortLabel(selectedScope)}</span>
                <ChevronDown size={12} className={cn("transition-transform", scopeMenuOpen && "rotate-180")} aria-hidden />
              </button>
            </div>

            {scopeMenuOpen && (
              <div
                role="menu"
                className="absolute left-0 top-full z-30 mt-1.5 w-64 max-w-[calc(100vw-24px)] rounded-[10px] border border-raised-hover bg-card p-1.5 shadow-2xl animate-pop-in"
              >
                {(
                  [
                    { id: "chat" as const, title: "This chat", desc: "Clears when chat resets" },
                    ...(inRoom ? [{ id: "room" as const, title: "This room", desc: `All Buddies in ${room!.name}` }] : []),
                    { id: "global" as const, title: "Everywhere", desc: "All chats and rooms · Settings" },
                  ]
                ).map((item) => {
                  const active = selectedScope === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="menuitemradio"
                      aria-checked={active}
                      onClick={() => decide("Always allow", item.id)}
                      className={cn(
                        "flex w-full cursor-pointer items-start justify-between gap-2 rounded-lg px-2.5 py-2 text-left transition-colors",
                        active ? "bg-accent/12 text-ink" : "hover:bg-raised text-ink",
                      )}
                    >
                      <div className="min-w-0">
                        <div className="text-[12.5px] font-medium">{item.title}</div>
                        <div className="text-[11px] text-ink-secondary">{item.desc}</div>
                      </div>
                      {active && <Check size={14} className="mt-0.5 shrink-0 text-accent" aria-hidden />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
    </div>
  );
}

export function OptionCard({
  botId,
  threadId,
  message,
}: {
  botId: string;
  threadId?: string;
  message: Message;
}) {
  const { dispatch } = useStore();
  const { countdown, cancel } = usePermissionAutoApprove();
  const [custom, setCustom] = useState("");
  const [clickedAnswer, setClickedAnswer] = useState<string | null>(null);
  const card = message.card;
  if (!card) return null;

  if (card.requestType === "permission") {
    return <CompactApprovalCard botId={botId} threadId={threadId} message={message} />;
  }

  if (card.dismissed) return null;
  const timerKey = `${threadId ?? botId}:${message.id}`;
  const timer = countdown[timerKey];
  const selectedAnswer = card.answered
    ? card.options.find(option => option.toLowerCase() === card.answered?.toLowerCase()) ?? card.answered
    : undefined;

  const answer = (text: string) => {
    if (!text.trim() || card.answered || timer?.firing) return;
    setClickedAnswer(text.trim());
    cancel(timerKey);
    dispatch({ type: "answerCard", botId, threadId, messageId: message.id, answer: text.trim() });
  };

  return (
    <div className="chat-card chat-card-padding min-w-0 w-full max-w-[840px] rounded-2xl border border-hairline/50 bg-card p-4">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="text-[16px] font-semibold text-ink">{card.title}</div>
          <div className="mt-0.5 whitespace-pre-wrap break-words text-[14px] text-ink-secondary">
            {card.subtitle}
          </div>
        </div>
        <button
          type="button"
          aria-label="Dismiss prompt"
          onClick={() => {
            cancel(timerKey);
            dispatch({ type: "dismissCard", botId, threadId, messageId: message.id });
          }}
          className="rounded-md p-1 text-ink-secondary hover:bg-raised hover:text-ink"
        >
          <X size={16} />
        </button>
      </div>

      {card.appId && (
        <button type="button" onClick={() => dispatch({ type: "toggleApps", open: true, appId: card.appId })} className="mt-3 rounded-lg bg-raised px-3 py-2 text-sm text-accent hover:bg-raised-hover">
          View in Apps
        </button>
      )}

      {card.options.length > 0 && <div className="mt-3 overflow-hidden rounded-lg border border-hairline/40">
        {card.options.map((opt, i) => {
          const selected = selectedAnswer === opt;
          const animate = selected && clickedAnswer === opt;
          return (
            <button
              type="button"
              key={opt}
              disabled={!!card.answered || !!timer?.firing}
              aria-pressed={selected}
              onClick={() => answer(opt)}
              className={cn(
                "flex w-full items-center gap-3 px-3 py-3 text-left text-[15px] text-ink transition-[background-color,opacity] duration-200 motion-reduce:transition-none",
                i > 0 && "border-t border-hairline/40",
                selected
                  ? "option-choice-selected font-semibold text-accent"
                  : card.answered ? "opacity-40" : "hover:bg-raised/60 disabled:hover:bg-transparent",
                animate && "option-choice-pulse",
              )}
            >
              <span className={cn("flex size-6 shrink-0 items-center justify-center rounded-md text-[12px] font-medium", selected ? "bg-accent text-white" : "bg-raised text-ink-secondary")}>
                {selected ? <Check size={15} strokeWidth={3} aria-hidden className={animate ? "option-check-pop" : undefined} /> : LETTERS[i]}
              </span>
              <span className="min-w-0 flex-1">{opt}</span>
              {selected && <span className="shrink-0 text-[11px] font-medium text-accent">Selected</span>}
            </button>
          );
        })}
      </div>}

      {selectedAnswer && <div role="status" aria-live="polite" className="mt-3 text-[12px] text-ink-secondary">Selected: <span className="font-semibold text-accent">{selectedAnswer}</span></div>}

      {!card.appId && !card.answered && (
        <input
          value={custom}
          onChange={(e) => setCustom(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && answer(custom)}
          placeholder="Type your own answer"
          className="mt-3 w-full rounded-lg border border-hairline/40 bg-inset px-3 py-2.5 text-[15px] text-ink placeholder:text-ink-secondary focus:outline-none focus:border-hairline"
        />
      )}
    </div>
  );
}

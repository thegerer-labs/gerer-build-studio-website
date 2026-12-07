import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowUpRight, ChevronDown, Moon, Shield, ShieldCheck } from "lucide-react";
import type { PermissionModeConfig, PermissionModeKind } from "../../server/permission-types";
import { cn } from "@/lib/cn";

export interface PermissionModeChipProps {
  mode?: PermissionModeConfig | null;
  defaultMode: "ask" | "trusted";
  contextLabel: string;
  compact?: boolean;
  onChange: (next: PermissionModeConfig) => void | Promise<void>;
  onOpenSettings: () => void;
}

function formatLocalTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false });
}

function nextRoundHourIso(now = new Date()): { iso: string; label: string } {
  const d = new Date(now.getTime());
  d.setMinutes(0, 0, 0);
  d.setHours(d.getHours() + (now.getMinutes() >= 30 ? 2 : 1));
  return { iso: d.toISOString(), label: formatLocalTime(d.toISOString()) };
}

function offsetHoursIso(hours: number, now = new Date()): string {
  return new Date(now.getTime() + hours * 60 * 60_000).toISOString();
}

function timeInputToIso(hhmm: string, now = new Date()): string | null {
  const match = hhmm.match(/^(\d{2}):(\d{2})$/);
  if (!match) return null;
  const target = new Date(now.getTime());
  target.setHours(Number(match[1]), Number(match[2]), 0, 0);
  if (target.getTime() <= now.getTime()) {
    target.setDate(target.getDate() + 1);
  }
  return target.toISOString();
}

export function PermissionModeChip({
  mode,
  defaultMode,
  contextLabel,
  compact = false,
  onChange,
  onOpenSettings,
}: PermissionModeChipProps) {
  const [open, setOpen] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [popoverStyle, setPopoverStyle] = useState<{ top: number; left: number; width: number } | null>(null);

  const effective: PermissionModeConfig = useMemo(() => {
    if (!mode) return { mode: defaultMode };
    if (mode.mode === "away" && mode.until) {
      const expiresAt = Date.parse(mode.until);
      if (Number.isFinite(expiresAt) && expiresAt <= nowMs) {
        return { mode: mode.previousMode === "trusted" ? "trusted" : "ask" };
      }
    }
    return mode;
  }, [mode, defaultMode, nowMs]);

  const [draftMode, setDraftMode] = useState<PermissionModeKind>(effective.mode);
  const [awayPreset, setAwayPreset] = useState<"1h" | "round" | "2h" | "none" | "custom">("1h");
  const [customTime, setCustomTime] = useState("18:00");
  const [allowSpending, setAllowSpending] = useState(false);
  const [allowDestructive, setAllowDestructive] = useState(false);

  // Tick every 30s while Away has an end time so the chip updates automatically on expiry
  useEffect(() => {
    if (effective.mode !== "away" || !effective.until) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, [effective.mode, effective.until]);

  // Reset draft when popover opens
  useEffect(() => {
    if (!open) return;
    setSaveError(null);
    setRetryAction(null);
    setDraftMode(effective.mode);
    if (effective.mode === "away") {
      setAllowSpending(Boolean(effective.allowSpending));
      setAllowDestructive(Boolean(effective.allowDestructive));
      if (effective.until) {
        setCustomTime(formatLocalTime(effective.until) || "18:00");
        setAwayPreset("custom");
      } else {
        setAwayPreset("none");
      }
    } else {
      // Both ticks reset OFF by default each time Away is turned on
      setAllowSpending(false);
      setAllowDestructive(false);
      setAwayPreset("1h");
    }
  }, [open, effective]);

  useEffect(() => {
    if (!open) return;
    const computePosition = () => {
      const trigger = triggerRef.current;
      if (!trigger) return;
      const rect = trigger.getBoundingClientRect();
      const chatCol = trigger.closest("[data-chat-layout]") as HTMLElement | null;
      const bounds = chatCol ? chatCol.getBoundingClientRect() : { left: 0, right: window.innerWidth, width: window.innerWidth };
      const clearance = 8;
      const available = Math.max(240, bounds.width - clearance * 2);
      const width = Math.min(340, available);
      const preferredLeft = rect.right - width;
      const minLeft = Math.max(clearance, bounds.left + clearance);
      const maxLeft = Math.min(window.innerWidth - width - clearance, bounds.right - width - clearance);
      const left = Math.max(minLeft, Math.min(preferredLeft, maxLeft));
      setPopoverStyle({ top: rect.bottom + 8, left, width });
    };
    computePosition();
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("resize", computePosition);
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("resize", computePosition);
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const roundHour = useMemo(() => nextRoundHourIso(), [open]);

  const chipLabel = (() => {
    if (effective.mode === "trusted") return "Trusted";
    if (effective.mode === "away") {
      const timeStr = effective.until ? formatLocalTime(effective.until) : "";
      if (timeStr) return compact ? `Away ${timeStr}` : `Away until ${timeStr}`;
      return "Away";
    }
    return "Ask me";
  })();

  const chipClass =
    effective.mode === "trusted"
      ? "border-accent/40 bg-accent/14 text-accent-border hover:bg-accent/20"
      : effective.mode === "away"
        ? "border-warning/45 bg-warning/14 text-warning hover:bg-warning/20"
        : "border-raised-hover bg-card text-ink hover:bg-raised";

  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [retryAction, setRetryAction] = useState<(() => void) | null>(null);

  const commitMode = async (next: PermissionModeConfig) => {
    if (saving) return;
    setSaveError(null);
    setSaving(true);
    try {
      await onChange(next);
      setRetryAction(null);
      setOpen(false);
    } catch {
      setSaveError("Couldn't change the mode. Try again.");
      setRetryAction(() => () => {
        void commitMode(next);
      });
    } finally {
      setSaving(false);
    }
  };

  const applySimpleMode = (kind: "ask" | "trusted") => {
    void commitMode({ mode: kind });
  };

  const applyAwayMode = () => {
    const previousMode: "ask" | "trusted" =
      effective.mode === "trusted" ? "trusted" : effective.mode === "away" ? (effective.previousMode ?? "ask") : "ask";
    let until: string | null = null;
    if (awayPreset === "1h") until = offsetHoursIso(1);
    else if (awayPreset === "2h") until = offsetHoursIso(2);
    else if (awayPreset === "round") until = roundHour.iso;
    else if (awayPreset === "custom") until = timeInputToIso(customTime);
    void commitMode({
      mode: "away",
      until,
      allowSpending,
      allowDestructive,
      previousMode,
    });
  };

  return (
    <div ref={containerRef} className="relative inline-flex shrink-0">
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        title="Permissions for this chat. Click to change."
        onClick={() => setOpen((v) => !v)}
        className={cn(
          "inline-flex cursor-pointer items-center gap-1.5 rounded-full border font-medium transition-colors",
          compact ? "h-7 px-2 text-[11.5px]" : "h-7 px-2.5 text-[12px]",
          chipClass,
        )}
      >
        {effective.mode === "trusted" ? (
          <ShieldCheck size={13} className="shrink-0" aria-hidden />
        ) : effective.mode === "away" ? (
          <Moon size={13} className="shrink-0" aria-hidden />
        ) : (
          <Shield size={13} className="shrink-0 text-ink-secondary" aria-hidden />
        )}
        <span className="whitespace-nowrap">{chipLabel}</span>
        <ChevronDown size={11} className="shrink-0 opacity-75" aria-hidden />
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Permission mode"
          style={popoverStyle ? { position: "fixed", top: popoverStyle.top, left: popoverStyle.left, width: popoverStyle.width } : undefined}
          className="fixed z-50 rounded-[14px] border border-raised-hover bg-card p-3 shadow-2xl animate-pop-in"
        >
          <div className="mb-2.5 flex items-center justify-between">
            <span className="text-[13px] font-semibold text-ink">Permission mode</span>
            <span className="text-[11.5px] text-ink-secondary">{contextLabel}</span>
          </div>

          <div className="space-y-2">
            {/* Ask me */}
            <button
              type="button"
              onClick={() => applySimpleMode("ask")}
              className={cn(
                "flex w-full cursor-pointer items-start gap-2.5 rounded-xl border p-2.5 text-left transition-colors",
                draftMode === "ask"
                  ? "border-accent/50 bg-accent/10"
                  : "border-hairline/60 bg-inset/60 hover:bg-raised/60",
              )}
            >
              <span
                className={cn(
                  "mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full border",
                  draftMode === "ask" ? "border-accent bg-accent" : "border-ink-secondary/50",
                )}
              >
                {draftMode === "ask" && <span className="size-1.5 rounded-full bg-white" />}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="text-[12.5px] font-semibold text-ink">Ask me</span>
                  {defaultMode === "ask" && (
                    <span className="rounded bg-raised px-1.5 py-0.5 text-[10px] font-medium text-ink-secondary">Default</span>
                  )}
                </div>
                <p className="mt-0.5 text-[11.5px] leading-snug text-ink-secondary">
                  Your Buddy asks before each action, unless you&apos;ve already allowed it.
                </p>
              </div>
            </button>

            {/* Trusted */}
            <button
              type="button"
              onClick={() => applySimpleMode("trusted")}
              className={cn(
                "flex w-full cursor-pointer items-start gap-2.5 rounded-xl border p-2.5 text-left transition-colors",
                draftMode === "trusted"
                  ? "border-accent/50 bg-accent/10"
                  : "border-hairline/60 bg-inset/60 hover:bg-raised/60",
              )}
            >
              <span
                className={cn(
                  "mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full border",
                  draftMode === "trusted" ? "border-accent bg-accent" : "border-ink-secondary/50",
                )}
              >
                {draftMode === "trusted" && <span className="size-1.5 rounded-full bg-white" />}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="text-[12.5px] font-semibold text-ink">Trusted</span>
                  {defaultMode === "trusted" && (
                    <span className="rounded bg-raised px-1.5 py-0.5 text-[10px] font-medium text-ink-secondary">Default</span>
                  )}
                </div>
                <p className="mt-0.5 text-[11.5px] leading-snug text-ink-secondary">
                  Everyday actions go ahead on their own. You&apos;re still asked about spending and deleting.
                </p>
              </div>
            </button>

            {/* Away until... */}
            <div
              className={cn(
                "rounded-xl border p-2.5 transition-colors",
                draftMode === "away"
                  ? "border-warning/50 bg-warning/8"
                  : "border-hairline/60 bg-inset/60 hover:bg-raised/60",
              )}
            >
              <button
                type="button"
                onClick={() => {
                  if (draftMode !== "away") {
                    setAllowSpending(false);
                    setAllowDestructive(false);
                  }
                  setDraftMode("away");
                }}
                className="flex w-full cursor-pointer items-start gap-2.5 text-left"
              >
                <span
                  className={cn(
                    "mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full border",
                    draftMode === "away" ? "border-warning bg-warning" : "border-ink-secondary/50",
                  )}
                >
                  {draftMode === "away" && <span className="size-1.5 rounded-full bg-app" />}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-[12.5px] font-semibold text-ink">Away until…</div>
                  <p className="mt-0.5 text-[11.5px] leading-snug text-ink-secondary">
                    Your Buddy keeps working while you&apos;re gone. It won&apos;t spend or delete unless you allow it below.
                  </p>
                </div>
              </button>

              {draftMode === "away" && (
                <div className="mt-2.5 space-y-2.5 pl-6">
                  <div>
                    <div className="mb-1.5 text-[11px] font-medium text-ink-secondary">Turn off at</div>
                    <div className="flex flex-wrap gap-1.5">
                      {(
                        [
                          { id: "1h" as const, label: "1 hr" },
                          { id: "round" as const, label: roundHour.label },
                          { id: "2h" as const, label: "2 hrs" },
                          { id: "none" as const, label: "No limit" },
                          { id: "custom" as const, label: "Custom…" },
                        ]
                      ).map((preset) => (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => setAwayPreset(preset.id)}
                          className={cn(
                            "cursor-pointer rounded-md px-2 py-1 text-[11.5px] font-medium transition-colors",
                            awayPreset === preset.id
                              ? "bg-warning text-app"
                              : "bg-inset text-ink-secondary hover:bg-raised hover:text-ink",
                          )}
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>
                    {awayPreset === "custom" && (
                      <input
                        type="time"
                        value={customTime}
                        onChange={(e) => setCustomTime(e.target.value)}
                        aria-label="Turn off Away mode at"
                        className="mt-2 rounded-lg border border-hairline/70 bg-inset px-2.5 py-1 font-mono text-[12px] text-ink"
                      />
                    )}
                  </div>

                  <div className="space-y-2 rounded-lg border border-hairline/50 bg-inset p-2.5">
                    <label className="flex cursor-pointer items-start gap-2">
                      <input
                        type="checkbox"
                        checked={allowSpending}
                        onChange={(e) => setAllowSpending(e.target.checked)}
                        className="mt-0.5 accent-warning"
                      />
                      <span className="min-w-0">
                        <span className="block text-[12px] font-medium text-ink">Also allow spending</span>
                        <span className="block text-[11px] text-ink-secondary">
                          Credits, paid generation, purchases (off by default)
                        </span>
                        {allowSpending && (
                          <span className="mt-0.5 block text-[11px] text-warning">
                            You may be charged while you&apos;re away.
                          </span>
                        )}
                      </span>
                    </label>
                    <label className="flex cursor-pointer items-start gap-2 border-t border-hairline/40 pt-2">
                      <input
                        type="checkbox"
                        checked={allowDestructive}
                        onChange={(e) => setAllowDestructive(e.target.checked)}
                        className="mt-0.5 accent-warning"
                      />
                      <span className="min-w-0">
                        <span className="block text-[12px] font-medium text-ink">Also allow deleting</span>
                        <span className="block text-[11px] text-ink-secondary">
                          Deleting or overwriting outside project (off by default)
                        </span>
                        {allowDestructive && (
                          <span className="mt-0.5 block text-[11px] text-warning">
                            Deleted files can&apos;t be brought back.
                          </span>
                        )}
                      </span>
                    </label>
                  </div>

                  <button
                    type="button"
                    onClick={applyAwayMode}
                    className="w-full cursor-pointer rounded-lg bg-warning px-3 py-1.5 text-[12.5px] font-semibold text-app hover:brightness-105"
                  >
                    Turn on Away mode
                  </button>
                </div>
              )}
            </div>
          </div>

          {saveError && (
            <div
              role="alert"
              className="mt-2.5 flex items-center justify-between gap-2 rounded-lg border border-danger/35 bg-danger/10 px-2.5 py-2 text-[12px] text-danger"
            >
              <span>{saveError}</span>
              {retryAction && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={retryAction}
                  className="shrink-0 cursor-pointer rounded-md border border-danger/40 px-2 py-0.5 text-[11.5px] font-semibold text-danger hover:bg-danger/15 disabled:opacity-50"
                >
                  {saving ? "Retrying…" : "Retry"}
                </button>
              )}
            </div>
          )}

          <div className="mt-3 flex items-center justify-between border-t border-hairline/40 pt-2.5 text-[11.5px]">
            <span className="text-ink-secondary">Manage all grants</span>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onOpenSettings();
              }}
              className="inline-flex cursor-pointer items-center gap-1 font-medium text-accent hover:underline"
            >
              <span>Settings → Permissions</span>
              <ArrowUpRight size={12} aria-hidden />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

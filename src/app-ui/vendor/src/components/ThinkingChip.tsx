import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Brain, Check, ChevronDown, ChevronRight, X } from "lucide-react";
import { cn } from "@/lib/cn";
import {
  computeThinkingMenuCoords,
  modelThinkingInfo,
  NO_THINKING_TOOLTIP,
  STANDARD_THINKING_LABEL,
  THINKING_LEVEL_META,
  type ThinkingInstanceLike,
  type ThinkingMenuCoords,
} from "@/lib/thinking";
import type { ModelSelection, ThinkingLevel } from "@/state/store";

export interface ThinkingChipProps {
  instances: ReadonlyArray<ThinkingInstanceLike>;
  selection: Pick<ModelSelection, "instanceId" | "model" | "label" | "effort"> | null | undefined;
  disabled?: boolean;
  /** "chip" = chat header pill; "menuRow" = row inside HeaderMoreMenu; "field" = Settings/Backup/Team Builder dropdown */
  variant?: "chip" | "menuRow" | "field";
  className?: string;
  onChange: (level: ThinkingLevel) => void;
}

export function ThinkingChip({
  instances,
  selection,
  disabled = false,
  variant = "chip",
  className,
  onChange,
}: ThinkingChipProps) {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<ThinkingMenuCoords | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popupRef = useRef<HTMLDivElement>(null);

  const info = modelThinkingInfo(instances, selection);
  const isDisabled = disabled || !info.supported;

  const updateCoords = () => {
    const rect = triggerRef.current?.getBoundingClientRect();
    if (!rect) return;
    setCoords(
      computeThinkingMenuCoords(
        { top: rect.top, bottom: rect.bottom, right: rect.right },
        { width: window.innerWidth, height: window.innerHeight },
        info.supportedLevels.length,
      ),
    );
  };

  useEffect(() => {
    if (!open) return;
    updateCoords();

    const onDown = (e: MouseEvent) => {
      const target = e.target as Node | null;
      if (!rootRef.current?.contains(target) && !popupRef.current?.contains(target)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    const onMove = () => updateCoords();

    window.addEventListener("mousedown", onDown, true);
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("scroll", onMove, true);
    window.addEventListener("resize", onMove);
    return () => {
      window.removeEventListener("mousedown", onDown, true);
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("scroll", onMove, true);
      window.removeEventListener("resize", onMove);
    };
  }, [open]);

  useEffect(() => {
    if (open) popupRef.current?.querySelector<HTMLButtonElement>("button[role='menuitemradio']")?.focus();
  }, [open]);

  const handleSelect = (level: ThinkingLevel) => {
    onChange(level);
    setOpen(false);
    triggerRef.current?.focus();
  };

  const tooltip = !info.supported
    ? NO_THINKING_TOOLTIP
    : disabled
      ? "Wait for this Buddy to finish before changing thinking level."
      : `Thinking: ${info.displayLabel} — ${info.hint}`;

  const triggerClass =
    variant === "menuRow"
      ? cn(
          "flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-[12.5px] transition-colors",
          isDisabled
            ? "cursor-not-allowed text-ink-secondary/60"
            : "cursor-pointer text-ink hover:bg-raised",
          className,
        )
      : variant === "field"
        ? cn(
            "inline-flex h-[34px] w-full items-center justify-between gap-2 rounded-lg border px-2.5 text-[12.5px] font-medium transition-colors sm:w-[172px]",
            !info.supported
              ? "cursor-not-allowed border-hairline/50 bg-inset text-ink-secondary/60"
              : disabled
                ? "cursor-not-allowed border-hairline/60 bg-inset text-ink-secondary/60 opacity-60"
                : open
                  ? "cursor-pointer border-accent bg-card text-ink"
                  : "cursor-pointer border-hairline bg-card text-ink hover:bg-raised",
            className,
          )
        : cn(
            "inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full border px-2.5 text-[12px] font-medium transition-colors",
            !info.supported
              ? "cursor-not-allowed border-hairline/50 bg-inset text-ink-secondary/60"
              : disabled
                ? "cursor-not-allowed border-hairline/60 bg-card text-ink-secondary/60 opacity-60"
                : open
                  ? "cursor-pointer border-accent bg-card text-ink"
                  : "cursor-pointer border-hairline bg-card text-ink hover:bg-raised",
            className,
          );

  return (
    <div ref={rootRef} className={cn("relative inline-flex items-center", variant === "menuRow" && "w-full")}>
      <button
        ref={triggerRef}
        type="button"
        disabled={isDisabled}
        aria-haspopup={info.supported ? "menu" : undefined}
        aria-expanded={info.supported ? open : undefined}
        aria-label={`Thinking level: ${info.supported ? info.displayLabel : STANDARD_THINKING_LABEL}`}
        title={tooltip}
        onClick={() => {
          if (isDisabled) return;
          updateCoords();
          setOpen((v) => !v);
        }}
        className={triggerClass}
      >
        {variant === "menuRow" ? (
          <>
            <span className="flex min-w-0 items-center gap-2">
              <Brain
                size={14}
                aria-hidden="true"
                className={cn("shrink-0", info.supported ? "text-accent-border" : "text-ink-secondary/50")}
              />
              <span className="truncate">
                Thinking · {info.supported ? info.displayLabel : STANDARD_THINKING_LABEL}
              </span>
            </span>
            {info.supported && <ChevronRight size={13} className="shrink-0 text-ink-secondary" aria-hidden="true" />}
          </>
        ) : (
          <>
            <span className="flex min-w-0 items-center gap-1.5">
              <Brain
                size={13}
                aria-hidden="true"
                className={cn("shrink-0", info.supported ? "text-accent-border" : "text-ink-secondary/50")}
              />
              <span className="truncate">{info.supported ? info.displayLabel : STANDARD_THINKING_LABEL}</span>
            </span>
            {info.supported && (
              <ChevronDown
                size={12}
                aria-hidden="true"
                className={cn("shrink-0 text-ink-secondary transition-transform", open && "rotate-180")}
              />
            )}
          </>
        )}
      </button>

      {open &&
        info.supported &&
        coords &&
        createPortal(
          <div
            ref={popupRef}
            data-thinking-menu
            data-chat-header-popover
            data-placement={coords.placement}
            role="menu"
            aria-label="Thinking level"
            style={{
              ...(coords.top !== undefined ? { top: coords.top } : {}),
              ...(coords.bottom !== undefined ? { bottom: coords.bottom } : {}),
              right: coords.right,
              maxHeight: coords.maxHeight,
            }}
            className="fixed z-[90] w-[356px] max-w-[calc(100vw-16px)] overflow-y-auto rounded-[14px] border border-raised-hover bg-card p-2 shadow-xl"
          >
            <div className="flex items-center justify-between gap-2 px-2 pb-2 pt-1 text-[11.5px]">
              <span className="inline-flex items-center gap-1.5 font-semibold text-ink">
                <Brain size={13} className="text-accent-border" aria-hidden="true" />
                Thinking
              </span>
              <span className="truncate text-ink-secondary">
                {info.modelLabel} · {info.supportedLevels.length}{" "}
                {info.supportedLevels.length === 1 ? "level" : "levels"}
              </span>
            </div>

            <div className="space-y-1">
              {info.supportedLevels.map((level) => {
                const meta = THINKING_LEVEL_META[level];
                const selected = info.effectiveLevel === level;
                return (
                  <button
                    key={level}
                    type="button"
                    role="menuitemradio"
                    aria-checked={selected}
                    onClick={() => handleSelect(level)}
                    className={cn(
                      "flex w-full cursor-pointer items-center justify-between gap-2.5 rounded-[9px] border px-2.5 py-2 text-left transition-colors",
                      selected
                        ? "border-accent/40 bg-accent/14 text-ink"
                        : "border-transparent text-ink hover:bg-raised/70",
                    )}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-[12.5px] font-medium leading-snug text-ink">
                        <span>{meta.label}</span>
                        {meta.isDefault && (
                          <span className="rounded-full border border-hairline/70 bg-inset px-1.5 py-0.25 text-[10px] font-medium text-ink-secondary">
                            Default
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-[11.5px] leading-snug text-ink-secondary">{meta.hint}</p>
                    </div>
                    {selected && <Check size={14} className="shrink-0 text-accent" aria-hidden="true" />}
                  </button>
                );
              })}
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}

export function ThinkingSnapToast({
  message,
  onDismiss,
}: {
  message: string | null;
  onDismiss: () => void;
}) {
  const onDismissRef = useRef(onDismiss);
  onDismissRef.current = onDismiss;

  useEffect(() => {
    if (!message) return;
    const timer = window.setTimeout(() => onDismissRef.current(), 4_000);
    return () => window.clearTimeout(timer);
  }, [message]);

  if (!message) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed right-4 top-14 z-[95] flex max-w-[calc(100vw-24px)] items-center gap-2.5 rounded-[10px] border border-raised-hover bg-card px-3 py-2.5 text-[12px] text-ink shadow-xl"
    >
      <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-accent/14 text-accent-border">
        <Brain size={13} aria-hidden="true" />
      </span>
      <span className="min-w-0 leading-snug">{message}</span>
      <button
        type="button"
        aria-label="Dismiss"
        onClick={() => onDismissRef.current()}
        className="pointer-events-auto inline-flex size-5 shrink-0 cursor-pointer items-center justify-center rounded-md text-ink-secondary hover:bg-raised hover:text-ink"
      >
        <X size={13} aria-hidden="true" />
      </button>
    </div>
  );
}

import { ArrowUp, Loader2 } from "lucide-react";
import { cn } from "@/lib/cn";
import { formatChatDayLabel } from "@/lib/useTranscriptWindow";

export function DaySeparator({ at, time }: { at: number; time?: string }) {
  const label = formatChatDayLabel(at);
  return (
    <div className="my-2 flex items-center gap-3 select-none" role="separator" aria-label={time ? `${label} ${time}` : label}>
      <div className="h-px flex-1 bg-hairline/40" />
      <span className="inline-flex items-center gap-1.5 rounded-full border border-hairline/40 bg-panel px-2.5 py-0.5 text-[11.5px] font-medium text-ink-secondary">
        <span>{label}</span>
        {time && <span className="opacity-70">{time}</span>}
      </span>
      <div className="h-px flex-1 bg-hairline/40" />
    </div>
  );
}

const RING_RADIUS = 5.5;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

export function LoadEarlierControl({
  loading,
  progress,
  nextDayLabel,
  onLoad,
}: {
  loading: boolean;
  progress: number;
  nextDayLabel: string | null;
  onLoad: () => void;
}) {
  const clamped = Math.max(0, Math.min(1, progress));
  const pulling = !loading && clamped > 0.01;
  const label = loading
    ? nextDayLabel
      ? `Loading ${nextDayLabel}…`
      : "Loading earlier messages…"
    : nextDayLabel
      ? `Load earlier · ${nextDayLabel}`
      : "Load earlier messages";

  return (
    <div className="flex justify-center py-1.5">
      <button
        type="button"
        onClick={onLoad}
        disabled={loading}
        style={{
          transform: pulling ? `translateY(${(clamped * 4).toFixed(2)}px)` : undefined,
          borderColor: pulling
            ? `color-mix(in srgb, var(--color-accent) ${Math.round(25 + clamped * 45)}%, var(--color-hairline))`
            : undefined,
        }}
        className={cn(
          "load-earlier-pill relative inline-flex items-center gap-1.5 overflow-hidden rounded-full border border-hairline/40 bg-panel px-3 py-1 text-[12px] font-medium text-ink-secondary transition-[background-color,color,border-color,transform] duration-150 hover:bg-raised hover:text-ink disabled:opacity-60",
          pulling && "text-ink",
        )}
      >
        <span
          aria-hidden="true"
          className="load-earlier-fill pointer-events-none absolute inset-0 origin-left bg-accent/15 transition-transform duration-75"
          style={{ transform: `scaleX(${loading ? 1 : clamped})` }}
        />
        <span className="relative z-10 inline-flex size-[14px] shrink-0 items-center justify-center">
          {loading ? (
            <Loader2 size={12} className="load-earlier-spin animate-spin text-accent" aria-hidden="true" />
          ) : (
            <>
              <svg width="14" height="14" viewBox="0 0 14 14" className="absolute inset-0 -rotate-90" aria-hidden="true">
                <circle
                  cx="7"
                  cy="7"
                  r={RING_RADIUS}
                  fill="none"
                  stroke="currentColor"
                  strokeOpacity="0.2"
                  strokeWidth="2"
                />
                <circle
                  cx="7"
                  cy="7"
                  r={RING_RADIUS}
                  fill="none"
                  stroke="var(--color-accent)"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeDasharray={RING_CIRCUMFERENCE}
                  strokeDashoffset={RING_CIRCUMFERENCE * (1 - clamped)}
                />
              </svg>
              <ArrowUp size={9} className={cn("relative", pulling ? "text-accent" : "text-ink-secondary")} aria-hidden="true" />
            </>
          )}
        </span>
        <span className="relative z-10">{label}</span>
      </button>
    </div>
  );
}

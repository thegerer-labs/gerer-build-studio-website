import { forwardRef, useEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { formatShortcut } from "@/lib/shortcuts";
import { ANNOTATION_CHROME_ATTR } from "@/lib/previewAnnotationsDom";
import type { PreviewCommentAnchor } from "@/lib/previewCommentsStore";

export const POPOVER_WIDTH = 300;
export const POPOVER_HEIGHT = 150;

export function anchorLocationLabel(anchor: PreviewCommentAnchor): string | null {
  const parts: string[] = [];
  if ("page" in anchor && anchor.page !== undefined) parts.push(`Page ${anchor.page}`);
  if (anchor.kind === "text") {
    if (anchor.lineStart !== undefined) {
      const end = anchor.lineEnd ?? anchor.lineStart;
      parts.push(end === anchor.lineStart ? `Line ${anchor.lineStart}` : `Lines ${anchor.lineStart}–${end}`);
    }
    if (anchor.heading) parts.push(anchor.heading);
  }
  return parts.length ? parts.join(" · ") : null;
}

export interface CommentPopoverProps {
  anchor: PreviewCommentAnchor;
  number: number;
  position: { left: number; top: number };
  saving?: boolean;
  error?: string;
  onSave: (body: string) => void;
  onCancel: () => void;
}

/** Compact inline composer for a new text, box or pin comment (spec §4.3). Escape is handled by the shell's chain. */
export const CommentPopover = forwardRef<HTMLDivElement, CommentPopoverProps>(function CommentPopover(
  { anchor, number, position, saving, error, onSave, onCancel },
  ref,
) {
  const [body, setBody] = useState("");
  const inputRef = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    inputRef.current?.focus({ preventScroll: true });
  }, []);
  const location = anchorLocationLabel(anchor);
  const canSave = body.trim().length > 0 && !saving;

  return (
    <div
      ref={ref}
      {...{ [ANNOTATION_CHROME_ATTR]: "" }}
      role="dialog"
      aria-label="New comment"
      style={{ left: position.left, top: position.top, width: POPOVER_WIDTH }}
      className="animate-pop-in absolute z-30 max-w-[calc(100%-16px)] rounded-xl border border-hairline/70 bg-panel p-2.5 shadow-2xl"
      onMouseDown={(e) => e.stopPropagation()}
    >
      {anchor.kind === "text" ? (
        <div className="mb-2">
          <p className="line-clamp-2 border-l-2 border-[var(--color-annotation)] pl-2 text-[11.5px] italic text-ink-secondary">
            {anchor.quote}
          </p>
          {location && <p className="mt-1 pl-2.5 text-[10.5px] text-ink-secondary/80">{location}</p>}
        </div>
      ) : (
        <div className="mb-2 flex items-center gap-1.5 text-[11.5px] text-ink-secondary">
          <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-[var(--color-annotation)] px-1 text-[10.5px] font-bold tabular-nums text-[var(--color-annotation-ink)]">
            {number}
          </span>
          <span>{anchor.kind === "area" ? "Highlighted area" : anchor.kind === "pin" ? "Pin annotation" : "General comment"}</span>
          {location && <span className="text-ink-secondary/80">· {location}</span>}
        </div>
      )}
      <textarea
        ref={inputRef}
        rows={2}
        value={body}
        placeholder="Add a note for your Buddy…"
        aria-label="Comment"
        onChange={(e) => {
          setBody(e.target.value);
          const el = e.target;
          el.style.height = "auto";
          el.style.height = `${Math.min(120, el.scrollHeight)}px`;
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
            e.preventDefault();
            e.stopPropagation();
            if (canSave) onSave(body.trim());
          }
        }}
        className="max-h-[120px] w-full resize-none rounded-lg border border-hairline/60 bg-inset px-2.5 py-1.5 text-[12.5px] text-ink placeholder:text-ink-secondary/70 focus:border-accent focus:outline-none"
      />
      {error && <p role="alert" className="mt-1 text-[11px] text-danger">{error}</p>}
      <div className="mt-2 flex items-center justify-between">
        <span className="text-[10.5px] text-ink-secondary">{formatShortcut({ mod: true, key: "↵" })} save · Esc</span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onCancel}
            className="h-[26px] rounded-md px-2 text-[11.5px] text-ink-secondary hover:bg-raised-hover hover:text-ink"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!canSave}
            onClick={() => onSave(body.trim())}
            className={cn("h-[26px] rounded-md bg-accent px-2.5 text-[11.5px] font-medium text-white hover:brightness-110 disabled:opacity-40")}
          >
            {saving ? "Saving…" : "Comment"}
          </button>
        </div>
      </div>
    </div>
  );
});

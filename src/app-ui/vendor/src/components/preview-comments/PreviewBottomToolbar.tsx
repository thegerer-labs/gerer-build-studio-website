import type { ReactNode } from "react";
import { MapPin, MessageSquare, MessageSquarePlus, MousePointer2, Send, SquareDashed } from "lucide-react";
import { cn } from "@/lib/cn";
import { formatShortcut } from "@/lib/shortcuts";
import type { AnnotationMode, ToolbarDensity } from "@/lib/previewAnnotations";
import { ANNOTATION_CHROME_ATTR } from "@/lib/previewAnnotationsDom";

const MODES: Array<{ id: AnnotationMode; label: string; title: string; key: string; Icon: typeof MousePointer2 }> = [
  { id: "select", label: "Select", title: "Select / read", key: "V", Icon: MousePointer2 },
  { id: "text", label: "Text", title: "Comment on text", key: "C", Icon: MessageSquarePlus },
  { id: "box", label: "Box", title: "Draw a comment box", key: "R", Icon: SquareDashed },
  { id: "pin", label: "Pin", title: "Drop a pin", key: "P", Icon: MapPin },
];

export interface PreviewBottomToolbarProps {
  density: ToolbarDensity;
  mode: AnnotationMode;
  onModeChange: (mode: AnnotationMode) => void;
  textCapable: boolean;
  /** Document-specific actions (center zone). */
  center?: ReactNode;
  /** Receives the center zone element so editors can portal their status into it. */
  centerRef?: (el: HTMLDivElement | null) => void;
  openCount: number;
  drawerOpen: boolean;
  onToggleDrawer: () => void;
  /** Absent when this surface can't reach a chat. */
  onSendAll?: () => void;
  recipientName?: string;
  pulse?: boolean;
}

export function PreviewBottomToolbar({
  density,
  mode,
  onModeChange,
  textCapable,
  center,
  centerRef,
  openCount,
  drawerOpen,
  onToggleDrawer,
  onSendAll,
  recipientName,
  pulse,
}: PreviewBottomToolbarProps) {
  const wide = density === "wide";
  const modes = MODES.filter((m) => m.id !== "text" || textCapable);
  const recipient = recipientName || "your Buddy";
  const sendTitle = openCount === 0
    ? "Add a comment to send to your Buddy"
    : `Send ${openCount} open comment${openCount === 1 ? "" : "s"} to ${recipient} (${formatShortcut({ mod: true, shift: true, key: "Enter" })})`;

  return (
    <div
      {...{ [ANNOTATION_CHROME_ATTR]: "" }}
      data-testid="preview-bottom-toolbar"
      className="flex h-10 shrink-0 select-none items-center justify-between gap-2 border-t border-hairline/60 bg-panel px-2.5"
    >
      <div role="radiogroup" aria-label="Annotation tool" className="inline-flex shrink-0 items-center rounded-lg border border-hairline/50 bg-inset p-0.5">
        {modes.map(({ id, label, title, key, Icon }) => {
          const active = mode === id;
          return (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={active}
              data-gbs-control={`annotation-tool-${id}`}
              aria-label={title}
              title={`${title} (${key})`}
              onClick={() => onModeChange(id)}
              className={cn(
                "inline-flex h-7 items-center justify-center gap-1.5 rounded-md text-[11.5px] transition-colors",
                wide ? "px-2" : "w-7 px-0",
                active
                  ? id === "select"
                    ? "bg-raised text-ink shadow-xs"
                    : "bg-[var(--color-annotation-fill)] font-medium text-[var(--color-annotation)] ring-1 ring-inset ring-[var(--color-annotation-border)]"
                  : "text-ink-secondary hover:text-ink",
              )}
            >
              <Icon className="h-3.5 w-3.5" />
              {wide && <span>{label}</span>}
            </button>
          );
        })}
      </div>

      <div
        ref={centerRef}
        data-testid="preview-bottom-center"
        className="flex min-w-0 flex-1 items-center justify-center gap-2 overflow-hidden text-[11px] text-ink-secondary"
      >
        {center}
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        <button
          type="button"
          onClick={onToggleDrawer}
          data-gbs-control="comments-drawer"
          aria-pressed={drawerOpen}
          aria-label={`Comments${openCount ? ` (${openCount} open)` : ""}`}
          title="Comments"
          className={cn(
            "inline-flex h-7 items-center gap-1.5 rounded-md border px-2 text-[11.5px] font-medium transition-colors",
            drawerOpen ? "border-accent/45 bg-accent/12 text-accent" : "border-hairline/60 bg-inset text-ink hover:bg-raised-hover",
          )}
        >
          <MessageSquare className="h-3.5 w-3.5" />
          {density !== "compact" && <span>Comments</span>}
          {openCount > 0 && (
            <span
              className={cn(
                "inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[var(--color-annotation)] px-1 text-[10.5px] font-semibold tabular-nums text-[var(--color-annotation-ink)]",
                pulse && "gbs-annotation-badge-pulse",
              )}
            >
              {openCount}
            </span>
          )}
        </button>
        {onSendAll && (
          <button
            type="button"
            onClick={onSendAll}
            disabled={openCount === 0}
            title={sendTitle}
            aria-label={sendTitle}
            className={cn(
              "inline-flex h-7 items-center justify-center gap-1.5 rounded-md bg-accent text-[11.5px] font-medium text-white transition-colors hover:brightness-110 disabled:opacity-40",
              density === "compact" ? "w-7 px-0" : "px-2.5",
            )}
          >
            <Send className="h-3.5 w-3.5" />
            {density === "wide" ? <span>Send to Buddy</span> : density === "medium" ? <span>Send</span> : null}
          </button>
        )}
      </div>
    </div>
  );
}

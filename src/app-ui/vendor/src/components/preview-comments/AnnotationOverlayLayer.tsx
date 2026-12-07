import { useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { anchorRectOnSurface, areaOnSurface, pinOnSurface, type AnnotationMode, type SurfaceBox } from "@/lib/previewAnnotations";
import { ANNOTATION_CHROME_ATTR, type StageSurfaces } from "@/lib/previewAnnotationsDom";
import type { PreviewComment, PreviewCommentAnchor } from "@/lib/previewCommentsStore";

type AreaAnchor = Extract<PreviewCommentAnchor, { kind: "area" }>;
type PinAnchor = Extract<PreviewCommentAnchor, { kind: "pin" }>;

export interface TextBadge {
  id: string;
  left: number;
  top: number;
}

export interface AnnotationOverlayLayerProps {
  mode: AnnotationMode;
  /** Live surfaces (read at pointer time so scroll and zoom are exact). */
  getSurfaces: () => StageSurfaces | null;
  /** Surfaces for this render (recomputed by the shell on scroll, zoom and resize). */
  surfaces: StageSurfaces | null;
  comments: PreviewComment[];
  numbers: Map<string, number>;
  textBadges: TextBadge[];
  hoveredId: string | null;
  activeId: string | null;
  pulseId: string | null;
  draft: { anchor: PreviewCommentAnchor; number: number } | null;
  onHover: (id: string | null) => void;
  onActivate: (id: string) => void;
  /** `rect` is stage-relative px, for placing the popover. */
  onCreate: (anchor: AreaAnchor | PinAnchor, rect: { left: number; top: number; width: number; height: number }) => void;
}

const badgeClass =
  "flex h-5 min-w-5 items-center justify-center rounded-full bg-[var(--color-annotation)] px-1 text-[10.5px] font-bold tabular-nums text-[var(--color-annotation-ink)] ring-2 ring-panel shadow-sm transition-transform";

export function AnnotationOverlayLayer({
  mode,
  getSurfaces,
  surfaces,
  comments,
  numbers,
  textBadges,
  hoveredId,
  activeId,
  pulseId,
  draft,
  onHover,
  onActivate,
  onCreate,
}: AnnotationOverlayLayerProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<{ start: { x: number; y: number }; end: { x: number; y: number }; box: SurfaceBox } | null>(null);
  const armed = mode === "box" || mode === "pin";

  // Stage px for a pointer event.
  const stagePoint = (event: React.PointerEvent) => {
    const root = rootRef.current;
    if (!root) return null;
    const rect = root.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  };

  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!armed || event.button !== 0 || event.target !== event.currentTarget) return;
    const point = stagePoint(event);
    const box = point && getSurfaces()?.boxAt(point);
    if (!point || !box) return;
    event.preventDefault();
    if (mode === "pin") {
      const anchor = pinOnSurface(point, box);
      if (!anchor) return;
      const at = anchorRectOnSurface(anchor, box);
      onCreate(anchor, { left: at.left - 12, top: at.top - 12, width: 24, height: 24 });
      return;
    }
    event.currentTarget.setPointerCapture(event.pointerId);
    setDrag({ start: point, end: point, box });
  };

  const onPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!drag) return;
    const point = stagePoint(event);
    if (point) setDrag({ ...drag, end: point });
  };

  const onPointerUp = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!drag) return;
    const point = stagePoint(event) ?? drag.end;
    setDrag(null);
    // The box is normalized to the surface (page/image/document) the drag started on.
    const anchor = areaOnSurface(drag.start, point, drag.box);
    if (!anchor) return; // smaller than 12 × 12 px: cancel silently
    onCreate(anchor, anchorRectOnSurface(anchor, drag.box));
  };

  const renderArea = (key: string, anchor: AreaAnchor, number: number, opts: { id?: string; resolved?: boolean; draft?: boolean }) => {
    const box = surfaces?.boxFor(anchor);
    if (!box) return null;
    const { left, top, width, height } = anchorRectOnSurface(anchor, box);
    const lit = opts.id !== undefined && (hoveredId === opts.id || activeId === opts.id);
    return (
      <div
        key={key}
        data-comment-anchor={opts.id}
        style={{ left, top, width, height }}
        onMouseEnter={opts.id ? () => onHover(opts.id!) : undefined}
        onMouseLeave={opts.id ? () => onHover(null) : undefined}
        onClick={opts.id ? (e) => { e.stopPropagation(); onActivate(opts.id!); } : undefined}
        className={cn(
          "pointer-events-auto absolute cursor-pointer rounded-[4px] transition-colors",
          opts.resolved
            ? "border border-dashed border-ink-secondary/40 bg-ink-secondary/10"
            : cn("border-[1.5px] border-[var(--color-annotation-border)]", lit ? "bg-[var(--color-annotation-fill-active)]" : "bg-[var(--color-annotation-fill)]"),
          opts.draft && "border-2 border-dashed border-[var(--color-annotation)]",
          pulseId === opts.id && "gbs-annotation-pulse",
        )}
      >
        <span className={cn(badgeClass, "absolute -left-2.5 -top-2.5", lit && "scale-110", opts.resolved && "bg-ink-secondary/60")}>{number}</span>
      </div>
    );
  };

  const renderPin = (key: string, anchor: PinAnchor, number: number, opts: { id?: string; resolved?: boolean }) => {
    const box = surfaces?.boxFor(anchor);
    if (!box) return null;
    const { left, top } = anchorRectOnSurface(anchor, box);
    const lit = opts.id !== undefined && (hoveredId === opts.id || activeId === opts.id);
    return (
      <button
        key={key}
        type="button"
        data-comment-anchor={opts.id}
        aria-label={`Comment ${number}`}
        style={{ left, top }}
        onMouseEnter={opts.id ? () => onHover(opts.id!) : undefined}
        onMouseLeave={opts.id ? () => onHover(null) : undefined}
        onClick={opts.id ? (e) => { e.stopPropagation(); onActivate(opts.id!); } : undefined}
        className={cn(
          "gbs-annotation-pin pointer-events-auto absolute flex h-6 w-6 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full rounded-bl-[2px] text-[11px] font-bold tabular-nums ring-2 ring-panel shadow-md transition-transform hover:scale-110",
          opts.resolved ? "bg-ink-secondary/60 text-panel" : "bg-[var(--color-annotation)] text-[var(--color-annotation-ink)]",
          lit && "scale-110",
          pulseId === opts.id && "gbs-annotation-pulse",
        )}
      >
        {number}
      </button>
    );
  };

  const dragRect = drag
    ? {
        left: Math.min(drag.start.x, drag.end.x),
        top: Math.min(drag.start.y, drag.end.y),
        width: Math.abs(drag.end.x - drag.start.x),
        height: Math.abs(drag.end.y - drag.start.y),
      }
    : null;

  return (
    <div
      ref={rootRef}
      {...{ [ANNOTATION_CHROME_ATTR]: "" }}
      data-testid="annotation-overlay"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={() => setDrag(null)}
      className={cn("absolute inset-0 z-10", armed ? "pointer-events-auto cursor-crosshair" : "pointer-events-none")}
    >
      {surfaces && (
        <div
          className="pointer-events-none absolute overflow-hidden"
          style={{ left: surfaces.clip.left, top: surfaces.clip.top, width: surfaces.clip.width, height: surfaces.clip.height }}
        >
          {/* Children are positioned in stage px; shift back by the clip offset. */}
          <div className="absolute" style={{ left: -surfaces.clip.left, top: -surfaces.clip.top, width: 0, height: 0 }}>
            {comments.map((c) => {
              const number = numbers.get(c.id) ?? 0;
              const resolved = c.status === "resolved";
              if (c.anchor.kind === "area") return renderArea(c.id, c.anchor, number, { id: c.id, resolved });
              if (c.anchor.kind === "pin") return renderPin(c.id, c.anchor, number, { id: c.id, resolved });
              return null;
            })}
            {textBadges.map((b) => {
              const lit = hoveredId === b.id || activeId === b.id;
              return (
                <button
                  key={`t-${b.id}`}
                  type="button"
                  aria-label={`Comment ${numbers.get(b.id)}`}
                  style={{ left: b.left - 10, top: b.top - 12 }}
                  onMouseEnter={() => onHover(b.id)}
                  onMouseLeave={() => onHover(null)}
                  onClick={(e) => { e.stopPropagation(); onActivate(b.id); }}
                  className={cn(badgeClass, "pointer-events-auto absolute cursor-pointer", lit && "scale-110", pulseId === b.id && "gbs-annotation-pulse")}
                >
                  {numbers.get(b.id)}
                </button>
              );
            })}
            {draft?.anchor.kind === "area" && renderArea("draft", draft.anchor, draft.number, { draft: true })}
            {draft?.anchor.kind === "pin" && renderPin("draft", draft.anchor, draft.number, {})}
            {dragRect && (
              <div
                className="absolute rounded-[4px] border-2 border-dashed border-[var(--color-annotation)] bg-[var(--color-annotation-fill)]"
                style={dragRect}
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
}

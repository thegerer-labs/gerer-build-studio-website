/**
 * Shell of the app's quick preview (src/components/MobilePreviewPanel.tsx:455):
 * tab strip (PreviewTabStrip.tsx:296), navigation row (:521), stage, and footer
 * status strip (:679). The pieces that matter are the vendored app components:
 * PreviewSizeMenu, AnnotationOverlayLayer (pins / boxes), CommentPopover,
 * CommentsDrawer and PreviewBottomToolbar, wired the way PreviewAnnotationShell
 * wires them. Scripted state replaces the comments API.
 */
import { lazy, Suspense, useCallback, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ChevronDown, Eye, FileCode2, FileText, FolderOpen, History, MoreHorizontal, Plus, RotateCw, X } from "lucide-react";
import { CommentPopover } from "@/components/preview-comments/CommentPopover";
import { CommentsDrawer, type CommentFilter } from "@/components/preview-comments/CommentsDrawer";
import { PreviewBottomToolbar } from "@/components/preview-comments/PreviewBottomToolbar";
import { AnnotationOverlayLayer } from "@/components/preview-comments/AnnotationOverlayLayer";
import { PreviewSizeMenu } from "@/components/PreviewSizeMenu";
import { cn } from "@/lib/cn";
import {
  commentNumbers,
  drawerLayout,
  placeNear,
  toolbarDensity,
  type AnnotationMode,
  type SurfaceBox,
} from "@/lib/previewAnnotations";
import type { StageSurfaces } from "@/lib/previewAnnotationsDom";
import type { PreviewComment } from "@/lib/previewCommentsStore";
import {
  applyRotation,
  computeFrameScale,
  DEFAULT_CUSTOM_DIMENSIONS,
  resolvePreviewSize,
  RESPONSIVE_PREVIEW_SIZE_ID,
  type PreviewZoomMode,
} from "@/lib/previewSizes";
import { INERT } from "./inert";

const CodeView = lazy(() => import("./CodeView"));

const HINTS: Partial<Record<AnnotationMode, string>> = {
  text: "Highlight text to comment · Esc to exit",
  box: "Drag to draw a comment box · Esc to exit",
  pin: "Click anywhere to drop a pin · Esc to exit",
};
const POPOVER_WIDTH = 300;
const POPOVER_HEIGHT = 168;
const centerButton = "inline-flex h-7 shrink-0 items-center gap-1.5 rounded-md border px-2.5 text-[11.5px] font-medium transition-colors disabled:opacity-50";

export type PreviewTab = { id: string; title: string; file: "index.html" | "styles.css" };

export type QuickPreviewProps = {
  width?: number;
  tabs?: PreviewTab[];
  activeTabId?: string;
  onSelectTab?: (id: string) => void;
  comments: PreviewComment[];
  onCommentsChange: (next: PreviewComment[]) => void;
  drawerOpen: boolean;
  onDrawerOpenChange: (open: boolean) => void;
  /** HTML tab: live page vs. "Edit source code". */
  sourceMode?: boolean;
  onSourceModeChange?: (on: boolean) => void;
  frameStatus?: "loading" | "loaded";
  /** Reload key: bump to reload the iframe. */
  reloadKey?: number;
  activeId?: string | null;
  onActiveIdChange?: (id: string | null) => void;
  pulseId?: string | null;
  onSend?: (ids?: string[]) => void;
  recipientName?: string;
  /** Shown over the stage (e.g. the "Comments sent" arrival pill). */
  stageNotice?: ReactNode;
  /** Status-footer toast (MobilePreviewPanel.tsx:726), e.g. after "Send all open". */
  toast?: string | null;
  className?: string;
};

export function QuickPreview({
  width = 420,
  tabs = [{ id: "tab-index", title: "index.html", file: "index.html" }],
  activeTabId = tabs[0]?.id,
  onSelectTab,
  comments,
  onCommentsChange,
  drawerOpen,
  onDrawerOpenChange,
  sourceMode = false,
  onSourceModeChange,
  frameStatus = "loaded",
  reloadKey = 0,
  activeId: activeIdProp,
  onActiveIdChange,
  pulseId = null,
  onSend,
  recipientName = "Northstar Website",
  stageNotice,
  toast = null,
  className,
}: QuickPreviewProps) {
  const activeTab = tabs.find((t) => t.id === activeTabId) ?? tabs[0];
  const isHtml = activeTab?.file === "index.html";
  const showCode = !isHtml || sourceMode;

  const [mode, setMode] = useState<AnnotationMode>("select");
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [localActiveId, setLocalActiveId] = useState<string | null>(null);
  const activeId = activeIdProp !== undefined ? activeIdProp : localActiveId;
  const setActiveId = (id: string | null) => {
    setLocalActiveId(id);
    onActiveIdChange?.(id);
  };
  const [filter, setFilter] = useState<CommentFilter>("open");
  const [presetId, setPresetId] = useState(RESPONSIVE_PREVIEW_SIZE_ID);
  const [customSize, setCustomSize] = useState<{ width: number; height: number }>({ ...DEFAULT_CUSTOM_DIMENSIONS });
  const [rotated, setRotated] = useState(false);
  const [zoom, setZoom] = useState<PreviewZoomMode>("fit");
  const [draft, setDraft] = useState<{ anchor: PreviewComment["anchor"]; number: number; position: { left: number; top: number } } | null>(null);

  // ── Stage geometry (layout px, unaffected by the frame's CSS scale) ──
  const stageRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const [stage, setStage] = useState({ width: width - 1, height: 600 });
  useLayoutEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const measure = () => setStage({ width: el.offsetWidth, height: el.offsetHeight });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const responsive = presetId === RESPONSIVE_PREVIEW_SIZE_ID;
  const preset = resolvePreviewSize(presetId, customSize);
  const deviceDims = applyRotation(preset, rotated);
  const effectiveDims = responsive ? { width: stage.width, height: stage.height } : deviceDims;
  const frameScale = responsive ? 1 : computeFrameScale(deviceDims, stage, zoom);
  const frameBox: SurfaceBox = responsive
    ? { left: 0, top: 0, width: stage.width, height: stage.height }
    : {
        left: Math.round((stage.width - deviceDims.width * frameScale) / 2),
        top: Math.round((stage.height - deviceDims.height * frameScale) / 2),
        width: deviceDims.width * frameScale,
        height: deviceDims.height * frameScale,
      };

  const surfaces: StageSurfaces = useMemo(
    () => ({
      clip: { left: 0, top: 0, width: stage.width, height: stage.height },
      boxFor: () => frameBox,
      boxAt: () => frameBox,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [stage.width, stage.height, frameBox.left, frameBox.top, frameBox.width, frameBox.height],
  );
  /** Pointer-time surfaces in on-screen px (the whole showcase may be CSS-scaled). */
  const getSurfaces = useCallback((): StageSurfaces | null => {
    const stageEl = stageRef.current;
    const frameEl = frameRef.current;
    if (!stageEl || !frameEl) return null;
    const s = stageEl.getBoundingClientRect();
    const f = frameEl.getBoundingClientRect();
    const box = { left: f.left - s.left, top: f.top - s.top, width: f.width, height: f.height };
    const inside = (p: { x: number; y: number }) =>
      p.x >= box.left && p.x <= box.left + box.width && p.y >= box.top && p.y <= box.top + box.height;
    return { clip: { left: 0, top: 0, width: s.width, height: s.height }, boxFor: () => box, boxAt: (p) => (inside(p) ? box : null) };
  }, []);
  const screenScale = () => {
    const el = stageRef.current;
    return el && el.offsetWidth ? el.getBoundingClientRect().width / el.offsetWidth : 1;
  };

  const numbers = useMemo(() => commentNumbers(comments), [comments]);
  const openComments = comments.filter((c) => c.status === "open");
  const visibleComments = showCode ? [] : comments;
  const nextNumber = (numbers.size ? Math.max(...numbers.values()) : 0) + 1;
  const layout = drawerLayout(width);

  const activate = (id: string) => {
    setActiveId(id);
    onDrawerOpenChange(true);
    const c = comments.find((x) => x.id === id);
    if (c) setFilter(c.status === "resolved" ? "resolved" : "open");
  };

  const patch = (id: string, change: Partial<PreviewComment>) =>
    onCommentsChange(comments.map((c) => (c.id === id ? { ...c, ...change, updatedAt: Date.now() } : c)));

  const tabIcon = (file: PreviewTab["file"]) =>
    file === "index.html" ? (
      <FileCode2 className="h-3.5 w-3.5 shrink-0 text-sky-400" />
    ) : (
      <FileText className="h-3.5 w-3.5 shrink-0 text-violet-400" />
    );

  return (
    <aside
      data-panel="preview"
      aria-label="Quick preview panel"
      className={cn("relative flex h-full shrink-0 select-none flex-col border-l border-hairline/60 bg-panel max-w-full", className)}
      style={{ width }}
    >
      {/* Row 1: tab strip */}
      <div className="flex shrink-0 items-center gap-1 border-b border-hairline/40 bg-panel px-2 min-w-0 h-8">
        <div role="tablist" aria-label="Preview tabs" className="relative flex min-w-0 flex-1 items-center gap-1 overflow-x-auto py-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {tabs.map((tab) => {
            const isActive = tab.id === activeTab?.id;
            return (
              <div
                key={tab.id}
                className={cn(
                  "group flex shrink-0 items-center rounded-md text-[11.5px] transition-colors select-none h-6 min-w-[100px] max-w-[200px]",
                  isActive ? "bg-raised text-ink shadow-xs ring-1 ring-hairline/60" : "text-ink-secondary hover:bg-raised/60 hover:text-ink",
                )}
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  aria-label={tab.title}
                  title={tab.title}
                  tabIndex={onSelectTab ? (isActive ? 0 : -1) : -1}
                  onClick={() => onSelectTab?.(tab.id)}
                  onKeyDown={(e) => {
                    if (!onSelectTab) return;
                    const i = tabs.findIndex((t) => t.id === tab.id);
                    let next = -1;
                    if (e.key === "ArrowRight") next = (i + 1) % tabs.length;
                    else if (e.key === "ArrowLeft") next = (i - 1 + tabs.length) % tabs.length;
                    else if (e.key === "Home") next = 0;
                    else if (e.key === "End") next = tabs.length - 1;
                    if (next < 0) return;
                    e.preventDefault();
                    onSelectTab(tabs[next].id);
                    const strip = e.currentTarget.closest('[role="tablist"]');
                    requestAnimationFrame(() => (strip?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next])?.focus());
                  }}
                  className="flex min-w-0 flex-1 items-center gap-1.5 h-full pl-2 pr-1"
                >
                  {tabIcon(tab.file)}
                  <span className="truncate">{tab.title}</span>
                </button>
                <button
                  type="button"
                  {...INERT}
                  aria-label={`Close ${tab.title}`}
                  className={cn(
                    "mr-1 flex h-4 w-4 shrink-0 items-center justify-center rounded text-ink-secondary transition-opacity hover:bg-raised-hover hover:text-ink",
                    isActive ? "opacity-80 hover:opacity-100" : "opacity-0 group-hover:opacity-80",
                  )}
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            );
          })}
        </div>
        <div className="flex shrink-0 items-center gap-0.5">
          <button type="button" {...INERT} aria-label="New tab" className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-ink-secondary transition-colors hover:bg-raised-hover hover:text-ink">
            <Plus className="h-3.5 w-3.5" />
          </button>
          <button type="button" {...INERT} aria-label="Search or switch tabs" className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-ink-secondary transition-colors hover:bg-raised-hover hover:text-ink">
            <ChevronDown className="h-3.5 w-3.5" />
          </button>
        </div>
        <button type="button" {...INERT} aria-label="Close quick preview" className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-ink-secondary transition-colors hover:bg-raised hover:text-ink">
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Row 2: navigation */}
      <div className="flex h-10 shrink-0 items-center gap-1 border-b border-hairline/40 bg-panel px-2 min-w-0">
        <button type="button" {...INERT} aria-label="Reload preview" className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-ink-secondary transition-colors hover:bg-raised-hover hover:text-ink disabled:opacity-35">
          <RotateCw className="h-3.5 w-3.5" />
        </button>
        <div className="flex h-8 min-w-0 flex-1 items-center gap-0.5 rounded-lg border border-hairline/60 bg-inset px-1">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-ink-secondary" aria-hidden="true">
            <FolderOpen className="h-3.5 w-3.5" />
          </span>
          <span className="min-w-0 flex-1 truncate px-1 font-mono text-[12px] text-ink-secondary">http://localhost:3000/index.html</span>
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-ink-secondary" aria-hidden="true">
            <History className="h-3.5 w-3.5" />
          </span>
        </div>
        <PreviewSizeMenu
          presetId={presetId}
          onSelectPreset={setPresetId}
          customSize={customSize}
          onChangeCustomSize={setCustomSize}
          rotated={rotated}
          onToggleRotated={() => setRotated((v) => !v)}
          zoom={zoom}
          onChangeZoom={setZoom}
          effectiveDims={effectiveDims}
          compact
        />
        <button type="button" {...INERT} aria-label="More preview actions" className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-ink-secondary transition-colors hover:bg-raised-hover hover:text-ink">
          <MoreHorizontal className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Stage + annotations (PreviewAnnotationShell.tsx:849) */}
      <div className="flex min-h-0 flex-1 flex-col outline-none" data-annotation-mode={mode}>
        <div className="relative flex min-h-0 flex-1">
          <div
            ref={stageRef}
            className={cn("relative min-w-0 flex-1 overflow-hidden", !responsive && !showCode ? "bg-inset/50" : "bg-panel")}
            onKeyDown={(e) => {
              if (e.key === "Escape" && mode !== "select") setMode("select");
            }}
          >
            {showCode ? (
              <Suspense fallback={<div className="h-full w-full bg-panel" />}>
                <CodeView file={activeTab?.file ?? "index.html"} />
              </Suspense>
            ) : (
              <div
                ref={frameRef}
                className={cn(
                  "absolute overflow-hidden",
                  !responsive && (preset.group === "phone" ? "rounded-[22px] ring-[3px] ring-hairline bg-panel shadow-xl" : "rounded-xl ring-1 ring-hairline shadow-lg"),
                )}
                style={{ left: frameBox.left, top: frameBox.top, width: frameBox.width, height: frameBox.height }}
              >
                <iframe
                  key={reloadKey}
                  title="Northstar — index.html (demo page)"
                  src="/showcase/northstar/index.html"
                  sandbox="allow-scripts"
                  tabIndex={-1}
                  {...{ scrolling: "no" }}
                  className="block border-0 bg-white"
                  style={{
                    width: responsive ? frameBox.width : deviceDims.width,
                    height: responsive ? frameBox.height : deviceDims.height,
                    transform: responsive ? undefined : `scale(${frameScale})`,
                    transformOrigin: "0 0",
                    background: "#0b0d12",
                    pointerEvents: mode === "select" ? "auto" : "none",
                  }}
                />
              </div>
            )}
            {!showCode && (
              <AnnotationOverlayLayer
                mode={mode}
                getSurfaces={getSurfaces}
                surfaces={surfaces}
                comments={visibleComments}
                numbers={numbers}
                textBadges={[]}
                hoveredId={hoveredId}
                activeId={activeId}
                pulseId={pulseId}
                draft={draft && draft.anchor.kind !== "text" ? { anchor: draft.anchor, number: draft.number } : null}
                onHover={setHoveredId}
                onActivate={activate}
                onCreate={(anchor, rect) => {
                  const k = screenScale();
                  const r = { left: rect.left / k, top: rect.top / k, width: rect.width / k, height: rect.height / k };
                  setDraft({
                    anchor,
                    number: nextNumber,
                    position: placeNear(r, stage, { width: Math.min(POPOVER_WIDTH, stage.width - 16), height: POPOVER_HEIGHT }),
                  });
                }}
              />
            )}
            {HINTS[mode] && !draft && !showCode && (
              <div className="pointer-events-none absolute bottom-2.5 left-1/2 z-20 -translate-x-1/2 whitespace-nowrap rounded-full border border-hairline/70 bg-panel/95 px-3 py-1 text-[11px] text-ink-secondary shadow-md backdrop-blur-sm">
                {HINTS[mode]}
              </div>
            )}
            {draft && (
              <CommentPopover
                key={`${draft.anchor.kind}-${draft.number}`}
                anchor={draft.anchor}
                number={draft.number}
                position={draft.position}
                onSave={(body) => {
                  const now = Date.now();
                  const id = `c-${now}`;
                  onCommentsChange([...comments, { id, anchor: draft.anchor, body, status: "open", createdAt: now, updatedAt: now }]);
                  setDraft(null);
                  setMode("select");
                  setActiveId(id);
                }}
                onCancel={() => setDraft(null)}
              />
            )}
            {stageNotice}
          </div>
          {drawerOpen && (
            <>
              {layout === "slide-over" && <div className="absolute inset-0 z-[24] bg-app/35" onClick={() => onDrawerOpenChange(false)} />}
              <CommentsDrawer
                layout={layout}
                comments={comments}
                numbers={numbers}
                filter={filter}
                onFilterChange={setFilter}
                hoveredId={hoveredId}
                activeId={activeId}
                onHover={setHoveredId}
                onActivate={activate}
                onClose={() => onDrawerOpenChange(false)}
                onEdit={async (id, body) => patch(id, { body })}
                onSetStatus={(id, status) => patch(id, { status, ...(status === "resolved" ? { resolvedAt: Date.now() } : {}) })}
                onDelete={(id) => onCommentsChange(comments.filter((c) => c.id !== id))}
                onAddGeneral={async (body) => {
                  const now = Date.now();
                  onCommentsChange([...comments, { id: `c-${now}`, anchor: { kind: "general" }, body, status: "open", createdAt: now, updatedAt: now }]);
                }}
                onReply={async (id, body) => {
                  const c = comments.find((x) => x.id === id);
                  if (c) patch(id, { replies: [...(c.replies ?? []), { id: `r-${Date.now()}`, body, createdAt: Date.now() }] });
                }}
                onSend={onSend}
                pulseId={pulseId}
                recipientName={recipientName}
              />
            </>
          )}
        </div>
        <PreviewBottomToolbar
          density={toolbarDensity(width)}
          mode={mode}
          onModeChange={(m) => {
            setMode(m);
            setDraft(null);
          }}
          textCapable={false}
          center={
            isHtml ? (
              sourceMode ? (
                <button type="button" onClick={() => onSourceModeChange?.(false)} className={cn(centerButton, "border-accent/45 bg-accent/12 text-accent hover:bg-accent/20")}>
                  <Eye className="h-3.5 w-3.5" />
                  <span>Back to live preview</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onSourceModeChange?.(true)}
                  title="Edit this page's HTML source code"
                  className={cn(centerButton, "border-hairline/60 bg-inset text-ink hover:bg-raised-hover")}
                >
                  <FileCode2 className="h-3.5 w-3.5 text-accent" />
                  <span>Edit source code</span>
                </button>
              )
            ) : null
          }
          openCount={openComments.length}
          drawerOpen={drawerOpen}
          onToggleDrawer={() => onDrawerOpenChange(!drawerOpen)}
          onSendAll={onSend ? () => onSend() : undefined}
          recipientName={recipientName}
        />
      </div>

      {/* Footer status strip */}
      <div className="flex h-7 shrink-0 items-center justify-between border-t border-hairline/50 bg-raised/70 px-3 text-[11px] text-ink-secondary">
        <div className="flex items-center gap-1.5 truncate">
          <span className="font-medium text-ink">{preset.label}</span>
          <span>·</span>
          <span className="font-mono">
            {effectiveDims.width} × {effectiveDims.height}
          </span>
          {rotated && <span className="text-accent">(Rotated)</span>}
        </div>
        <div className="flex items-center gap-2">
          <span role="status" aria-live="polite" className="inline-flex items-center gap-1 text-[10.5px] font-medium text-ink-secondary">
            <span className={cn("h-1.5 w-1.5 rounded-full", frameStatus === "loaded" ? "bg-success" : "animate-pulse bg-accent")} />
            {frameStatus === "loading" ? "Loading preview…" : "Preview loaded"}
          </span>
          {toast ? (
            <span className="font-medium text-accent">{toast}</span>
          ) : (
            <span className="font-mono">{Math.round(frameScale * 100)}%</span>
          )}
        </div>
      </div>
    </aside>
  );
}

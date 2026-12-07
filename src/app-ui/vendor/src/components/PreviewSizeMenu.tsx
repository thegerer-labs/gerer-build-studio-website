import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  ArrowLeftRight,
  Check,
  ChevronDown,
  Laptop,
  Monitor,
  MonitorSmartphone,
  RotateCw,
  SlidersHorizontal,
  Smartphone,
  Tablet,
} from "lucide-react";
import { cn } from "@/lib/cn";
import {
  clampCustomDimension,
  DEFAULT_CANVAS_SIZE_IDS,
  PREVIEW_SIZE_GROUPS,
  PREVIEW_SIZE_PRESETS,
  PREVIEW_ZOOM_OPTIONS,
  RESPONSIVE_PREVIEW_SIZE_ID,
  resolvePreviewSize,
  type PreviewSizeGroup,
  type PreviewZoomMode,
} from "@/lib/previewSizes";

function getDeviceGroupIcon(group: PreviewSizeGroup) {
  switch (group) {
    case "tablet":
      return Tablet;
    case "laptop":
      return Laptop;
    case "desktop":
      return Monitor;
    case "custom":
      return SlidersHorizontal;
    case "responsive":
      return MonitorSmartphone;
    case "phone":
    default:
      return Smartphone;
  }
}

export interface PreviewSizeMenuProps {
  mode?: "single" | "canvas";
  presetId: string;
  onSelectPreset: (id: string) => void;
  customSize: { width: number; height: number };
  onChangeCustomSize: (next: { width: number; height: number }) => void;
  rotated: boolean;
  onToggleRotated: () => void;
  zoom: PreviewZoomMode;
  onChangeZoom: (zoom: PreviewZoomMode) => void;
  effectiveDims: { width: number; height: number };
  /** Canvas multi-size mode */
  selectedSizeIds?: string[];
  onToggleCanvasSizeId?: (id: string) => void;
  onSetCanvasSizeIds?: (ids: string[]) => void;
  onReloadAllCanvas?: () => void;
  compact?: boolean;
  onOpenChange?: (open: boolean) => void;
}

export function PreviewSizeMenu({
  mode = "single",
  presetId,
  onSelectPreset,
  customSize,
  onChangeCustomSize,
  rotated,
  onToggleRotated,
  zoom,
  onChangeZoom,
  effectiveDims,
  selectedSizeIds = [],
  onToggleCanvasSizeId,
  onSetCanvasSizeIds,
  onReloadAllCanvas,
  compact = false,
  onOpenChange,
}: PreviewSizeMenuProps) {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<{ top: number; right: number } | null>(null);
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const preset = resolvePreviewSize(presetId, customSize);
  const responsive = preset.id === RESPONSIVE_PREVIEW_SIZE_ID;
  const DeviceIcon = getDeviceGroupIcon(preset.group);

  useEffect(() => {
    onOpenChange?.(open);
  }, [open, onOpenChange]);

  const updateCoords = useCallback(() => {
    if (!buttonRef.current) return;
    const rect = buttonRef.current.getBoundingClientRect();
    setCoords({
      top: rect.bottom + 6,
      right: Math.max(8, window.innerWidth - rect.right),
    });
  }, []);

  useEffect(() => {
    if (!open) return;
    const raf = requestAnimationFrame(() => {
      if (!menuRef.current) return;
      const selected =
        menuRef.current.querySelector<HTMLButtonElement>('[role="menuitem"][aria-selected="true"]') ||
        menuRef.current.querySelector<HTMLButtonElement>('[role="menuitem"], [role="menuitemcheckbox"]');
      selected?.focus();
      selected?.scrollIntoView({ block: "nearest" });
    });

    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        buttonRef.current &&
        !buttonRef.current.contains(target) &&
        menuRef.current &&
        !menuRef.current.contains(target)
      ) {
        setOpen(false);
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        setOpen(false);
        buttonRef.current?.focus();
        return;
      }
      if (menuRef.current && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
        const active = document.activeElement;
        if (active instanceof HTMLInputElement || active instanceof HTMLSelectElement) return;
        const items = Array.from(
          menuRef.current.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not([disabled]), [role="menuitemcheckbox"]:not([disabled])'),
        );
        if (items.length === 0) return;
        const idx = items.indexOf(active as HTMLButtonElement);
        e.preventDefault();
        const nextIdx = e.key === "ArrowDown" ? (idx + 1) % items.length : (idx - 1 + items.length) % items.length;
        items[nextIdx]?.focus();
        items[nextIdx]?.scrollIntoView({ block: "nearest" });
      }
    };

    const onRelayout = () => updateCoords();
    const onBlur = () => setOpen(false);

    document.addEventListener("mousedown", onPointerDown, true);
    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("scroll", onRelayout, true);
    window.addEventListener("resize", onRelayout);
    window.addEventListener("blur", onBlur);
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener("mousedown", onPointerDown, true);
      window.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("scroll", onRelayout, true);
      window.removeEventListener("resize", onRelayout);
      window.removeEventListener("blur", onBlur);
    };
  }, [open, updateCoords]);

  const triggerLabel =
    mode === "canvas"
      ? `${selectedSizeIds.length} size${selectedSizeIds.length === 1 ? "" : "s"}`
      : responsive
        ? "Responsive"
        : preset.label;

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        onClick={() => {
          if (!open) updateCoords();
          setOpen((v) => !v);
        }}
        onKeyDown={(e) => {
          if ((e.key === "ArrowDown" || e.key === "Enter" || e.key === " ") && !open) {
            e.preventDefault();
            updateCoords();
            setOpen(true);
          }
        }}
        aria-label={mode === "canvas" ? "Choose canvas sizes" : "Choose preview size"}
        aria-expanded={open}
        aria-haspopup="menu"
        title={mode === "canvas" ? "Choose canvas sizes" : `${preset.label} (${effectiveDims.width}×${effectiveDims.height})`}
        className={cn(
          "inline-flex shrink-0 items-center gap-1 rounded-md border border-hairline/60 bg-inset px-2 text-[11px] font-medium text-ink transition-colors hover:border-hairline hover:bg-raised-hover",
          compact ? "h-7 px-1.5" : "h-8",
        )}
      >
        <DeviceIcon className="h-3.5 w-3.5 shrink-0 text-ink-secondary" />
        <span className="max-w-[160px] truncate">{triggerLabel}</span>
        <ChevronDown className="h-3 w-3 shrink-0 text-ink-secondary" />
      </button>

      {open &&
        coords &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            aria-label={mode === "canvas" ? "Choose canvas sizes" : "Choose preview size"}
            style={{
              position: "fixed",
              top: `${coords.top}px`,
              right: `${coords.right}px`,
              zIndex: 60,
            }}
            className="w-72 max-h-[min(440px,calc(100vh-80px))] overflow-y-auto rounded-xl border border-hairline/60 bg-panel p-1.5 shadow-2xl animate-in fade-in zoom-in-95 duration-100"
          >
            {mode === "canvas" ? (
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-1 border-b border-hairline/40 px-1 pb-1.5">
                  <button
                    type="button"
                    onClick={() => onSetCanvasSizeIds?.([...DEFAULT_CANVAS_SIZE_IDS])}
                    className="rounded-md border border-hairline/60 bg-inset px-2 py-1 text-[10.5px] text-ink-secondary hover:bg-raised-hover hover:text-ink"
                  >
                    Default 4
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onSetCanvasSizeIds?.(
                        PREVIEW_SIZE_PRESETS.filter((p) => p.group === "phone").map((p) => p.id),
                      )
                    }
                    className="rounded-md border border-hairline/60 bg-inset px-2 py-1 text-[10.5px] text-ink-secondary hover:bg-raised-hover hover:text-ink"
                  >
                    All phones
                  </button>
                  <button
                    type="button"
                    onClick={() => onSetCanvasSizeIds?.(PREVIEW_SIZE_PRESETS.map((p) => p.id))}
                    className="rounded-md border border-hairline/60 bg-inset px-2 py-1 text-[10.5px] text-ink-secondary hover:bg-raised-hover hover:text-ink"
                  >
                    All sizes
                  </button>
                  {onReloadAllCanvas && (
                    <button
                      type="button"
                      onClick={() => {
                        onReloadAllCanvas();
                        setOpen(false);
                      }}
                      className="ml-auto inline-flex items-center gap-1 rounded-md border border-hairline/60 bg-inset px-2 py-1 text-[10.5px] text-ink-secondary hover:bg-raised-hover hover:text-ink"
                    >
                      <RotateCw className="h-3 w-3" />
                      Reload all
                    </button>
                  )}
                </div>
                {PREVIEW_SIZE_GROUPS.map((group) => (
                  <div key={group.group} className="mb-1 last:mb-0">
                    <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-ink-secondary">
                      {group.label}
                    </div>
                    {group.presets.map((item) => {
                      const checked = selectedSizeIds.includes(item.id);
                      return (
                        <button
                          key={item.id}
                          type="button"
                          role="menuitemcheckbox"
                          aria-checked={checked}
                          onClick={() => onToggleCanvasSizeId?.(item.id)}
                          className={cn(
                            "flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-left text-[11.5px] transition-colors",
                            checked
                              ? "bg-accent/15 font-medium text-ink"
                              : "text-ink-secondary hover:bg-raised-hover hover:text-ink",
                          )}
                        >
                          <span className="flex items-center gap-1.5">
                            <span
                              className={cn(
                                "flex h-3.5 w-3.5 items-center justify-center rounded border",
                                checked ? "border-accent bg-accent text-white" : "border-hairline",
                              )}
                            >
                              {checked && <Check className="h-2.5 w-2.5" />}
                            </span>
                            <span>{item.label}</span>
                          </span>
                          <span className="font-mono text-[10.5px] text-ink-secondary">
                            {item.width} × {item.height}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                ))}
              </div>
            ) : (
              <div>
                <button
                  type="button"
                  role="menuitem"
                  aria-selected={responsive}
                  onClick={() => {
                    onSelectPreset(RESPONSIVE_PREVIEW_SIZE_ID);
                    setOpen(false);
                    buttonRef.current?.focus();
                  }}
                  className={cn(
                    "mb-1.5 flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-[11.5px] transition-colors",
                    responsive ? "bg-accent/15 font-medium text-ink" : "text-ink-secondary hover:bg-raised-hover hover:text-ink",
                  )}
                >
                  <span className="flex items-center gap-1.5">
                    <MonitorSmartphone className="h-3.5 w-3.5" />
                    Responsive
                  </span>
                  <span className="text-[10.5px] text-ink-secondary">Fills area</span>
                </button>

                {PREVIEW_SIZE_GROUPS.map((group) => (
                  <div key={group.group} className="mb-1.5 last:mb-0">
                    <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-ink-secondary">
                      {group.label}
                    </div>
                    {group.presets.map((item) => {
                      const active = item.id === preset.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          role="menuitem"
                          aria-selected={active}
                          onClick={() => {
                            onSelectPreset(item.id);
                            setOpen(false);
                            buttonRef.current?.focus();
                          }}
                          className={cn(
                            "flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-left text-[11.5px] transition-colors",
                            active
                              ? "bg-accent/15 font-medium text-ink"
                              : "text-ink-secondary hover:bg-raised-hover hover:text-ink",
                          )}
                        >
                          <span>{item.label}</span>
                          <span className="font-mono text-[10.5px] text-ink-secondary">
                            {item.width} × {item.height}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                ))}

                <div className="mt-1 border-t border-hairline/50 pt-1.5">
                  <button
                    type="button"
                    role="menuitem"
                    aria-selected={preset.id === "custom"}
                    onClick={() => onSelectPreset("custom")}
                    className={cn(
                      "flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-left text-[11.5px] transition-colors",
                      preset.id === "custom"
                        ? "bg-accent/15 font-medium text-ink"
                        : "text-ink-secondary hover:bg-raised-hover hover:text-ink",
                    )}
                  >
                    <span>Custom size</span>
                    <span className="font-mono text-[10.5px] text-ink-secondary">
                      {customSize.width} × {customSize.height}
                    </span>
                  </button>
                  {preset.id === "custom" && (
                    <div className="mt-1.5 flex items-center gap-1.5 px-2 pb-1">
                      <input
                        type="number"
                        min={240}
                        max={3840}
                        value={customSize.width}
                        onChange={(e) =>
                          onChangeCustomSize({
                            ...customSize,
                            width: clampCustomDimension(Number(e.target.value)),
                          })
                        }
                        aria-label="Custom width"
                        className="h-7 w-20 rounded border border-hairline/70 bg-inset px-2 font-mono text-[11px] text-ink"
                      />
                      <span className="text-[11px] text-ink-secondary">×</span>
                      <input
                        type="number"
                        min={240}
                        max={3840}
                        value={customSize.height}
                        onChange={(e) =>
                          onChangeCustomSize({
                            ...customSize,
                            height: clampCustomDimension(Number(e.target.value)),
                          })
                        }
                        aria-label="Custom height"
                        className="h-7 w-20 rounded border border-hairline/70 bg-inset px-2 font-mono text-[11px] text-ink"
                      />
                    </div>
                  )}
                </div>

                {/* Rotate & Zoom inside Size menu */}
                <div className="mt-1.5 flex items-center justify-between gap-2 border-t border-hairline/50 px-2 pt-2 pb-1">
                  <button
                    type="button"
                    disabled={!preset.rotatable}
                    onClick={onToggleRotated}
                    aria-pressed={rotated}
                    className={cn(
                      "inline-flex h-7 items-center gap-1.5 rounded-md border px-2 text-[11px] font-medium transition-colors disabled:opacity-40",
                      rotated
                        ? "border-accent/40 bg-accent/15 text-accent"
                        : "border-hairline/60 bg-inset text-ink-secondary hover:text-ink",
                    )}
                  >
                    <ArrowLeftRight className="h-3 w-3" />
                    Rotate
                  </button>

                  <div className="flex items-center gap-1">
                    <span className="text-[10.5px] text-ink-secondary">Zoom</span>
                    <select
                      value={zoom}
                      disabled={responsive}
                      onChange={(e) => onChangeZoom(e.target.value as PreviewZoomMode)}
                      aria-label="Preview zoom level"
                      className="h-7 rounded-md border border-hairline/60 bg-inset px-1.5 text-[11px] text-ink focus:border-accent/60 focus:outline-none disabled:opacity-40"
                    >
                      {PREVIEW_ZOOM_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>
            )}
          </div>,
          document.body,
        )}
    </>
  );
}

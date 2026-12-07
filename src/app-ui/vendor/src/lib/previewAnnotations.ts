// Pure logic for Preview document annotations (Z's spec: design--preview-comments.md).
// DOM work lives in previewAnnotationsDom.ts; React UI in components/preview-comments/.

import type { PreviewComment, PreviewCommentAnchor } from "./previewCommentsStore";
import type { PreviewFileKind } from "./mobilePreviewUrl";

export type AnnotationMode = "select" | "text" | "box" | "pin";

/** Viewers whose text lives in the app DOM (PDF through its pdf.js text layer). */
const TEXT_CAPABLE: ReadonlySet<string> = new Set(["markdown", "document", "text", "code", "pdf"]);

/**
 * Whether a viewer can take text comments. A live HTML page needs the page
 * bridge (desktop webview); a spreadsheet needs its cell-range selection source.
 */
export function isTextCommentCapable(
  fileType: PreviewFileKind | undefined,
  options: { htmlSource?: boolean; liveBridge?: boolean; selectionSource?: boolean } = {},
): boolean {
  if (options.selectionSource) return true;
  if (fileType === "html") return Boolean(options.htmlSource || options.liveBridge);
  return Boolean(fileType && TEXT_CAPABLE.has(fileType));
}

/** Single-key tool shortcuts (V/C/R/P). Returns null for keys that aren't tools. */
export function modeForShortcut(
  event: { key: string; metaKey?: boolean; ctrlKey?: boolean; altKey?: boolean },
  textCapable: boolean,
): AnnotationMode | null {
  if (event.metaKey || event.ctrlKey || event.altKey) return null;
  switch (event.key.toLowerCase()) {
    case "v":
      return "select";
    case "c":
      return textCapable ? "text" : null;
    case "r":
      return "box";
    case "p":
      return "pin";
    default:
      return null;
  }
}

export type EscapeStep = "close-popover" | "exit-mode" | "clear-selection" | "close-drawer" | null;

/** Escape priority chain (spec §7): popover/edit → armed tool → drawer selection → drawer → fall through. */
export function nextEscapeStep(state: { popoverOpen: boolean; mode: AnnotationMode; drawerOpen: boolean; selectionCount?: number }): EscapeStep {
  if (state.popoverOpen) return "close-popover";
  if (state.mode !== "select") return "exit-mode";
  if (state.drawerOpen && (state.selectionCount ?? 0) > 0) return "clear-selection";
  if (state.drawerOpen) return "close-drawer";
  return null;
}

export type ToolbarDensity = "wide" | "medium" | "compact";

export function toolbarDensity(width: number): ToolbarDensity {
  if (width >= 720) return "wide";
  if (width >= 480) return "medium";
  return "compact";
}

export type DrawerLayout = "docked" | "slide-over" | "full";

export function drawerLayout(width: number): DrawerLayout {
  if (width >= 760) return "docked";
  if (width >= 360) return "slide-over";
  return "full";
}

/** Display numbers (#1, #2, …) follow creation order and stay stable when comments are resolved. */
export function commentNumbers(comments: readonly PreviewComment[]): Map<string, number> {
  const ordered = [...comments].sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id));
  return new Map(ordered.map((c, i) => [c.id, i + 1]));
}

export const MIN_BOX_PX = 12;

export interface ContentFrame {
  /** Size of the annotated content in px (scroll size when it scrolls). */
  width: number;
  height: number;
}

/**
 * Turns a drag in content pixels into a normalized area anchor. Returns null for drags
 * smaller than 12 × 12 px (spec §5.2), which cancel without a popover.
 */
export function areaFromDrag(
  start: { x: number; y: number },
  end: { x: number; y: number },
  frame: ContentFrame,
  page?: number,
): Extract<PreviewCommentAnchor, { kind: "area" }> | null {
  const left = Math.max(0, Math.min(start.x, end.x));
  const top = Math.max(0, Math.min(start.y, end.y));
  const right = Math.min(frame.width, Math.max(start.x, end.x));
  const bottom = Math.min(frame.height, Math.max(start.y, end.y));
  if (right - left < MIN_BOX_PX || bottom - top < MIN_BOX_PX || frame.width <= 0 || frame.height <= 0) return null;
  const anchor: Extract<PreviewCommentAnchor, { kind: "area" }> = {
    kind: "area",
    x: round(left / frame.width),
    y: round(top / frame.height),
    width: round((right - left) / frame.width),
    height: round((bottom - top) / frame.height),
  };
  if (page !== undefined) anchor.page = page;
  return anchor;
}

export function pinFromPoint(
  point: { x: number; y: number },
  frame: ContentFrame,
  page?: number,
): Extract<PreviewCommentAnchor, { kind: "pin" }> | null {
  if (frame.width <= 0 || frame.height <= 0) return null;
  const anchor: Extract<PreviewCommentAnchor, { kind: "pin" }> = {
    kind: "pin",
    x: round(clamp01(point.x / frame.width)),
    y: round(clamp01(point.y / frame.height)),
  };
  if (page !== undefined) anchor.page = page;
  return anchor;
}

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));
const round = (n: number) => Math.round(n * 10_000) / 10_000;

// ── Text anchoring ─────────────────────────────────────────────────────────
// Selections are matched on text with whitespace removed: Selection.toString()
// inserts newlines between blocks that the DOM's text nodes don't contain, and
// editors re-wrap text, so whitespace is the least stable part of a quote.

export const stripWhitespace = (text: string) => text.replace(/\s+/g, "");

/**
 * Finds the quote in `haystack` (already whitespace-stripped) and returns
 * [start, end) indices, preferring the occurrence whose surrounding text best
 * matches the stored prefix/suffix. Returns null when the quote isn't present.
 */
export function locateQuote(
  haystack: string,
  anchor: { quote: string; prefix?: string; suffix?: string },
): [number, number] | null {
  const needle = stripWhitespace(anchor.quote);
  if (!needle) return null;
  const prefix = stripWhitespace(anchor.prefix ?? "");
  const suffix = stripWhitespace(anchor.suffix ?? "");
  let best: [number, number] | null = null;
  let bestScore = -1;
  for (let at = haystack.indexOf(needle); at >= 0; at = haystack.indexOf(needle, at + 1)) {
    const score = sharedSuffix(haystack.slice(Math.max(0, at - prefix.length), at), prefix)
      + sharedPrefix(haystack.slice(at + needle.length, at + needle.length + suffix.length), suffix);
    if (score > bestScore) {
      bestScore = score;
      best = [at, at + needle.length];
      if (score === prefix.length + suffix.length) break;
    }
  }
  return best;
}

function sharedSuffix(a: string, b: string): number {
  let n = 0;
  while (n < a.length && n < b.length && a[a.length - 1 - n] === b[b.length - 1 - n]) n++;
  return n;
}

function sharedPrefix(a: string, b: string): number {
  let n = 0;
  while (n < a.length && n < b.length && a[n] === b[n]) n++;
  return n;
}

/** A selection is worth a comment when it has at least 2 non-whitespace characters (spec §4.1). */
export function isCommentableSelection(text: string): boolean {
  return stripWhitespace(text).length >= 2;
}

/** Places a floating chip/popover near a rect inside a container, flipping below when too close to the top. */
export function placeNear(
  rect: { left: number; top: number; width: number; height: number },
  container: { width: number; height: number },
  size: { width: number; height: number },
  gap = 8,
): { left: number; top: number } {
  const pad = 8;
  let top = rect.top - size.height - gap;
  if (rect.top < 44 || top < pad) top = rect.top + rect.height + gap;
  top = Math.max(pad, Math.min(top, container.height - size.height - pad));
  const centered = rect.left + rect.width / 2 - size.width / 2;
  const left = Math.max(pad, Math.min(centered, container.width - size.width - pad));
  return { left, top };
}

// ── Anchoring to content surfaces ──────────────────────────────────────────
// Boxes and pins are stored 0–1 of the content they were drawn on (a PDF page,
// an image, a document's scrollable content, a live page's document), never of
// the screen, so they follow scroll, zoom and resize.

/** A content surface in stage px: where its full box sits right now (may extend past the viewport). */
export interface SurfaceBox {
  left: number;
  top: number;
  width: number;
  height: number;
  /** 1-based PDF/document page this surface is. */
  page?: number;
}

/** Stage px rect of an area/pin anchor on its surface (pins get a zero-size rect at the point). */
export function anchorRectOnSurface(
  anchor: { x: number; y: number; width?: number; height?: number },
  box: SurfaceBox,
): { left: number; top: number; width: number; height: number } {
  return {
    left: box.left + anchor.x * box.width,
    top: box.top + anchor.y * box.height,
    width: (anchor.width ?? 0) * box.width,
    height: (anchor.height ?? 0) * box.height,
  };
}

/** Converts stage px points to a normalized area on `box` (null when under 12 × 12 px). */
export function areaOnSurface(
  start: { x: number; y: number },
  end: { x: number; y: number },
  box: SurfaceBox,
): Extract<PreviewCommentAnchor, { kind: "area" }> | null {
  return areaFromDrag(
    { x: start.x - box.left, y: start.y - box.top },
    { x: end.x - box.left, y: end.y - box.top },
    box,
    box.page,
  );
}

export function pinOnSurface(point: { x: number; y: number }, box: SurfaceBox): Extract<PreviewCommentAnchor, { kind: "pin" }> | null {
  return pinFromPoint({ x: point.x - box.left, y: point.y - box.top }, box, box.page);
}

/** The page under a point, or the nearest page vertically (gaps between PDF pages). */
export function pageBoxAt(pages: readonly SurfaceBox[], point: { x: number; y: number }): SurfaceBox | null {
  let best: SurfaceBox | null = null;
  let bestDistance = Infinity;
  for (const page of pages) {
    const dy = point.y < page.top ? page.top - point.y : point.y > page.top + page.height ? point.y - page.top - page.height : 0;
    const dx = point.x < page.left ? page.left - point.x : point.x > page.left + page.width ? point.x - page.left - page.width : 0;
    const distance = dy * 10 + dx;
    if (distance < bestDistance) {
      best = page;
      bestDistance = distance;
    }
  }
  return best;
}

/**
 * A live page's document in host px. The guest reports CSS px; the webview may be
 * zoomed, so scale by how wide the frame is on screen versus the guest viewport.
 */
export function guestDocumentBox(
  frame: { left: number; top: number; width: number; height: number },
  metrics: { scrollX: number; scrollY: number; scrollWidth: number; scrollHeight: number; innerWidth: number },
): SurfaceBox {
  const scale = metrics.innerWidth > 0 ? frame.width / metrics.innerWidth : 1;
  return {
    left: frame.left - metrics.scrollX * scale,
    top: frame.top - metrics.scrollY * scale,
    width: Math.max(metrics.scrollWidth, metrics.innerWidth) * scale,
    height: metrics.scrollHeight * scale,
  };
}

// ── Text context ───────────────────────────────────────────────────────────

export interface TextSegment {
  text: string;
  /** App UI (buttons, toolbars, hints) that must never leak into a quote's context. */
  chrome?: boolean;
}

/**
 * Up to `size` characters of document text before and after a selection, from
 * text segments in document order. `before`/`after` are the segment lists on
 * each side of the selection; chrome segments are skipped.
 */
export function contextFromSegments(
  before: readonly TextSegment[],
  after: readonly TextSegment[],
  size = 32,
): { prefix?: string; suffix?: string } {
  const join = (segments: readonly TextSegment[]) => segments.filter((s) => !s.chrome).map((s) => s.text).join("");
  const prefix = join(before).replace(/\s+/g, " ").slice(-size);
  const suffix = join(after).replace(/\s+/g, " ").slice(0, size);
  return {
    ...(prefix.trim() ? { prefix } : {}),
    ...(suffix.trim() ? { suffix } : {}),
  };
}

// ── Spreadsheet ranges ─────────────────────────────────────────────────────

/** Column index (0-based) to letters: 0 → A, 25 → Z, 26 → AA. */
export function columnName(index: number): string {
  let name = "";
  for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) name = String.fromCharCode(65 + ((n - 1) % 26)) + name;
  return name;
}

export function a1Range(range: { startRow: number; startColumn: number; endRow: number; endColumn: number }): string {
  const start = `${columnName(range.startColumn)}${range.startRow + 1}`;
  const end = `${columnName(range.endColumn)}${range.endRow + 1}`;
  return start === end ? start : `${start}:${end}`;
}

/**
 * A text anchor for a selected cell or range: the quote is the cells' values
 * (tab/newline separated, as when copied), the heading names the sheet and range.
 */
export function sheetRangeAnchor(input: {
  sheetName: string;
  range: { startRow: number; startColumn: number; endRow: number; endColumn: number };
  values: ReadonlyArray<ReadonlyArray<unknown>>;
}): Extract<PreviewCommentAnchor, { kind: "text" }> {
  const ref = a1Range(input.range);
  const text = input.values
    .map((row) => row.map((v) => (v === null || v === undefined ? "" : String(v))).join("\t"))
    .join("\n")
    .trim();
  return {
    kind: "text",
    quote: (text || ref).slice(0, 4000),
    heading: `${input.sheetName}!${ref}`.slice(0, 300),
  };
}

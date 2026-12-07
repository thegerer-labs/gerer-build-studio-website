// DOM side of Preview annotations: anchoring text selections, re-finding them
// as highlight ranges, and mapping box/pin anchors to the scrolling content.

import type { PreviewCommentAnchor } from "./previewCommentsStore";
import {
  contextFromSegments,
  guestDocumentBox,
  locateQuote,
  pageBoxAt,
  stripWhitespace,
  type SurfaceBox,
  type TextSegment,
} from "./previewAnnotations";

type TextAnchor = Extract<PreviewCommentAnchor, { kind: "text" }>;

/** Marks app chrome inside the stage (overlay, chips, toolbars) that must never be anchored or highlighted. */
export const ANNOTATION_CHROME_ATTR = "data-annotation-chrome";

const CONTEXT_CHARS = 32;
const MAX_INDEX_CHARS = 2_000_000;

/** A PDF/document page inside a viewer: `data-annotation-page="<1-based page>"`. */
export const ANNOTATION_PAGE_ATTR = "data-annotation-page";
/** The one content element boxes/pins attach to when there are no pages (e.g. the image). */
export const ANNOTATION_SURFACE_ATTR = "data-annotation-surface";

function isChrome(node: Node): boolean {
  const el = node.nodeType === Node.ELEMENT_NODE ? (node as Element) : node.parentElement;
  return Boolean(el?.closest(`[${ANNOTATION_CHROME_ATTR}]`));
}

// Viewer UI whose text must never end up in a quote's context (e.g. Markdown's
// "Read / Edit" toggle above the document — Dell smoke check).
const UI_TEXT_SELECTOR = [
  `[${ANNOTATION_CHROME_ATTR}]`,
  "button",
  "input",
  "textarea",
  "select",
  "label",
  '[role="toolbar"]',
  '[role="tablist"]',
  '[role="radiogroup"]',
  '[role="menu"]',
  '[role="status"]',
  '[aria-hidden="true"]',
  ".cm-gutters",
].join(", ");

function isUiText(node: Node): boolean {
  const el = node.nodeType === Node.ELEMENT_NODE ? (node as Element) : node.parentElement;
  return Boolean(el?.closest(UI_TEXT_SELECTOR));
}

export interface TextIndex {
  /** Whitespace-stripped text of the root. */
  text: string;
  nodes: Text[];
  /** For each char of `text`: index into `nodes` and the offset inside that node. */
  nodeAt: Int32Array;
  offsetAt: Int32Array;
}

export function buildTextIndex(root: Element): TextIndex | null {
  const nodes: Text[] = [];
  const chars: string[] = [];
  const nodeAt: number[] = [];
  const offsetAt: number[] = [];
  const walker = root.ownerDocument.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode: (node) => (isChrome(node) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
  });
  for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
    const value = node.data;
    const index = nodes.push(node) - 1;
    for (let i = 0; i < value.length; i++) {
      if (/\s/.test(value[i])) continue;
      chars.push(value[i]);
      nodeAt.push(index);
      offsetAt.push(i);
    }
    if (chars.length > MAX_INDEX_CHARS) return null;
  }
  return { text: chars.join(""), nodes, nodeAt: Int32Array.from(nodeAt), offsetAt: Int32Array.from(offsetAt) };
}

export function rangeForTextAnchor(index: TextIndex, anchor: TextAnchor): Range | null {
  const found = locateQuote(index.text, anchor);
  if (!found) return null;
  const [start, end] = found;
  const doc = index.nodes[0]?.ownerDocument;
  if (!doc) return null;
  const range = doc.createRange();
  range.setStart(index.nodes[index.nodeAt[start]], index.offsetAt[start]);
  range.setEnd(index.nodes[index.nodeAt[end - 1]], index.offsetAt[end - 1] + 1);
  return range;
}

/** The current selection inside `root`, if any and not inside app chrome. */
export function selectionRangeIn(root: Element): Range | null {
  const selection = root.ownerDocument.getSelection();
  if (!selection || selection.rangeCount === 0 || selection.isCollapsed) return null;
  const range = selection.getRangeAt(0);
  if (!root.contains(range.commonAncestorContainer) || isChrome(range.commonAncestorContainer)) return null;
  return range;
}

/** Text segments of `root` before and after `range`, in document order, chrome marked. */
function segmentsAround(root: Element, range: Range): { before: TextSegment[]; after: TextSegment[] } {
  const before: TextSegment[] = [];
  const after: TextSegment[] = [];
  const walker = root.ownerDocument.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
    const chrome = isUiText(node);
    if (node === range.startContainer) before.push({ text: node.data.slice(0, range.startOffset), chrome });
    else if (range.comparePoint(node, 0) < 0 && !range.intersectsNode(node)) before.push({ text: node.data, chrome });
    if (node === range.endContainer) after.push({ text: node.data.slice(range.endOffset), chrome });
    else if (range.comparePoint(node, 0) > 0) after.push({ text: node.data, chrome });
  }
  return { before, after };
}

/** The nearest element that scrolls the content around `node`, within `stage`. */
function scrollParentWithin(stage: Element, node: Node): Element {
  for (let el = node.parentElement; el && el !== stage; el = el.parentElement) {
    if (scrollsY(el)) return el;
  }
  return stage;
}

function nearestHeading(root: Element, at: Node): string | undefined {
  let found: string | undefined;
  for (const heading of Array.from(root.querySelectorAll("h1, h2, h3, h4, h5, h6"))) {
    // DOCUMENT_POSITION_FOLLOWING: `at` comes after this heading.
    if (heading.compareDocumentPosition(at) & Node.DOCUMENT_POSITION_FOLLOWING || heading.contains(at)) {
      const text = heading.textContent?.trim();
      if (text) found = text;
    } else {
      break;
    }
  }
  return found;
}

/** CodeMirror (CodeView, Markdown source) knows real line numbers; ask it lazily so the module stays in CodeView's chunk. */
async function codeMirrorLines(range: Range): Promise<{ lineStart: number; lineEnd: number } | null> {
  const start = range.startContainer.parentElement?.closest(".cm-editor");
  if (!start) return null;
  try {
    const { EditorView } = await import("@codemirror/view");
    const view = EditorView.findFromDOM(start as HTMLElement);
    if (!view) return null;
    const from = view.posAtDOM(range.startContainer, range.startOffset);
    const to = view.posAtDOM(range.endContainer, range.endOffset);
    return { lineStart: view.state.doc.lineAt(from).number, lineEnd: view.state.doc.lineAt(Math.max(from, to - 1)).number };
  } catch {
    return null;
  }
}

/** Builds a text anchor (quote, ~32 chars of context, heading, lines) from a live selection range. */
export async function textAnchorFromRange(stage: Element, range: Range): Promise<TextAnchor | null> {
  const quote = range.toString().trim();
  if (stripWhitespace(quote).length < 2) return null;
  const anchor: TextAnchor = { kind: "text", quote: quote.slice(0, 4000) };
  // Context comes from the document's own scrolling content, never the viewer UI around it.
  const root = scrollParentWithin(stage, range.commonAncestorContainer);
  const { before, after } = segmentsAround(root, range);
  Object.assign(anchor, contextFromSegments(before, after, CONTEXT_CHARS));
  const pageEl = (range.startContainer instanceof Element ? range.startContainer : range.startContainer.parentElement)
    ?.closest(`[${ANNOTATION_PAGE_ATTR}]`);
  const page = Number(pageEl?.getAttribute(ANNOTATION_PAGE_ATTR));
  if (Number.isInteger(page) && page > 0) anchor.page = page;
  const heading = nearestHeading(root, range.startContainer);
  if (heading) anchor.heading = heading.slice(0, 300);
  const lines = await codeMirrorLines(range);
  if (lines) {
    anchor.lineStart = lines.lineStart;
    anchor.lineEnd = lines.lineEnd;
  }
  return anchor;
}

// ── CSS Custom Highlights ──────────────────────────────────────────────────

type HighlightRegistry = Map<string, unknown>;
type HighlightCtor = new (...ranges: Range[]) => unknown;

function registry(): { highlights: HighlightRegistry; Highlight: HighlightCtor } | null {
  const css = (globalThis as { CSS?: { highlights?: HighlightRegistry } }).CSS;
  const Highlight = (globalThis as { Highlight?: HighlightCtor }).Highlight;
  if (!css?.highlights || !Highlight) return null;
  return { highlights: css.highlights, Highlight };
}

// Highlight names are global, but every open Preview tab has its own shell, so
// each owner's ranges are kept apart and the union is painted.
const highlightOwners = new Map<string, Map<object, Range[]>>();

/** Paints `owner`'s ranges with `::highlight(name)` (styles.css). Passing [] clears that owner's share. */
export function paintHighlight(name: string, owner: object, ranges: Range[]): void {
  const owners = highlightOwners.get(name) ?? new Map<object, Range[]>();
  if (ranges.length) owners.set(owner, ranges);
  else owners.delete(owner);
  highlightOwners.set(name, owners);
  const api = registry();
  if (!api) return;
  const all = [...owners.values()].flat();
  if (all.length) api.highlights.set(name, new api.Highlight(...all));
  else api.highlights.delete(name);
}

// ── Box / pin coordinates ──────────────────────────────────────────────────

function scrollsY(el: Element): boolean {
  if (el.scrollHeight <= el.clientHeight + 1) return false;
  const overflow = getComputedStyle(el).overflowY;
  return overflow === "auto" || overflow === "scroll";
}

/**
 * The element whose scrolling moves the document content: the largest
 * vertically scrollable element in the stage (DocEditor page, CodeMirror
 * scroller, image area…). Null for webview/iframe/canvas viewers, where
 * anchors are relative to the stage itself.
 */
export function findContentScroller(stage: Element): HTMLElement | null {
  let best: HTMLElement | null = null;
  let bestArea = 0;
  for (const el of Array.from(stage.querySelectorAll<HTMLElement>("*"))) {
    if (isChrome(el) || !scrollsY(el)) continue;
    const area = el.clientWidth * el.clientHeight;
    if (area > bestArea) {
      best = el;
      bestArea = area;
    }
  }
  return best;
}

export interface ContentGeometry {
  /** Content frame size in px (scroll size for a scroller). */
  width: number;
  height: number;
  /** Where content (0,0) sits, in stage-relative px, right now. */
  originX: number;
  originY: number;
  /** Visible clip of the content, stage-relative. */
  clip: { left: number; top: number; width: number; height: number };
}

export function contentGeometry(stage: Element, scroller: HTMLElement | null): ContentGeometry {
  const stageRect = stage.getBoundingClientRect();
  if (!scroller || !scroller.isConnected) {
    return {
      width: stageRect.width,
      height: stageRect.height,
      originX: 0,
      originY: 0,
      clip: { left: 0, top: 0, width: stageRect.width, height: stageRect.height },
    };
  }
  const rect = scroller.getBoundingClientRect();
  const left = rect.left - stageRect.left + scroller.clientLeft;
  const top = rect.top - stageRect.top + scroller.clientTop;
  return {
    width: Math.max(scroller.scrollWidth, scroller.clientWidth),
    height: Math.max(scroller.scrollHeight, scroller.clientHeight),
    originX: left - scroller.scrollLeft,
    originY: top - scroller.scrollTop,
    clip: { left, top, width: scroller.clientWidth, height: scroller.clientHeight },
  };
}

// ── Content surfaces (boxes & pins follow the content) ───────────────────────

export interface GuestMetrics {
  scrollX: number;
  scrollY: number;
  scrollWidth: number;
  scrollHeight: number;
  innerWidth: number;
  innerHeight: number;
}

export interface StageSurfaces {
  /** Visible area anchors are clipped to, stage px. */
  clip: { left: number; top: number; width: number; height: number };
  /** The surface an anchor is normalized against (null when its page isn't rendered). */
  boxFor: (anchor: { page?: number }) => SurfaceBox | null;
  /** The surface under a stage point, for drawing. */
  boxAt: (point: { x: number; y: number }) => SurfaceBox | null;
}

function relRect(el: Element, stageRect: DOMRect) {
  const r = el.getBoundingClientRect();
  return { left: r.left - stageRect.left, top: r.top - stageRect.top, width: r.width, height: r.height };
}

/**
 * Resolves where box/pin anchors live in this viewer, in priority order:
 * PDF pages → the image surface → a live page's document (guest metrics) →
 * the scrolling document content → the stage itself (canvas viewers).
 */
export function stageSurfaces(
  stage: Element,
  scroller: HTMLElement | null,
  guest: { frame: Element; metrics: GuestMetrics } | null,
): StageSurfaces {
  const stageRect = stage.getBoundingClientRect();
  const stageBox = { left: 0, top: 0, width: stageRect.width, height: stageRect.height };
  const geo = scroller?.isConnected ? contentGeometry(stage, scroller) : null;
  const clip = geo?.clip ?? (guest ? relRect(guest.frame, stageRect) : stageBox);

  const pageEls = Array.from(stage.querySelectorAll(`[${ANNOTATION_PAGE_ATTR}]`)).filter((el) => !isChrome(el));
  if (pageEls.length) {
    const pages = pageEls.map((el) => ({ ...relRect(el, stageRect), page: Number(el.getAttribute(ANNOTATION_PAGE_ATTR)) || 1 }));
    return {
      clip,
      boxFor: (anchor) => pages.find((p) => p.page === (anchor.page ?? 1)) ?? null,
      boxAt: (point) => pageBoxAt(pages, point),
    };
  }
  const surface = stage.querySelector(`[${ANNOTATION_SURFACE_ATTR}]`);
  if (surface && !isChrome(surface)) {
    const box = relRect(surface, stageRect);
    return { clip, boxFor: () => box, boxAt: () => box };
  }
  if (guest) {
    const box = guestDocumentBox(relRect(guest.frame, stageRect), guest.metrics);
    return { clip, boxFor: () => box, boxAt: () => box };
  }
  const box = geo ? { left: geo.originX, top: geo.originY, width: geo.width, height: geo.height } : stageBox;
  return { clip, boxFor: () => box, boxAt: () => box };
}

/** Text of every comment highlight currently painted inside `root` (comment pills wait for theirs before scrolling). */
export function paintedHighlightTexts(root: Element): string[] {
  const out: string[] = [];
  for (const name of ["gbs-comment", "gbs-comment-active", "gbs-comment-resolved"]) {
    for (const ranges of highlightOwners.get(name)?.values() ?? []) {
      for (const range of ranges) {
        const node = range.startContainer;
        if (node.isConnected && root.contains(node)) out.push(range.toString());
      }
    }
  }
  return out;
}

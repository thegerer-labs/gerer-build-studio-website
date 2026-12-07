// Document comments for Studio Preview: shared types, validation and the
// Buddy handoff formatter. Pure (no Node imports) so the renderer and the
// harness server use the same rules. The file store lives in preview-comments.ts.

export type PreviewCommentAnchor =
  | {
      kind: "text";
      /** The exact selected text. */
      quote: string;
      /** A little text before/after the quote, to find it again after edits. */
      prefix?: string;
      suffix?: string;
      /** Character offsets in the document's plain text. */
      startOffset?: number;
      endOffset?: number;
      /** 1-based source lines (code, Markdown, HTML source). */
      lineStart?: number;
      lineEnd?: number;
      /** Nearest heading above the selection. */
      heading?: string;
      page?: number;
    }
  | {
      kind: "area";
      /** Normalized 0–1 against the page (or the whole document when no page), so boxes scale with zoom. */
      x: number;
      y: number;
      width: number;
      height: number;
      page?: number;
      /** Audio/video: seconds into the media. */
      time?: number;
    }
  | { kind: "pin"; x: number; y: number; page?: number; time?: number }
  | { kind: "general"; time?: number };

export type PreviewCommentStatus = "open" | "resolved";

/** Who wrote a comment or reply. Missing means the user (older comments). */
export type PreviewCommentAuthorKind = "user" | "buddy";

export interface PreviewCommentReply {
  id: string;
  body: string;
  author?: string;
  authorKind?: PreviewCommentAuthorKind;
  /** Set for Buddy replies, so the UI can show that Buddy's avatar. */
  authorBotId?: string;
  createdAt: number;
}

export interface PreviewComment {
  id: string;
  anchor: PreviewCommentAnchor;
  body: string;
  status: PreviewCommentStatus;
  author?: string;
  authorKind?: PreviewCommentAuthorKind;
  /** Set for comments a Buddy wrote through the comment tools. */
  authorBotId?: string;
  /** Short thread under the comment (Buddy answers, follow-ups). */
  replies?: PreviewCommentReply[];
  createdAt: number;
  updatedAt: number;
  resolvedAt?: number;
}

export interface PreviewCommentDocument {
  projectId: string;
  path: string;
  comments: PreviewComment[];
}

export const MAX_COMMENT_BODY_CHARS = 10_000;
export const MAX_COMMENT_QUOTE_CHARS = 4_000;
const MAX_CONTEXT_CHARS = 200;
const MAX_HEADING_CHARS = 300;

export class PreviewCommentError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = "PreviewCommentError";
    this.status = status;
  }
}

function bad(message: string): never {
  throw new PreviewCommentError(400, message);
}

function unit(value: unknown, name: string): number {
  if (typeof value !== "number" || !Number.isFinite(value)) bad(`${name} must be a number between 0 and 1`);
  return Math.min(1, Math.max(0, value));
}

function positiveInt(value: unknown, name: string): number | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== "number" || !Number.isInteger(value) || value < 0) bad(`${name} must be a whole number`);
  return value;
}

function mediaTime(value: unknown): number | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) bad("time must be seconds (0 or more)");
  return Math.round(value * 1000) / 1000;
}

/** 84.2 → "01:24", 3725 → "1:02:05". */
export function formatMediaTime(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const two = (n: number) => String(n).padStart(2, "0");
  return h ? `${h}:${two(m)}:${two(s)}` : `${two(m)}:${two(s)}`;
}

function optionalText(value: unknown, name: string, max: number): string | undefined {
  if (value === undefined || value === null || value === "") return undefined;
  if (typeof value !== "string") bad(`${name} must be text`);
  return value.slice(0, max);
}

/** Validates an untrusted anchor and returns a clean copy (unknown keys dropped, coordinates clamped to 0–1). */
export function normalizeCommentAnchor(raw: unknown): PreviewCommentAnchor {
  if (!raw || typeof raw !== "object") bad("anchor is required");
  const a = raw as Record<string, unknown>;
  const page = positiveInt(a.page, "page");
  const time = mediaTime(a.time);
  const withPage = <T extends object>(anchor: T) => ({ ...anchor, ...(page !== undefined ? { page } : {}), ...(time !== undefined ? { time } : {}) });
  switch (a.kind) {
    case "general":
      return time !== undefined ? { kind: "general", time } : { kind: "general" };
    case "pin":
      return withPage({ kind: "pin" as const, x: unit(a.x, "x"), y: unit(a.y, "y") });
    case "area": {
      const x = unit(a.x, "x");
      const y = unit(a.y, "y");
      const width = Math.min(unit(a.width, "width"), 1 - x);
      const height = Math.min(unit(a.height, "height"), 1 - y);
      if (width <= 0 || height <= 0) bad("An area needs a width and height");
      return withPage({ kind: "area" as const, x, y, width, height });
    }
    case "text": {
      if (typeof a.quote !== "string" || !a.quote.trim()) bad("A text comment needs the selected text");
      const anchor: Extract<PreviewCommentAnchor, { kind: "text" }> = {
        kind: "text",
        quote: a.quote.slice(0, MAX_COMMENT_QUOTE_CHARS),
      };
      const prefix = optionalText(a.prefix, "prefix", MAX_CONTEXT_CHARS);
      const suffix = optionalText(a.suffix, "suffix", MAX_CONTEXT_CHARS);
      const heading = optionalText(a.heading, "heading", MAX_HEADING_CHARS);
      const startOffset = positiveInt(a.startOffset, "startOffset");
      const endOffset = positiveInt(a.endOffset, "endOffset");
      const lineStart = positiveInt(a.lineStart, "lineStart");
      const lineEnd = positiveInt(a.lineEnd, "lineEnd");
      if (prefix !== undefined) anchor.prefix = prefix;
      if (suffix !== undefined) anchor.suffix = suffix;
      if (heading !== undefined) anchor.heading = heading;
      if (startOffset !== undefined) anchor.startOffset = startOffset;
      if (endOffset !== undefined) {
        if (startOffset !== undefined && endOffset < startOffset) bad("endOffset is before startOffset");
        anchor.endOffset = endOffset;
      }
      if (lineStart !== undefined) anchor.lineStart = lineStart;
      if (lineEnd !== undefined) {
        if (lineStart !== undefined && lineEnd < lineStart) bad("lineEnd is before lineStart");
        anchor.lineEnd = lineEnd;
      }
      if (page !== undefined) anchor.page = page;
      return anchor;
    }
    default:
      bad("anchor.kind must be text, area, pin or general");
  }
}

export function normalizeCommentBody(raw: unknown): string {
  if (typeof raw !== "string") bad("body must be text");
  const body = raw.trim();
  if (!body) bad("A comment can't be empty");
  if (body.length > MAX_COMMENT_BODY_CHARS) bad(`A comment can be at most ${MAX_COMMENT_BODY_CHARS} characters`);
  return body;
}

// ── Buddy handoff ───────────────────────────────────────────────────────────

const pct = (n: number) => `${Math.round(n * 100)}%`;

function oneLine(text: string, max: number): string {
  const flat = text.replace(/\s+/g, " ").trim();
  return flat.length > max ? `${flat.slice(0, max - 1)}…` : flat;
}

/** A short human description of where a comment points, e.g. `Lines 12–14 · under "Chapter 2"`. */
export function describeCommentAnchor(anchor: PreviewCommentAnchor): string {
  const pagePart = (page?: number) => (page !== undefined ? `Page ${page} · ` : "");
  const at = "time" in anchor && anchor.time !== undefined ? `At ${formatMediaTime(anchor.time)} · ` : "";
  switch (anchor.kind) {
    case "general":
      return at ? `${at}Whole file` : "Whole document";
    case "pin":
      return `${at}${pagePart(anchor.page)}Pin at ${pct(anchor.x)} across, ${pct(anchor.y)} down`;
    case "area":
      return `${at}${pagePart(anchor.page)}Box from ${pct(anchor.x)} across, ${pct(anchor.y)} down, ${pct(anchor.width)} wide × ${pct(anchor.height)} tall`;
    case "text": {
      const parts: string[] = [];
      if (anchor.page !== undefined) parts.push(`Page ${anchor.page}`);
      if (anchor.lineStart !== undefined) {
        const end = anchor.lineEnd ?? anchor.lineStart;
        parts.push(end === anchor.lineStart ? `Line ${anchor.lineStart}` : `Lines ${anchor.lineStart}–${end}`);
      }
      if (anchor.heading) parts.push(`under "${oneLine(anchor.heading, 80)}"`);
      return parts.length ? `Selected text · ${parts.join(" · ")}` : "Selected text";
    }
  }
}

// ── Numbers and short ids ───────────────────────────────────────────────────

/**
 * The #N shown on each comment's badge: oldest first, resolved included.
 * Same order as commentNumbers() in src/lib/previewAnnotations.ts.
 */
export function numberComments(comments: readonly PreviewComment[]): Map<string, number> {
  const ordered = [...comments].sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id));
  return new Map(ordered.map((c, i) => [c.id, i + 1]));
}

/** A short, still-unique-in-practice form of a comment id (`c_1a2b3c4d`). */
export function shortCommentId(id: string): string {
  return id.length > 10 ? id.slice(0, 10) : id;
}

/**
 * Turns references a Buddy passes back (full ids, short ids from the handoff,
 * or badge numbers like "#3" / "3") into comment ids. Throws on unknown or
 * ambiguous references so a tool never acts on the wrong comment.
 */
export function matchCommentRefs(comments: readonly PreviewComment[], refs: readonly unknown[]): string[] {
  const numbers = numberComments(comments);
  const byNumber = new Map([...numbers].map(([id, n]) => [n, id]));
  const out: string[] = [];
  for (const raw of refs) {
    const ref = typeof raw === "number" ? String(raw) : typeof raw === "string" ? raw.trim() : "";
    if (!ref) bad("Comment ids must be text");
    let id: string | undefined;
    if (comments.some((c) => c.id === ref)) id = ref;
    else if (/^#?\d+$/.test(ref)) id = byNumber.get(Number(ref.replace("#", "")));
    else if (ref.length >= 4) {
      const hits = comments.filter((c) => c.id.startsWith(ref));
      if (hits.length > 1) bad(`Comment id "${ref}" matches more than one comment; use the full id`);
      id = hits[0]?.id;
    }
    if (!id) throw new PreviewCommentError(404, `Comment "${ref}" not found on this document`);
    if (!out.includes(id)) out.push(id);
  }
  return out;
}

// ── Buddy handoff (short) ───────────────────────────────────────────────────

export interface CommentsHandoffOptions {
  /** A subset the user picked; omit to hand off every open comment. */
  ids?: string[];
  /** The project's #mention: the composer shows it as a project pill and the server adds the project's folder and id. */
  projectMention?: string;
  /** Plain project name, used only when the mention isn't known. */
  projectName?: string;
}

function listJoin(items: string[]): string {
  return items.length <= 1 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

/** Hint the comment reference carries when it points at every open comment. */
export const COMMENT_REFERENCE_ALL = "all open";

/**
 * A comment reference as it travels in a message: `[label](comments: ids)`.
 * The composer and chat show it as a comment pill with just the label; the
 * Buddy reads the hint (comment ids, or "all open") with its comment tools.
 */
export function formatCommentReference(label: string, ids: readonly string[] = []): string {
  return `[${label.replace(/[[\]\n]/g, " ").trim()}](comments: ${ids.length ? ids.join(", ") : COMMENT_REFERENCE_ALL})`;
}

export interface CommentReferenceMatch {
  start: number;
  end: number;
  raw: string;
  label: string;
  /** Comment ids (full or short); empty = every open comment. */
  ids: string[];
}

/** Comment references in message text (see formatCommentReference). */
export function commentReferenceMatches(text: string): CommentReferenceMatch[] {
  if (!text || !text.includes("](comments:")) return [];
  const out: CommentReferenceMatch[] = [];
  for (const match of text.matchAll(/\[([^[\]\n]{1,80})\]\(comments:[ \t]*([^()\n]{1,400})\)/g)) {
    const label = match[1].trim();
    if (!/\bcomments?\b/i.test(label)) continue;
    const hint = match[2].trim();
    const ids = hint.toLowerCase() === COMMENT_REFERENCE_ALL ? [] : hint.split(/[\s,]+/).filter(Boolean);
    if (hint.toLowerCase() !== COMMENT_REFERENCE_ALL && (!ids.length || ids.some((id) => !/^[\w-]+$/.test(id)))) continue;
    out.push({ start: match.index, end: match.index + match[0].length, raw: match[0], label, ids });
  }
  return out;
}

/**
 * The short "Send to Buddy" message, written so the composer turns its parts
 * into pills: a comment reference, the file as a `./path` reference and the
 * project as its #mention. A picked subset is referenced by badge number in the
 * label and short id in the hint, never by the comments' text, so long
 * manuscripts don't flood the composer. How to read and resolve comments lives
 * in the Buddy's comment-tool guidance. Returns "" when nothing matches.
 */
export function formatCommentsHandoff(doc: PreviewCommentDocument, options: CommentsHandoffOptions = {}): string {
  const file = `\`./${doc.path.replace(/^(\.?\/)+/, "")}\``;
  const project = options.projectMention ? ` in #${options.projectMention}` : options.projectName ? ` in ${options.projectName}` : "";
  let reference: string;
  if (options.ids) {
    const numbers = numberComments(doc.comments);
    const known = new Set(doc.comments.map((c) => c.id));
    const ids = options.ids.filter((id) => known.has(id));
    if (!ids.length) return "";
    const refs = ids.map((id) => `#${numbers.get(id)}`);
    reference = formatCommentReference(`comment${ids.length === 1 ? "" : "s"} ${listJoin(refs)}`, ids.map(shortCommentId));
  } else {
    const open = doc.comments.filter((c) => c.status === "open").length;
    if (!open) return "";
    reference = formatCommentReference(`${open} open comment${open === 1 ? "" : "s"}`);
  }
  return `Review ${reference} on ${file}${project} and make the requested edits.`;
}

// ── Full detail (Buddy tool output) ─────────────────────────────────────────

export interface FormatCommentsOptions {
  /** Include resolved comments (default: open only). */
  includeResolved?: boolean;
  /** Limit to these comment ids, in the given order. */
  ids?: string[];
  /** Project name shown next to the path. */
  projectName?: string;
}

function commentDetailLines(comment: PreviewComment, label: string): string[] {
  const lines: string[] = [];
  const status = comment.status === "resolved" ? " (resolved)" : "";
  lines.push(`${label} ${describeCommentAnchor(comment.anchor)}${status}`);
  const a = comment.anchor;
  if (a.kind === "text") {
    lines.push(`   Text: "${oneLine(a.quote, 600)}"`);
    if (a.prefix || a.suffix) {
      // Keep the spaces next to the selection so the Buddy can search for the exact run of text.
      const before = (a.prefix ?? "").replace(/\s+/g, " ").slice(-80);
      const after = (a.suffix ?? "").replace(/\s+/g, " ").slice(0, 80);
      lines.push(`   Context: "…${before}[selection]${after}…"`);
    }
  }
  if (a.kind === "area" || a.kind === "pin") {
    lines.push(`   Coordinates (0–1 of the ${a.page !== undefined ? "page" : "document"}): ${JSON.stringify(a.kind === "area" ? { x: a.x, y: a.y, width: a.width, height: a.height } : { x: a.x, y: a.y })}`);
  }
  const note = comment.body.split("\n").map((l) => l.trimEnd());
  lines.push(`   Note: ${note[0]}`);
  for (const extra of note.slice(1)) lines.push(`         ${extra}`);
  return lines;
}

/**
 * Turns a document's comments into one message a Buddy can act on: the file,
 * then each comment numbered with its exact location and the user's note.
 * Returns "" when nothing matches.
 */
export function formatCommentsForBuddy(doc: PreviewCommentDocument, options: FormatCommentsOptions = {}): string {
  let comments = doc.comments;
  if (options.ids) {
    const byId = new Map(comments.map((c) => [c.id, c]));
    comments = options.ids.map((id) => byId.get(id)).filter((c): c is PreviewComment => Boolean(c));
  } else if (!options.includeResolved) {
    comments = comments.filter((c) => c.status === "open");
  }
  if (!comments.length) return "";

  const where = options.projectName ? `\`${doc.path}\` in ${options.projectName}` : `\`${doc.path}\``;
  const count = comments.length === 1 ? "1 comment" : `${comments.length} comments`;
  const lines: string[] = [
    `Review comments on ${where} (${count}). Make each change at the spot described, keep everything else as it is, then tell me which ones you addressed.`,
    "",
  ];
  comments.forEach((comment, index) => {
    lines.push(...commentDetailLines(comment, `${index + 1}.`), "");
  });
  return lines.join("\n").trimEnd();
}

export interface CommentsDetailOptions {
  status?: "open" | "resolved" | "all";
  /** Limit to these comment ids (already matched). */
  ids?: string[];
  projectName?: string;
}

function authorLabel(item: { author?: string; authorKind?: PreviewCommentAuthorKind }): string {
  if (item.authorKind === "buddy") return `${item.author || "Buddy"} (Buddy)`;
  return item.author || "User";
}

/**
 * Full detail for the comments_list tool: every comment with its badge number,
 * id, author, status, exact anchor (quote, context, lines, page, coordinates),
 * note and replies.
 */
export function formatCommentsDetail(doc: PreviewCommentDocument, options: CommentsDetailOptions = {}): string {
  const numbers = numberComments(doc.comments);
  const status = options.status ?? "open";
  let comments = [...doc.comments].sort((a, b) => (numbers.get(a.id) ?? 0) - (numbers.get(b.id) ?? 0));
  if (options.ids) {
    const wanted = new Set(options.ids);
    comments = comments.filter((c) => wanted.has(c.id));
  } else if (status !== "all") {
    comments = comments.filter((c) => c.status === status);
  }
  const open = doc.comments.filter((c) => c.status === "open").length;
  const resolved = doc.comments.length - open;
  const where = `\`${doc.path}\`${options.projectName ? ` (${options.projectName})` : ""}`;
  const header = `Comments on ${where}: ${open} open, ${resolved} resolved. Showing ${comments.length}${options.ids ? " requested" : status === "all" ? "" : ` ${status}`}.`;
  if (!comments.length) return header;
  const lines = [header, ""];
  for (const comment of comments) {
    const detail = commentDetailLines(comment, `#${numbers.get(comment.id)}`);
    detail.splice(1, 0, `   Id: ${comment.id} · By ${authorLabel(comment)} · ${comment.status}`);
    lines.push(...detail);
    for (const reply of comment.replies ?? []) {
      const body = reply.body.split("\n").map((l) => l.trimEnd());
      lines.push(`   Reply from ${authorLabel(reply)}: ${body[0]}`);
      for (const extra of body.slice(1)) lines.push(`         ${extra}`);
    }
    lines.push("");
  }
  return lines.join("\n").trimEnd();
}

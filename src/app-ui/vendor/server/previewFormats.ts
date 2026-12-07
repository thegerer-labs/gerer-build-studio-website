export type PreviewFileKind =
  | "html"
  | "pdf"
  | "markdown"
  | "text"
  | "image"
  | "resource"
  | "document"
  | "spreadsheet"
  | "drawing"
  | "video"
  | "audio"
  | "code";

export type PreviewEditorId =
  | "document"
  | "spreadsheet"
  | "drawing"
  | "video"
  | "audio"
  | "code"
  | "markdown"
  | "text"
  | null;

export interface PreviewFormatEntry {
  ext: string;
  kind: PreviewFileKind;
  mimeType: string;
  editor: PreviewEditorId;
  editable: boolean;
  savable: boolean;
  lossy: boolean;
  maxBytes: number;
  streamable: boolean;
  /** True for assets (.js/.css/.mjs/fonts) that HTML preview pages load as subresources. */
  resourceForHtml?: boolean;
  /** Human-readable list of features not preserved on in-place save (from P0 spikes). */
  lossyFeatures?: readonly string[];
}

export const DEFAULT_MAX_PREVIEW_BYTES = 25 * 1024 * 1024; // 25 MB
export const TEXT_EDITOR_MAX_PREVIEW_BYTES = 5 * 1024 * 1024; // 5 MB (markdown, text, code)
export const MEDIA_MAX_PREVIEW_BYTES = 2 * 1024 * 1024 * 1024; // 2 GB

export const DOCX_LOSSY_FEATURES = Object.freeze([
  "Headers, footers, and dynamic fields (page numbers)",
  "Portrait/landscape section changes, multi-column layouts, and explicit page breaks",
  "Native linked footnotes and endnotes (flattened into body/end text)",
  "Internal bookmarks and cross-document anchor links",
  "Comments, tracked changes, floating text boxes, and named Word styles (Title/Caption)",
]);

export const XLSX_LOSSY_FEATURES = Object.freeze([
  "Charts, drawings, and sparklines",
  "PivotTables and PivotCaches (static cell values remain)",
  "Structured Excel Table metadata and slicers",
  "External workbook links and custom XML parts",
]);

export const HTML_LOSSY_FEATURES = Object.freeze([
  "Custom CSS stylesheets and layout wrappers",
  "JavaScript and interactive widgets",
  "Custom <head> tags and metadata",
]);

export const CSV_LOSSY_FEATURES = Object.freeze([
  "Formulas (saved as their current calculated results)",
  "Cell formatting, colors, merges, and multiple sheets",
]);

function codeEntry(ext: string, mimeType: string, resourceForHtml = false): PreviewFormatEntry {
  return {
    ext,
    kind: "code",
    mimeType,
    editor: "code",
    editable: true,
    savable: true,
    lossy: false,
    maxBytes: TEXT_EDITOR_MAX_PREVIEW_BYTES,
    streamable: false,
    ...(resourceForHtml ? { resourceForHtml: true } : {}),
  };
}

function mediaEntry(ext: string, kind: "video" | "audio", mimeType: string): PreviewFormatEntry {
  return {
    ext,
    kind,
    mimeType,
    editor: kind,
    editable: false,
    savable: false,
    lossy: false,
    maxBytes: MEDIA_MAX_PREVIEW_BYTES,
    streamable: true,
  };
}

/**
 * Single source of truth for Preview file formats, shared by server and client.
 * Compound extensions (e.g. `.excalidraw.png`) and exact filenames (`Dockerfile`, `Makefile`,
 * `.gitignore`, `.env.example`) are matched before simple single-dot extensions.
 */
export const PREVIEW_FORMATS: readonly PreviewFormatEntry[] = Object.freeze([
  // Existing web, document, image & font formats
  { ext: ".html", kind: "html", mimeType: "text/html; charset=utf-8", editor: null, editable: false, savable: false, lossy: true, maxBytes: DEFAULT_MAX_PREVIEW_BYTES, streamable: false, lossyFeatures: HTML_LOSSY_FEATURES },
  { ext: ".htm", kind: "html", mimeType: "text/html; charset=utf-8", editor: null, editable: false, savable: false, lossy: true, maxBytes: DEFAULT_MAX_PREVIEW_BYTES, streamable: false, lossyFeatures: HTML_LOSSY_FEATURES },
  { ext: ".pdf", kind: "pdf", mimeType: "application/pdf", editor: null, editable: false, savable: false, lossy: false, maxBytes: DEFAULT_MAX_PREVIEW_BYTES, streamable: false },
  { ext: ".md", kind: "markdown", mimeType: "text/markdown; charset=utf-8", editor: "markdown", editable: true, savable: true, lossy: false, maxBytes: TEXT_EDITOR_MAX_PREVIEW_BYTES, streamable: false },
  { ext: ".markdown", kind: "markdown", mimeType: "text/markdown; charset=utf-8", editor: "markdown", editable: true, savable: true, lossy: false, maxBytes: TEXT_EDITOR_MAX_PREVIEW_BYTES, streamable: false },
  { ext: ".txt", kind: "text", mimeType: "text/plain; charset=utf-8", editor: "code", editable: true, savable: true, lossy: false, maxBytes: TEXT_EDITOR_MAX_PREVIEW_BYTES, streamable: false },

  // Drawings (compound extensions first)
  { ext: ".excalidraw.png", kind: "drawing", mimeType: "image/png", editor: "drawing", editable: true, savable: true, lossy: false, maxBytes: DEFAULT_MAX_PREVIEW_BYTES, streamable: false },
  { ext: ".excalidraw.svg", kind: "drawing", mimeType: "image/svg+xml", editor: "drawing", editable: true, savable: true, lossy: false, maxBytes: DEFAULT_MAX_PREVIEW_BYTES, streamable: false },
  { ext: ".excalidraw", kind: "drawing", mimeType: "application/json; charset=utf-8", editor: "drawing", editable: true, savable: true, lossy: false, maxBytes: DEFAULT_MAX_PREVIEW_BYTES, streamable: false },
  { ext: ".excalidrawlib", kind: "drawing", mimeType: "application/json; charset=utf-8", editor: "drawing", editable: false, savable: false, lossy: false, maxBytes: DEFAULT_MAX_PREVIEW_BYTES, streamable: false },
  { ext: ".mmd", kind: "drawing", mimeType: "text/plain; charset=utf-8", editor: "drawing", editable: false, savable: false, lossy: false, maxBytes: DEFAULT_MAX_PREVIEW_BYTES, streamable: false },
  { ext: ".mermaid", kind: "drawing", mimeType: "text/plain; charset=utf-8", editor: "drawing", editable: false, savable: false, lossy: false, maxBytes: DEFAULT_MAX_PREVIEW_BYTES, streamable: false },

  // Images
  { ext: ".png", kind: "image", mimeType: "image/png", editor: null, editable: false, savable: false, lossy: false, maxBytes: DEFAULT_MAX_PREVIEW_BYTES, streamable: false },
  { ext: ".jpg", kind: "image", mimeType: "image/jpeg", editor: null, editable: false, savable: false, lossy: false, maxBytes: DEFAULT_MAX_PREVIEW_BYTES, streamable: false },
  { ext: ".jpeg", kind: "image", mimeType: "image/jpeg", editor: null, editable: false, savable: false, lossy: false, maxBytes: DEFAULT_MAX_PREVIEW_BYTES, streamable: false },
  { ext: ".webp", kind: "image", mimeType: "image/webp", editor: null, editable: false, savable: false, lossy: false, maxBytes: DEFAULT_MAX_PREVIEW_BYTES, streamable: false },
  { ext: ".gif", kind: "image", mimeType: "image/gif", editor: null, editable: false, savable: false, lossy: false, maxBytes: DEFAULT_MAX_PREVIEW_BYTES, streamable: false },
  { ext: ".svg", kind: "image", mimeType: "image/svg+xml", editor: null, editable: false, savable: false, lossy: false, maxBytes: DEFAULT_MAX_PREVIEW_BYTES, streamable: false },
  { ext: ".ico", kind: "image", mimeType: "image/x-icon", editor: null, editable: false, savable: false, lossy: false, maxBytes: DEFAULT_MAX_PREVIEW_BYTES, streamable: false },
  { ext: ".avif", kind: "image", mimeType: "image/avif", editor: null, editable: false, savable: false, lossy: false, maxBytes: DEFAULT_MAX_PREVIEW_BYTES, streamable: false },

  // Font resources (HTML subresources only)
  { ext: ".woff", kind: "resource", mimeType: "font/woff", editor: null, editable: false, savable: false, lossy: false, maxBytes: DEFAULT_MAX_PREVIEW_BYTES, streamable: false, resourceForHtml: true },
  { ext: ".woff2", kind: "resource", mimeType: "font/woff2", editor: null, editable: false, savable: false, lossy: false, maxBytes: DEFAULT_MAX_PREVIEW_BYTES, streamable: false, resourceForHtml: true },
  { ext: ".ttf", kind: "resource", mimeType: "font/ttf", editor: null, editable: false, savable: false, lossy: false, maxBytes: DEFAULT_MAX_PREVIEW_BYTES, streamable: false, resourceForHtml: true },
  { ext: ".otf", kind: "resource", mimeType: "font/otf", editor: null, editable: false, savable: false, lossy: false, maxBytes: DEFAULT_MAX_PREVIEW_BYTES, streamable: false, resourceForHtml: true },

  // Documents
  { ext: ".docx", kind: "document", mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", editor: "document", editable: true, savable: true, lossy: true, maxBytes: DEFAULT_MAX_PREVIEW_BYTES, streamable: false, lossyFeatures: DOCX_LOSSY_FEATURES },

  // Spreadsheets
  { ext: ".xlsx", kind: "spreadsheet", mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", editor: "spreadsheet", editable: true, savable: true, lossy: true, maxBytes: DEFAULT_MAX_PREVIEW_BYTES, streamable: false, lossyFeatures: XLSX_LOSSY_FEATURES },
  { ext: ".xlsm", kind: "spreadsheet", mimeType: "application/vnd.ms-excel.sheet.macroEnabled.12", editor: "spreadsheet", editable: false, savable: false, lossy: false, maxBytes: DEFAULT_MAX_PREVIEW_BYTES, streamable: false },
  { ext: ".csv", kind: "spreadsheet", mimeType: "text/csv; charset=utf-8", editor: "spreadsheet", editable: true, savable: true, lossy: true, maxBytes: DEFAULT_MAX_PREVIEW_BYTES, streamable: false, lossyFeatures: CSV_LOSSY_FEATURES },
  { ext: ".tsv", kind: "spreadsheet", mimeType: "text/tab-separated-values; charset=utf-8", editor: "spreadsheet", editable: true, savable: true, lossy: true, maxBytes: DEFAULT_MAX_PREVIEW_BYTES, streamable: false, lossyFeatures: CSV_LOSSY_FEATURES },

  // Video (streamable, 2 GB limit)
  mediaEntry(".mp4", "video", "video/mp4"),
  mediaEntry(".m4v", "video", "video/mp4"),
  mediaEntry(".webm", "video", "video/webm"),
  mediaEntry(".mov", "video", "video/quicktime"),

  // Audio (streamable, 2 GB limit)
  mediaEntry(".mp3", "audio", "audio/mpeg"),
  mediaEntry(".wav", "audio", "audio/wav"),
  mediaEntry(".ogg", "audio", "audio/ogg"),
  mediaEntry(".oga", "audio", "audio/ogg"),
  mediaEntry(".opus", "audio", "audio/opus"),
  mediaEntry(".m4a", "audio", "audio/mp4"),
  mediaEntry(".aac", "audio", "audio/aac"),
  mediaEntry(".flac", "audio", "audio/flac"),

  // Code & data (.js, .mjs, .css also serve as HTML subresources)
  codeEntry(".css", "text/css; charset=utf-8", true),
  codeEntry(".js", "text/javascript; charset=utf-8", true),
  codeEntry(".mjs", "text/javascript; charset=utf-8", true),
  codeEntry(".cjs", "text/javascript; charset=utf-8"),
  codeEntry(".jsx", "text/javascript; charset=utf-8"),
  codeEntry(".ts", "text/typescript; charset=utf-8"),
  codeEntry(".tsx", "text/typescript; charset=utf-8"),
  codeEntry(".scss", "text/x-scss; charset=utf-8"),
  codeEntry(".vue", "text/plain; charset=utf-8"),
  codeEntry(".svelte", "text/plain; charset=utf-8"),
  codeEntry(".json", "application/json; charset=utf-8"),
  codeEntry(".jsonc", "application/json; charset=utf-8"),
  codeEntry(".json5", "application/json; charset=utf-8"),
  codeEntry(".yaml", "text/yaml; charset=utf-8"),
  codeEntry(".yml", "text/yaml; charset=utf-8"),
  codeEntry(".toml", "application/toml; charset=utf-8"),
  codeEntry(".xml", "application/xml; charset=utf-8"),
  codeEntry(".ini", "text/plain; charset=utf-8"),
  codeEntry(".env.example", "text/plain; charset=utf-8"),
  codeEntry(".py", "text/x-python; charset=utf-8"),
  codeEntry(".rb", "text/x-ruby; charset=utf-8"),
  codeEntry(".go", "text/x-go; charset=utf-8"),
  codeEntry(".rs", "text/x-rust; charset=utf-8"),
  codeEntry(".java", "text/x-java; charset=utf-8"),
  codeEntry(".kt", "text/x-kotlin; charset=utf-8"),
  codeEntry(".swift", "text/x-swift; charset=utf-8"),
  codeEntry(".c", "text/x-c; charset=utf-8"),
  codeEntry(".h", "text/x-c; charset=utf-8"),
  codeEntry(".cpp", "text/x-c++; charset=utf-8"),
  codeEntry(".cs", "text/x-csharp; charset=utf-8"),
  codeEntry(".php", "text/x-php; charset=utf-8"),
  codeEntry(".lua", "text/x-lua; charset=utf-8"),
  codeEntry(".gd", "text/plain; charset=utf-8"),
  codeEntry(".sql", "application/sql; charset=utf-8"),
  codeEntry(".sh", "text/x-shellscript; charset=utf-8"),
  codeEntry(".zsh", "text/x-shellscript; charset=utf-8"),
  codeEntry(".ps1", "text/plain; charset=utf-8"),
  codeEntry(".log", "text/plain; charset=utf-8"),
  codeEntry(".gitignore", "text/plain; charset=utf-8"),
  codeEntry("dockerfile", "text/plain; charset=utf-8"),
  codeEntry("makefile", "text/plain; charset=utf-8"),
]);

const EXACT_NAME_MAP = new Map<string, PreviewFormatEntry>();
const COMPOUND_EXTS: PreviewFormatEntry[] = [];
const SINGLE_EXT_MAP = new Map<string, PreviewFormatEntry>();

for (const entry of PREVIEW_FORMATS) {
  const key = entry.ext.toLowerCase();
  if (!key.startsWith(".")) {
    EXACT_NAME_MAP.set(key, entry);
  } else if (key.indexOf(".", 1) !== -1) {
    COMPOUND_EXTS.push(entry);
  } else {
    SINGLE_EXT_MAP.set(key, entry);
  }
}
// Longest compound extension wins first (e.g. .excalidraw.png before .png)
COMPOUND_EXTS.sort((a, b) => b.ext.length - a.ext.length);

function extractBasename(filePath: string): string {
  const normalized = filePath.replace(/\\/g, "/");
  const idx = normalized.lastIndexOf("/");
  return idx === -1 ? normalized : normalized.slice(idx + 1);
}

/**
 * Returns true if the path or filename matches a blocked secret pattern
 * (`.env`, `.env.*` except `.env.example`, `*.pem`, `*.key`, `id_rsa*`, `id_ed25519*`, `*.p12`, `*.pfx`).
 */
export function isBlockedSecretFile(filePath: string): boolean {
  const name = extractBasename(filePath).toLowerCase();
  if (!name) return false;
  if (name === ".env.example") return false;
  if (name === ".env" || name.startsWith(".env.")) return true;
  if (name.endsWith(".pem") || name.endsWith(".key") || name.endsWith(".p12") || name.endsWith(".pfx")) return true;
  if (/^id_(rsa|ed25519|ecdsa|dsa)(\..+)?$/i.test(name)) return true;
  return false;
}

export function lookupPreviewFormat(filePath: string): PreviewFormatEntry | null {
  if (isBlockedSecretFile(filePath)) return null;
  const name = extractBasename(filePath).toLowerCase();
  if (!name) return null;

  const exact = EXACT_NAME_MAP.get(name);
  if (exact) return exact;

  for (const entry of COMPOUND_EXTS) {
    if (name.endsWith(entry.ext) && (name.length > entry.ext.length || name === entry.ext)) {
      return entry;
    }
  }

  const dot = name.lastIndexOf(".");
  if (dot >= 0) {
    return SINGLE_EXT_MAP.get(name.slice(dot)) ?? null;
  }
  return null;
}

export function isSavablePreviewFormat(filePath: string): boolean {
  const fmt = lookupPreviewFormat(filePath);
  return Boolean(fmt?.savable);
}

export function isBinaryPreviewKind(kind: PreviewFileKind): boolean {
  return kind === "document" || kind === "spreadsheet" || kind === "video" || kind === "audio" || kind === "image" || kind === "pdf";
}

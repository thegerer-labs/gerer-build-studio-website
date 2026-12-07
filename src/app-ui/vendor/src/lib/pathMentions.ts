export function pathMentionAt(text: string, caret: number) {
  const match = /(?:^|\s)(\.?\/)([^\s`"'<>]*)$/.exec(text.slice(0, caret));
  if (!match || match[2].startsWith("/") || match[2].includes("://")) return null;
  const [, prefix, tail] = match;
  const segments = tail.split("/");
  try {
    const decoded = segments.map((part) => decodeURIComponent(part));
    if (decoded.some((part) => /[\/\\\0]/.test(part) || part === "..")) return null;
    return { start: caret - tail.length - prefix.length, prefix, directory: decoded.slice(0, -1).join("/"), query: decoded.at(-1) ?? "", tail };
  } catch {
    return null;
  }
}

export function encodeProjectPath(path: string) {
  return path.split("/").map(encodeURIComponent).join("/");
}

export interface PathReferenceMatch {
  start: number;
  end: number;
  raw: string;
  path: string;
  isFolder: boolean;
}

const EXTENSIONLESS_FILE = /^(Makefile|Dockerfile|Containerfile|LICENSE|README|CHANGELOG|Procfile|Gemfile|Rakefile|Brewfile|Caddyfile|Vagrantfile)$/i;

export function isLikelyFolderPath(rawPath: string): boolean {
  const trimmed = rawPath.trim();
  if (!trimmed) return false;
  if (trimmed.endsWith("/")) return true;
  const base = trimmed.replace(/\/+$/, "").split("/").at(-1) ?? "";
  return Boolean(base) && !base.includes(".") && !EXTENSIONLESS_FILE.test(base);
}

/** Find backtick-wrapped project file/folder references inserted by the composer path picker (e.g. `./Exports/file.pdf`). */
export function pathReferenceMatches(text: string): PathReferenceMatch[] {
  if (!text) return [];
  const matches: PathReferenceMatch[] = [];
  const pattern = /`(\.\/[^`\r\n]+)`/g;
  for (const match of text.matchAll(pattern)) {
    const start = match.index;
    const raw = match[1].trim();
    if (!raw || raw.includes("://") || raw.startsWith("./..")) continue;
    const clean = raw.replace(/^\.\//, "");
    if (!clean || clean.split("/").some((part) => part === "..")) continue;
    matches.push({
      start,
      end: start + match[0].length,
      raw,
      path: clean.replace(/\/+$/, ""),
      isFolder: isLikelyFolderPath(raw),
    });
  }
  return matches;
}

export interface PathPillDisplay {
  parent?: string;
  name: string;
  isLong: boolean;
}

/**
 * Format a file/folder path for compact pill display:
 * - Folders: `FolderName/`
 * - Short paths (<= 28 chars): dimmed parent + basename
 * - Long paths (> 28 chars): basename only (full path stays in `title`)
 */
export function formatPathPillDisplay(rawPath: string, isFolder = isLikelyFolderPath(rawPath)): PathPillDisplay {
  const cleaned = rawPath.trim().replace(/^file:\/\//i, "").replace(/^\.\//, "").replace(/\/+$/, "");
  const parts = cleaned.split("/").filter(Boolean);
  const last = parts.at(-1) ?? cleaned;
  const displayName = isFolder ? `${last}/` : last;
  if (parts.length <= 1 || cleaned.length > 28) {
    return { name: displayName, isLong: cleaned.length > 28 };
  }
  const parent = `${parts.slice(0, -1).join("/")}/`;
  return { parent, name: displayName, isLong: false };
}

import { isMacPlatform } from "./platform";

export interface ShortcutSpec {
  mod?: boolean;
  shift?: boolean;
  alt?: boolean;
  key: string;
}

/**
 * Formats a keyboard shortcut for the host platform:
 * - macOS: ⌘N, ⇧⌘Z, ⌘⇧[, ⌥Enter
 * - Windows / Linux / web: Ctrl+N, Ctrl+Shift+Z, Ctrl+Shift+[, Alt+Enter
 */
export function formatShortcut(spec: ShortcutSpec, platform?: string): string {
  const mac = isMacPlatform(platform);
  if (mac) {
    const parts: string[] = [];
    if (spec.alt) parts.push("⌥");
    if (spec.shift) parts.push("⇧");
    if (spec.mod) parts.push("⌘");
    parts.push(spec.key);
    return parts.join("");
  }
  const parts: string[] = [];
  if (spec.mod) parts.push("Ctrl");
  if (spec.alt) parts.push("Alt");
  if (spec.shift) parts.push("Shift");
  parts.push(spec.key);
  return parts.join("+");
}

export function formatModClick(platform?: string): string {
  return isMacPlatform(platform) ? "⌘-click" : "Ctrl-click";
}

/**
 * Matches Cmd/Ctrl+Shift+[ (previous: -1) and Cmd/Ctrl+Shift+] (next: +1).
 * On Windows/Linux, Shift transforms `[` / `]` into `{` / `}`, so we check both
 * physical `code` (BracketLeft/BracketRight) and shifted/unshifted `key`.
 */
export function matchBuddyStepShortcut(
  e: Pick<KeyboardEvent, "metaKey" | "ctrlKey" | "shiftKey" | "key" | "code">,
): -1 | 1 | 0 {
  if (!(e.metaKey || e.ctrlKey) || !e.shiftKey) return 0;
  if (e.code === "BracketLeft" || e.key === "[" || e.key === "{") return -1;
  if (e.code === "BracketRight" || e.key === "]" || e.key === "}") return 1;
  return 0;
}

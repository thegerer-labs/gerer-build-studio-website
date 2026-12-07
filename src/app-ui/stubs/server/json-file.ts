// Demo stand-in for server/json-file.ts: an in-memory file table, so the
// vendored GoalStore loads its seed and "saves" without touching any disk.
const files = new Map<string, string>();

export function readJsonFile<T>(path: string, fallback: T): T {
  const raw = files.get(path);
  return raw === undefined ? fallback : (JSON.parse(raw) as T);
}

export function writeJsonAtomic(path: string, value: unknown, _opts?: { compact?: boolean }): void {
  files.set(path, JSON.stringify(value));
}

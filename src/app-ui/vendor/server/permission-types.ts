export type PermissionRisk = "everyday" | "spending" | "destructive";

export type PermissionModeKind = "ask" | "trusted" | "away";

export interface PermissionModeConfig {
  mode: PermissionModeKind;
  /** ISO-8601 timestamp when Away mode expires and reverts to previousMode. */
  until?: string | null;
  /** Only applies when mode === "away". Off by default. */
  allowSpending?: boolean;
  /** Only applies when mode === "away". Off by default. */
  allowDestructive?: boolean;
  /** Mode to restore when Away expires (defaults to "ask"). */
  previousMode?: "ask" | "trusted";
}

export type PermissionGrantScope =
  | { kind: "session" }
  | { kind: "chat"; threadId: string }
  | { kind: "room"; groupId: string }
  | { kind: "global" };

export interface PermissionGrant {
  id: string;
  /** Normalised action key, e.g. "Approval: elevenlabs.save_audio@proj-1" or "Bash" */
  key: string;
  /** Plain-language description, e.g. "Save audio into ZPen Motion" */
  label: string;
  /** One Buddy ID or "*" for every Buddy */
  botId: string;
  scope: PermissionGrantScope;
  risk: PermissionRisk;
  createdAt: string;
  /** Optional display metadata (e.g. "ElevenLabs", "Apps", "Provider") */
  source?: string;
}

export type DefaultAlwaysAllowScope = "chat" | "room" | "global";

export interface PermissionsDefaults {
  defaultMode: "ask" | "trusted";
  defaultAlwaysAllowScope: DefaultAlwaysAllowScope;
}

export interface PermissionsSnapshot {
  grants: PermissionGrant[];
  defaults: PermissionsDefaults;
}

export function isPermissionRisk(value: unknown): value is PermissionRisk {
  return value === "everyday" || value === "spending" || value === "destructive";
}

export function isPermissionModeKind(value: unknown): value is PermissionModeKind {
  return value === "ask" || value === "trusted" || value === "away";
}

export function isDefaultAlwaysAllowScope(value: unknown): value is DefaultAlwaysAllowScope {
  return value === "chat" || value === "room" || value === "global";
}

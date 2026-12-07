/** Shared wire contract; this module has no Node dependencies. */
export type UsageStatus = "ok" | "low" | "exhausted" | "unknown";
export interface UsageWindow {
  id: string;
  label: string;
  remainingPercent: number | null;
  resetsAt: string | null;
  updatedAt?: string;
}
export interface EngineUsage {
  instanceId: string;
  status: UsageStatus;
  windows: UsageWindow[];
  source: "reported" | "inferred";
  updatedAt: string;
}
export interface ServiceUsage {
  serviceId: string;
  displayName: string;
  icon: string;
  status: UsageStatus;
  remainingPercent: number | null;
  used: number | null;
  limit: number | null;
  unit: string;
  tier?: string;
  resetsAt: string | null;
  updatedAt: string;
  message?: string;
}
/** Consumed by scheduling/backup work. Never implies automatic retry is safe. */
export interface UsageLimitFailure {
  kind: "usage_limit";
  resetsAt?: string;
}
/** The provider CLI's own login expired or is missing. Never triggers the
 * backup-model switch: the user has to sign in again. */
export interface AuthExpiredFailure {
  kind: "auth_expired";
}
/** The CLI no longer has the saved conversation (e.g. after a sign-in to a
 * different account or a reinstall). The server retries once in a fresh
 * session with the visible history replayed. */
export interface SessionMissingFailure {
  kind: "session_missing";
}
export type TurnFailure = UsageLimitFailure | AuthExpiredFailure | SessionMissingFailure;
export interface UsagePatch {
  windows?: Array<Pick<UsageWindow, "id"> & Partial<Omit<UsageWindow, "id">>>;
  status?: UsageStatus;
  source: "reported" | "inferred";
  updatedAt?: string;
}
export interface UsageClassification {
  usage?: UsagePatch;
  failure?: UsageLimitFailure;
}
export interface UsagePreferences { show: boolean; hiddenInstances: string[] }
export const USAGE_STALE_MS = 15 * 60_000;
export const USAGE_REFRESH_MS = 60_000;
export const USAGE_RETRY_MS = 15_000;

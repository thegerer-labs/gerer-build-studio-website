export type HostPlatform = "darwin" | "win32" | "linux" | "web";

export function getPlatform(override?: string): HostPlatform {
  const raw = override ?? (typeof window !== "undefined" ? window.gbs?.platform : undefined);
  if (raw === "darwin" || raw === "win32" || raw === "linux") return raw;
  return "web";
}

export function isMacPlatform(override?: string): boolean {
  return getPlatform(override) === "darwin";
}

export function isWindowsPlatform(override?: string): boolean {
  return getPlatform(override) === "win32";
}

/**
 * On-device voice input (whisper.cpp in Electron main) ships for macOS and
 * Windows. Linux is out of scope, and the browser build has no engine.
 */
export function isSpeechSupported(
  bridge: { platform?: string; speechSupported?: boolean } | undefined =
    typeof window !== "undefined" ? window.gbs : undefined,
): boolean {
  if (!bridge) return false;
  if (typeof bridge.speechSupported === "boolean") return bridge.speechSupported;
  return bridge.platform === "darwin" || bridge.platform === "win32";
}

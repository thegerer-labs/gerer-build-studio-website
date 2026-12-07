// Stub for the app's src/lib/chatLinks.ts. In the demo, links don't navigate anywhere.
export function browserLinkModifier(_event: MouseEvent): boolean {
  return false;
}
export async function resolveChatFile(
  _path: string,
  _projectId: string,
): Promise<{ projectId: string; projectName: string; path: string; kind: string } | null> {
  return null;
}
export function openInPreview(_target: unknown): void {}
export async function openChatHref(
  _href: string,
  _browser: boolean,
  _event?: unknown,
  _options?: { reuseCurrent?: boolean },
): Promise<boolean> {
  return true;
}
export async function explainChatFileFailure(_path: string): Promise<string> {
  return "";
}
export async function revealChatFile(_path: string): Promise<void> {}

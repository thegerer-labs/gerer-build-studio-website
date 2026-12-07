// The desktop bridge (src/types/gbs.d.ts) is never present on the website; the
// vendored components already treat it as optional.
export {};
declare global {
  interface Window {
    gbs?: {
      platform?: string;
      revealPath?: (path: string) => Promise<void>;
      windowVisibility?: {
        get?: () => Promise<boolean>;
        onChange?: (cb: (visible: boolean) => void) => () => void;
      } | null;
    };
  }
}

import { FolderSearch, X } from "lucide-react";
import { revealChatFile } from "@/lib/chatLinks";

function fileManagerName(): string {
  const platform = typeof window === "undefined" ? undefined : window.gbs?.platform;
  return platform === "darwin" ? "Finder" : platform === "win32" ? "File Explorer" : "your file manager";
}

/** Shown next to a chat file link that Preview couldn't open: why, and a way to find the file. */
export function FileLinkNotice({ path, reason, onClose }: { path: string; reason: string; onClose: () => void }) {
  const canReveal = typeof window !== "undefined" && Boolean(window.gbs?.revealPath);
  return (
    <span role="status" className="file-link-notice ml-1.5 inline-flex flex-wrap items-center gap-1.5 rounded-md border border-hairline/60 bg-raised px-2 py-0.5 align-middle text-[12px] text-ink-secondary">
      <span>{reason}</span>
      {canReveal && (
        <button
          type="button"
          onClick={() => void revealChatFile(path)}
          className="inline-flex items-center gap-1 rounded px-1 font-medium text-accent hover:underline"
        >
          <FolderSearch className="h-3 w-3" aria-hidden="true" />
          Show in {fileManagerName()}
        </button>
      )}
      <button type="button" aria-label="Dismiss" onClick={onClose} className="rounded p-0.5 hover:bg-raised-hover">
        <X className="h-3 w-3" aria-hidden="true" />
      </button>
    </span>
  );
}

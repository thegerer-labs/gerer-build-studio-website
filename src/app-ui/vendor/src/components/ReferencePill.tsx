import { useState } from "react";
import { CheckCircle2, ClipboardList, Folder, MessageSquare, Sparkles } from "lucide-react";
import { FileLinkNotice } from "./FileLinkNotice";
import { AppIcon } from "./AppsScreen";
import { MausAvatar } from "./Avatar";
import { ProjectFileIcon } from "./ProjectFileIcon";
import { cn } from "@/lib/cn";
import { browserLinkModifier, explainChatFileFailure, openChatHref, openInPreview, resolveChatFile } from "@/lib/chatLinks";
import { openPreviewComments } from "@/lib/openPreviewComments";
import { formatPathPillDisplay, isLikelyFolderPath } from "@/lib/pathMentions";
import type { AppInfo } from "@/state/apps";
import type { Bot } from "@/state/store";
import type { TaskRecord } from "@/lib/taskBoard";
import type { ProjectRecord } from "@/types/gbs";

export type ReferencePillCommonProps = {
  /** Override click behavior (e.g. in Composer, clicking opens the swap picker instead of navigating). */
  onClickOverride?: (event: React.MouseEvent<HTMLButtonElement>) => void;
  titleOverride?: string;
  swapping?: boolean;
};

export type ReferencePillProps = ReferencePillCommonProps & (
  | {
      kind: "project";
      label?: string;
      project: ProjectRecord;
      onOpenProject?: (project: ProjectRecord) => Promise<void> | void;
    }
  | {
      kind: "app";
      label?: string;
      appId: string;
      app?: Pick<AppInfo, "category" | "icon" | "name">;
      onOpenApps?: () => void;
    }
  | {
      kind: "bot";
      label?: string;
      bot: Pick<Bot, "id" | "name" | "color">;
      onSelectBot?: (botId: string) => void;
    }
  | {
      kind: "task";
      label?: string;
      task: Pick<TaskRecord, "id" | "mention" | "title" | "status">;
      onOpenTaskBoard?: () => void;
    }
  | {
      kind: "comment";
      /** Visible text, e.g. "1 open comment" or "comments #1 and #3". */
      label: string;
      /** Comment ids (full or short); empty = every open comment. */
      ids: readonly string[];
      /** The commented file (project-relative), when known. */
      filePath?: string;
      projectId?: string | null;
    }
  | {
      kind: "file";
      rawPath: string;
      cleanPath?: string;
      isFolder?: boolean;
      project?: ProjectRecord;
      onOpenProject?: (project: ProjectRecord) => Promise<void> | void;
    }
);

export function ReferencePill(props: ReferencePillProps) {
  // file pills only: why a file couldn't be opened (hook before the early returns)
  const [notice, setNotice] = useState<{ reason: string; path: string } | null>(null);
  const { onClickOverride, titleOverride, swapping } = props;
  if (props.kind === "project") {
    const { project, label, onOpenProject } = props;
    return (
      <button
        type="button"
        data-tag-kind="project"
        data-missing={project.missing ? "true" : undefined}
        data-swapping={swapping ? "true" : undefined}
        disabled={project.missing && !onClickOverride}
        title={titleOverride ?? (project.missing ? `${project.name} folder is missing` : `Open ${project.path}`)}
        onMouseDown={onClickOverride ? (e) => e.preventDefault() : undefined}
        onClick={(event) => {
          event.stopPropagation();
          if (onClickOverride) {
            onClickOverride(event);
            return;
          }
          void onOpenProject?.(project);
        }}
        className="chat-tag-pill"
      >
        <Folder size={12} className="shrink-0" aria-hidden="true" />
        <span className="truncate">{label ?? `#${project.mention}`}</span>
      </button>
    );
  }

  if (props.kind === "app") {
    const { app, appId, label, onOpenApps } = props;
    const appName = app?.name ?? appId;
    return (
      <button
        type="button"
        data-tag-kind="app"
        data-swapping={swapping ? "true" : undefined}
        title={titleOverride ?? `Use ${appName} for this request`}
        onMouseDown={onClickOverride ? (e) => e.preventDefault() : undefined}
        onClick={(event) => {
          event.stopPropagation();
          if (onClickOverride) {
            onClickOverride(event);
            return;
          }
          onOpenApps?.();
        }}
        className="chat-tag-pill"
      >
        {app ? (
          <span className="inline-flex shrink-0 overflow-hidden rounded-[3px]">
            <AppIcon app={app} size={13} />
          </span>
        ) : (
          <Sparkles size={12} className="shrink-0" aria-hidden="true" />
        )}
        <span className="truncate">{label ?? `+${appId}`}</span>
      </button>
    );
  }

  if (props.kind === "bot") {
    const { bot, label, onSelectBot } = props;
    return (
      <button
        type="button"
        data-tag-kind="bot"
        data-swapping={swapping ? "true" : undefined}
        title={titleOverride ?? `Open ${bot.name}`}
        onMouseDown={onClickOverride ? (e) => e.preventDefault() : undefined}
        onClick={(event) => {
          event.stopPropagation();
          if (onClickOverride) {
            onClickOverride(event);
            return;
          }
          onSelectBot?.(bot.id);
        }}
        className="chat-tag-pill"
      >
        <span className="inline-flex shrink-0 items-center">
          <MausAvatar color={bot.color} state="happy" size={14} animated={false} motion="none" />
        </span>
        <span className="truncate">{label ?? `@${bot.name}`}</span>
      </button>
    );
  }

  if (props.kind === "task") {
    const { task, label, onOpenTaskBoard } = props;
    return (
      <button
        type="button"
        data-tag-kind="task"
        data-swapping={swapping ? "true" : undefined}
        title={titleOverride ?? `${task.title} — ${task.status}`}
        onMouseDown={onClickOverride ? (e) => e.preventDefault() : undefined}
        onClick={(event) => {
          event.stopPropagation();
          if (onClickOverride) {
            onClickOverride(event);
            return;
          }
          onOpenTaskBoard?.();
        }}
        className="chat-tag-pill"
      >
        {task.status === "done" ? (
          <CheckCircle2 size={12} className="shrink-0 text-success" aria-hidden="true" />
        ) : (
          <ClipboardList size={12} className="shrink-0" aria-hidden="true" />
        )}
        <span className="truncate">{label ?? `%${task.mention}`}</span>
      </button>
    );
  }

  if (props.kind === "comment") {
    const { label, ids, filePath, projectId } = props;
    const fileName = filePath?.split("/").at(-1);
    const canOpen = Boolean(filePath && projectId);
    return (
      <button
        type="button"
        data-tag-kind="comment"
        data-swapping={swapping ? "true" : undefined}
        data-inert={!canOpen && !onClickOverride ? "true" : undefined}
        title={titleOverride ?? (canOpen ? `${label} on ${fileName} — Open in Preview` : label)}
        onMouseDown={(e) => e.preventDefault()}
        onClick={(event) => {
          event.stopPropagation();
          if (onClickOverride) {
            onClickOverride(event);
            return;
          }
          if (filePath && projectId) void openPreviewComments({ projectId, path: filePath, ids });
        }}
        className="chat-tag-pill"
      >
        <MessageSquare size={12} className="shrink-0" aria-hidden="true" />
        <span className="truncate">{label}</span>
      </button>
    );
  }

  const { rawPath, cleanPath, project, onOpenProject } = props;
  const isFolder = props.isFolder ?? isLikelyFolderPath(rawPath);
  const display = formatPathPillDisplay(rawPath, isFolder);
  const lookupPath = cleanPath ?? rawPath.trim().replace(/^\.\//, "").replace(/\/+$/, "");

  const handleOpenFile = (event: React.MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    if (onClickOverride) {
      onClickOverride(event);
      return;
    }
    const browser = browserLinkModifier(event.nativeEvent);
    const reuseCurrent = Boolean(event.shiftKey);
    if (isFolder) {
      if (project && !project.missing) void onOpenProject?.(project);
      return;
    }
    void (async () => {
      if (project?.id) {
        const resolved = await resolveChatFile(lookupPath, project.id);
        if (resolved) {
          openInPreview({
            file: {
              kind: "file",
              projectId: resolved.projectId,
              projectName: resolved.projectName,
              filePath: resolved.path,
              fileType: resolved.kind,
            },
            ...(reuseCurrent ? { reuseCurrent: true } : {}),
          });
          return;
        }
      }
      const opened = await openChatHref(rawPath.trim(), browser, undefined, { reuseCurrent });
      if (!opened && project && !project.missing) {
        void onOpenProject?.(project);
      } else if (!opened) {
        // nothing else to open: say why instead of doing nothing
        setNotice({ reason: await explainChatFileFailure(rawPath.trim()), path: rawPath.trim() });
      }
    })();
  };

  return (
    <>
    <button
      type="button"
      data-tag-kind="file"
      data-swapping={swapping ? "true" : undefined}
      title={titleOverride ?? rawPath}
      onMouseDown={onClickOverride ? (e) => e.preventDefault() : undefined}
      onClick={handleOpenFile}
      className="chat-tag-pill"
    >
      <span className="inline-flex shrink-0 items-center [&_svg]:size-[13px]">
        {isFolder ? <ProjectFileIcon kind="folder" /> : <ProjectFileIcon name={display.name} />}
      </span>
      <span className={cn("inline-flex min-w-0 items-baseline", display.isLong && "max-w-[240px] sm:max-w-[320px]")}>
        {display.parent && <span className="shrink-0 opacity-70">{display.parent}</span>}
        <span className="truncate">{display.name}</span>
      </span>
    </button>
    {notice && <FileLinkNotice path={notice.path} reason={notice.reason} onClose={() => setNotice(null)} />}
    </>
  );
}

import { activityProjectChecks, unwrapActivityCommand } from "../../server/activity-commands";
import type { Message } from "@/state/store";
import type { ToolActivityDisplay } from "../../server/contracts";
import type { ActivityDisplayMode } from "./useActivityDisplay";

export const STEP_PREFIX = "step:";

export interface ActivityGroupItem {
  kind: "activity-group";
  id: string;
  at: number;
  from?: Message["from"];
  label: string;
  /** True when explicitly authored by a Buddy via report_step. */
  isStep: boolean;
  /** undefined = running, true = succeeded, false = failed. */
  ok?: boolean;
  /** Underlying raw activity messages in chronological order. */
  items: Message[];
}

export type TranscriptItem =
  | { kind: "message"; message: Message }
  | ActivityGroupItem;

export function parseStepLabel(toolName: string): string | null {
  if (!toolName.startsWith(STEP_PREFIX)) return null;
  const label = toolName.slice(STEP_PREFIX.length).replace(/\s+/g, " ").trim();
  return label || null;
}

export function isReportStepToolName(toolName?: string | null): boolean {
  if (!toolName) return false;
  return /(?:^|__|_|\/|:)report_step$/i.test(toolName.trim());
}

const STUDIO_STATUS_PREFIXES = [
  "Always allowed:",
  "Auto-allowed ·",
  "Allowed before ·",
  "Permission auto-approved",
  "Waiting for you to approve",
  "Goals complete",
  "This AI app",
  "Your correction is saved",
  "Switched to ",
];

/** Studio status notes that begin with an AI app's (user-renamable) name,
 * e.g. "Claude Code couldn't find the earlier conversation…" or
 * "Codex’s usage ran out…". Shown verbatim, never as a tool label. */
const STUDIO_STATUS_PATTERNS = [
  /\bcouldn['’]t find (?:the earlier|this) conversation\b/i,
  /['’]s usage ran out\b/i,
  /^Usage ran out\b/,
];

function isStudioStatus(text: string): boolean {
  return STUDIO_STATUS_PREFIXES.some(prefix => text.startsWith(prefix))
    || STUDIO_STATUS_PATTERNS.some(pattern => pattern.test(text));
}

function stripToolNamespace(raw: string): string {
  return raw
    .trim()
    .replace(/^mcp__[^_]+(?:_[^_]+)*__/, "")
    .replace(/^mcp_(?:gbs_)?agents_/, "")
    .replace(/^default_api:/, "")
    .replace(/^(?:gbs_)?agents[/:.]/, "");
}

function formatAppName(raw: string): string {
  const cleaned = raw.trim().replace(/[_-]+/g, " ");
  if (!cleaned) return "";
  return cleaned.replace(/\b[a-z]/g, (ch) => ch.toUpperCase());
}

const SHELL_COMMAND_RE =
  /^(?:\/(?:usr\/)?bin\/(?:zsh|bash|sh|fish)|sh\b|bash\b|zsh\b|cmd(?:\.exe)?\b|powershell\b|pwsh\b|pnpm\b|npm\b|yarn\b|npx\b|bun\b|node\b|python3?\b|uv\b|git\b|rg\b|grep\b|find\b|ls\b|cat\b|head\b|tail\b|sed\b|awk\b|mkdir\b|cp\b|mv\b|rm\b|curl\b|make\b|cargo\b|go\b|swift\b|xcodebuild\b|docker\b)/i;

const READ_ONLY_SHELL_RE =
  /^(?:git\s+(?:status|diff|log|show|branch|rev-parse)|ls\b|rg\b|grep\b|find\b|cat\b|head\b|tail\b|wc\b|pwd\b|which\b|stat\b)/i;

const FILE_TOOLS = new Set([
  "read",
  "write",
  "edit",
  "multiedit",
  "notebookedit",
  "glob",
  "grep",
  "ls",
  "read_file",
  "write_file",
  "write_to_file",
  "edit_file",
  "view_file",
  "list_dir",
  "find_by_name",
  "grep_search",
  "replace_file_content",
  "multi_replace_file_content",
  "apply_patch",
  "filechange",
]);

const ROUTINE_TOOLS = new Set([
  "glob",
  "grep",
  "grep_search",
  "find_by_name",
  "list_dir",
  "ls",
  "list_tasks",
  "list_apps",
  "list_schedules",
  "list_goals",
  "list_bots",
  "preview_status",
  "preview_snapshot",
  "preview_diagnostics",
  "preview_screenshot",
  "preview_action",
  "preview_close",
  "search_web",
  "web_search",
  "websearch",
  "web_fetch",
  "webfetch",
  "fetch_url",
]);

const SHELL_TOOLS = new Set([
  "bash",
  "shell",
  "run_command",
  "run_shell_command",
  "execute",
  "commandexecution",
  "terminal",
]);

export function humanizeToolActivity(toolName: string): string {
  const trimmed = toolName.trim();
  if (!trimmed) return "Working on project";

  const stepLabel = parseStepLabel(trimmed);
  if (stepLabel) return stepLabel;

  if (isStudioStatus(trimmed)) return trimmed;

  const base = stripToolNamespace(trimmed);
  const lower = base.toLowerCase();

  if (lower.startsWith("preview_")) return "Checking preview";

  if (lower === "comments_list" || lower === "comments_files") return "Reading comments";
  if (/^comments_(?:add|update|delete)$/.test(lower)) return "Updating comments";
  if (lower === "doc_read") return "Reading document";
  if (lower === "doc_write") return "Updating document";
  if (lower === "sheet_read") return "Reading spreadsheet";
  if (lower === "sheet_write") return "Updating spreadsheet";
  if (lower === "canvas_read") return "Reading drawing";
  if (lower === "canvas_write") return "Updating drawing";

  const appMatch = /^(?:open_app|use_app|list_apps)(?:\s*[:(]\s*([a-z0-9 _-]+?)\s*\)?)?$/i.exec(base);
  if (appMatch) {
    const appName = appMatch[1] ? formatAppName(appMatch[1]) : "";
    return appName ? `Working in ${appName}` : "Working in desktop app";
  }

  if (/^(?:list|create|claim|update|delegate|delete)_tasks?$/i.test(lower)) return "Updating tasks";
  if (/^(?:create|list|cancel)_schedules?$/i.test(lower)) return "Managing schedules";
  if (/^(?:list|propose|update|manage)_goals?$/i.test(lower) || lower === "request_input") return "Updating goals";
  if (lower === "list_bots" || lower === "ask_bot") return "Coordinating with team";
  if (lower === "request_approval") return "Requesting approval";
  if (
    lower === "search_web" ||
    lower === "web_search" ||
    lower === "websearch" ||
    lower === "web_fetch" ||
    lower === "webfetch" ||
    lower === "fetch_url"
  ) {
    return "Searching the web";
  }

  if (SHELL_TOOLS.has(lower)) return "Working on project";
  if (FILE_TOOLS.has(lower)) return "Working on project";

  if (SHELL_COMMAND_RE.test(trimmed)) {
    return activityProjectChecks(trimmed).size > 0 ? "Running checks" : "Working on project";
  }

  return "Working on project";
}

function resolveToolLabel(tool: { name: string; display?: ToolActivityDisplay }): string {
  const stepLabel = parseStepLabel(tool.name);
  if (stepLabel) return stepLabel;
  const summary = tool.display?.summary?.trim();
  if (summary) return summary;
  return humanizeToolActivity(tool.name);
}

function isRoutineTool(tool: { name: string; display?: ToolActivityDisplay }): boolean {
  if (parseStepLabel(tool.name)) return false;
  if (typeof tool.display?.routine === "boolean") return tool.display.routine;

  const trimmed = tool.name.trim();
  if (isStudioStatus(trimmed)) return false;

  const lower = stripToolNamespace(trimmed).toLowerCase();
  if (ROUTINE_TOOLS.has(lower)) return true;

  if (SHELL_COMMAND_RE.test(trimmed) && activityProjectChecks(trimmed).size === 0) {
    return READ_ONLY_SHELL_RE.test(unwrapActivityCommand(trimmed));
  }

  return false;
}

export function formatActivitySnippet(
  tool: string | { name: string; display?: ToolActivityDisplay },
  mode: ActivityDisplayMode,
): string {
  const rawName = typeof tool === "string" ? tool : tool.name;
  const stepLabel = parseStepLabel(rawName);
  if (stepLabel) return stepLabel;
  if (mode === "detailed") return rawName;
  return typeof tool === "string" ? humanizeToolActivity(tool) : resolveToolLabel(tool);
}

export function inspectableActivityItems(group: ActivityGroupItem): Message[] {
  if (!group.isStep) return group.items;
  return group.items.filter((m) => !parseStepLabel(m.tool?.name ?? ""));
}

export function isExpandableActivityGroup(group: ActivityGroupItem): boolean {
  const inspectable = inspectableActivityItems(group);
  if (inspectable.length === 0) return false;
  if (group.ok === false) return true;
  if (group.isStep) return inspectable.length > 0;
  return inspectable.length > 1;
}

export function isPermissionAuditActivity(name?: string | null): boolean {
  if (!name) return false;
  return name.startsWith("Auto-allowed ·") || name.startsWith("Allowed before ·");
}

function isCollapsibleActivity(message: Message): boolean {
  return (
    message.kind === "activity" &&
    Boolean(message.tool) &&
    !message.comm &&
    !message.tool!.name.startsWith("error:") &&
    !isPermissionAuditActivity(message.tool!.name)
  );
}

function groupOutcome(items: Message[]): boolean | undefined {
  const latestOutcomes = new Map<string, boolean | undefined>();
  for (const { tool } of items) {
    if (tool) {
      latestOutcomes.set(JSON.stringify([tool.name, tool.display?.target]), tool.ok);
    }
  }
  let running = false;
  for (const ok of latestOutcomes.values()) {
    if (ok === false) return false;
    if (ok === undefined) running = true;
  }
  return running ? undefined : true;
}

export function collapseActivities(messages: Message[], mode: ActivityDisplayMode): TranscriptItem[] {
  if (mode === "detailed") {
    return messages.map((message) => ({ kind: "message", message }));
  }

  const result: TranscriptItem[] = [];
  let activeGroup: ActivityGroupItem | null = null;
  let activeIsRoutineOnly = false;
  let lastActivityDay = "";
  let lastSpeakerId: string | undefined;

  const flush = () => {
    if (!activeGroup) return;
    activeGroup.ok = groupOutcome(activeGroup.items);
    result.push(activeGroup);
    activeGroup = null;
    activeIsRoutineOnly = false;
  };

  for (const m of messages) {
    if (!isCollapsibleActivity(m)) {
      flush();
      result.push({ kind: "message", message: m });
      continue;
    }

    const day = new Date(m.at).toDateString();
    const speakerId = m.from?.botId;
    if (activeGroup && (day !== lastActivityDay || speakerId !== lastSpeakerId)) {
      flush();
    }

    const tool = m.tool!;
    const stepLabel = parseStepLabel(tool.name);

    if (stepLabel) {
      if (activeGroup && activeGroup.isStep && activeGroup.label === stepLabel) {
        activeGroup.items.push(m);
      } else {
        flush();
        activeGroup = {
          kind: "activity-group",
          id: m.id,
          at: m.at,
          from: m.from,
          label: stepLabel,
          isStep: true,
          ok: tool.ok,
          items: [m],
        };
        activeIsRoutineOnly = false;
      }
    } else if (activeGroup && activeGroup.isStep) {
      activeGroup.items.push(m);
    } else {
      const label = resolveToolLabel(tool);
      const routine = isRoutineTool(tool);
      const failed = tool.ok === false;
      const activeEndedFailed = activeGroup?.items.at(-1)?.tool?.ok === false;

      if (failed) {
        if (activeGroup && (activeGroup.label === label || (activeIsRoutineOnly && routine))) {
          activeGroup.items.push(m);
        } else {
          flush();
          activeGroup = {
            kind: "activity-group",
            id: m.id,
            at: m.at,
            from: m.from,
            label,
            isStep: false,
            ok: tool.ok,
            items: [m],
          };
          activeIsRoutineOnly = false;
        }
      } else if (routine) {
        if (activeGroup && (!activeEndedFailed || activeGroup.label === label)) {
          activeGroup.items.push(m);
          if (activeIsRoutineOnly && activeGroup.label !== label) {
            activeGroup.label = "Checking project";
          }
        } else {
          flush();
          activeGroup = {
            kind: "activity-group",
            id: m.id,
            at: m.at,
            from: m.from,
            label,
            isStep: false,
            ok: tool.ok,
            items: [m],
          };
          activeIsRoutineOnly = true;
        }
      } else if (activeGroup && !activeIsRoutineOnly && activeGroup.label === label) {
        activeGroup.items.push(m);
      } else {
        flush();
        activeGroup = {
          kind: "activity-group",
          id: m.id,
          at: m.at,
          from: m.from,
          label,
          isStep: false,
          ok: tool.ok,
          items: [m],
        };
        activeIsRoutineOnly = false;
      }
    }

    lastActivityDay = day;
    lastSpeakerId = speakerId;
  }

  flush();
  return result;
}

export const MIN_CHAT_WIDTH = 340;

export const PANEL_MIN_WIDTHS = {
  preview: 320,
  tasks: 280,
  goals: 340,
  activity: 320,
} as const;

export interface DockedPanelsInput {
  /** Measured width of `<main>` (already excludes Sidebar and App-level Settings/Computer panels). */
  mainWidth: number;
  previewOpen: boolean;
  tasksOpen: boolean;
  goalsOpen?: boolean;
  activityOpen?: boolean;
  /** Whether the viewport is wide enough for static side-panel docking (>= 860px). */
  isLargeScreen: boolean;
  minChatWidth?: number;
}

export interface DockedPanelsResolution {
  /** Whether Quick Preview should render as an overlay drawer instead of docking statically. */
  previewAsDrawer: boolean;
  /** Whether Tasks should dock statically inside `<main>`. */
  tasksDocked: boolean;
  /** Whether Goals should dock statically inside `<main>`. */
  goalsDocked: boolean;
  /** Whether Room Activity should dock statically inside `<main>`. */
  activityDocked: boolean;
}

/**
 * Guarantees the chat column keeps at least `MIN_CHAT_WIDTH` (340px) when multiple
 * right-hand panels are open (for example Quick Preview + Buddy Settings or Tasks + Goals).
 * Panels that don't fit alongside chat + higher-priority docked panels are demoted to drawers.
 */
export function resolveDockedPanels(input: DockedPanelsInput): DockedPanelsResolution {
  const minChat = input.minChatWidth ?? MIN_CHAT_WIDTH;
  if (!input.isLargeScreen || input.mainWidth <= 0) {
    return {
      previewAsDrawer: input.previewOpen,
      tasksDocked: false,
      goalsDocked: false,
      activityDocked: false,
    };
  }

  let remaining = input.mainWidth - minChat;
  let goalsDocked = false;
  let activityDocked = false;
  let tasksDocked = false;
  let previewDocked = false;

  if (input.goalsOpen && remaining >= PANEL_MIN_WIDTHS.goals) {
    goalsDocked = true;
    remaining -= PANEL_MIN_WIDTHS.goals;
  } else if (input.activityOpen && remaining >= PANEL_MIN_WIDTHS.activity) {
    activityDocked = true;
    remaining -= PANEL_MIN_WIDTHS.activity;
  }

  if (input.tasksOpen && remaining >= PANEL_MIN_WIDTHS.tasks) {
    tasksDocked = true;
    remaining -= PANEL_MIN_WIDTHS.tasks;
  }

  if (input.previewOpen && remaining >= PANEL_MIN_WIDTHS.preview) {
    previewDocked = true;
    remaining -= PANEL_MIN_WIDTHS.preview;
  }

  return {
    previewAsDrawer: input.previewOpen && !previewDocked,
    tasksDocked,
    goalsDocked,
    activityDocked,
  };
}

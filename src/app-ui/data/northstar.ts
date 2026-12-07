/**
 * The one scripted dataset behind every showcase (one-to-one-parity-spec.md §3).
 * Text is verbatim from the 6 Dec 2026 app captures; the four lines the captures
 * cut off come from docs/website/design/demo-copy-gaps.md (Marty).
 */
import type { GoalRecord } from "@/lib/goals";
import type { PreviewComment } from "@/lib/previewCommentsStore";
import type { ProposedBuddy } from "@/lib/workspaceOnboarding";
import type { Bot, Group, Message } from "@/state/store";
import type { ProjectRecord } from "@/types/gbs";

/** Fixed clock so labels never drift: Sun 6 Dec 2026, local time. */
const DAY = new Date(2026, 11, 6);
export const at = (h: number, m: number) => new Date(DAY.getFullYear(), DAY.getMonth(), DAY.getDate(), h, m).getTime();
export const DEMO_NOW = at(10, 21);

export const PERSON = { name: "Alex", initials: "A" };

const bot = (id: string, name: string, title: string, color: Bot["color"], extra: Partial<Bot> = {}): Bot => ({
  id,
  threadId: `t-${id}`,
  name,
  title,
  description: "",
  color,
  unread: false,
  messages: [],
  ...extra,
});

/** Canonical colours: the workspace captures (spec §3). */
export const BOTS: Bot[] = [
  bot("yv", "Yv", "CEO", "purple", { pinned: true }),
  bot("soso", "SoSo", "Developer", "orange"),
  bot("z", "Z", "UI/UX Designer", "blue"),
  bot("marty", "Marty", "Marketer", "red"),
  bot("dell", "Dell", "Tester", "green"),
];
export const botById = (id: string) => BOTS.find((b) => b.id === id)!;
const from = (id: string) => {
  const b = botById(id);
  return { botId: b.id, name: b.name, color: b.color };
};

export const PROJECT: ProjectRecord = {
  id: "northstar-web",
  name: "northstar-web",
  mention: "northstar-web",
  path: "~/Projects/northstar-web",
  source: "existing",
  addedAt: at(9, 0),
  missing: false,
};

export const ROOM_NAME = "Northstar Website";
export const BULLETIN = "Design, build, and QA the flagship landing page for #northstar-web.";

const text = (id: string, role: Message["role"], t: string, when: number, sender?: string): Message => ({
  id,
  role,
  kind: "text",
  text: t,
  at: when,
  ...(sender ? { from: from(sender) } : {}),
});

/** Transcript, in order (capture 01 + demo-copy-gaps §1–2). */
export const MSG = {
  brief: text(
    "m1",
    "user",
    "@Yv, plan the flagship landing page for #northstar-web: design it, build it, and QA it in Preview.",
    at(10, 2),
  ),
  plan: text(
    "m2",
    "bot",
    "Here's the plan: Z sets the layout tokens and hero rhythm, SoSo builds the responsive page, and Dell runs a live Preview QA pass.\n\n@Z, set the layout tokens and hero rhythm in `design-brief.md`, then hand off to SoSo.",
    at(10, 3),
    "yv",
  ),
  tokens: text(
    "m3",
    "bot",
    "Layout tokens and typography scale are locked in — dark `#0b0d12` canvas, 1px `#232938` hairlines, 44px mobile tap targets, and AA+ button contrast.\n\n@SoSo, build `index.html` and `styles.css` in #northstar-web and open the live page in Preview.",
    at(10, 6),
    "z",
  ),
  built: text(
    "m4",
    "bot",
    "Built [index.html](index.html) and [styles.css](styles.css) with responsive breakpoints and semantic landmarks. Opened live in Studio Preview.\n\n@Dell, run a responsive + contrast review and leave pinned comments on anything that needs polish.",
    at(10, 12),
    "soso",
  ),
  review: text(
    "m5",
    "bot",
    "Reviewed `index.html` at 1440px and 390px in Studio Preview:\n\n- **Pass:** Headline wraps cleanly, AA contrast on `#2563eb` CTA (`5.17:1`), zero horizontal overflow.\n- **2 comments pinned in Preview:** #1 asks for a slightly taller mobile button hit area and #2 flags the eyebrow letter-spacing.\n\nReady for your final look, Alex.",
    at(10, 18),
    "dell",
  ),
} as const;

/** Tool activity rows, collapsed into ActivityGroupPill by the app's collapseActivities. */
export const activity = (id: string, sender: string, tool: string, when: number, ok?: boolean): Message => ({
  id,
  role: "bot",
  kind: "activity",
  tool: { name: tool, ...(ok === undefined ? {} : { ok }) },
  at: when,
  from: from(sender),
});

export const ROOM: Group = {
  id: "room-northstar",
  threadId: "t-room-northstar",
  name: ROOM_NAME,
  memberIds: BOTS.map((b) => b.id),
  bulletin: BULLETIN,
  unread: false,
  createdAt: at(9, 58),
  busyBotId: null,
  queuedBotIds: [],
  goals: { approval: "main" },
  permissionMode: { mode: "ask" },
  messages: [MSG.brief, MSG.plan, MSG.tokens, MSG.built, MSG.review],
};

/** Room header ThinkingChip: no effort stored → the app's "Default" label (capture 01). */
export const INSTANCES = [
  {
    instanceId: "engine",
    driverKind: "engine",
    displayName: "Engine",
    models: { default: "studio", options: [{ id: "studio", label: "Studio", efforts: ["quick", "balanced", "thorough"] as Array<"quick" | "balanced" | "thorough"> }] },
  },
];
export const ROOM_THINKING_SELECTION = { instanceId: "engine", model: "studio" };

// ── Goals (capture 02 + demo-copy-gaps §3–4) ────────────────────────────────

const goal = (g: Partial<GoalRecord> & Pick<GoalRecord, "id" | "title" | "status">): GoalRecord =>
  ({
    scope: { kind: "room", id: "room-northstar" },
    parentId: null,
    detail: "",
    ownerBotId: null,
    reviewerBotId: null,
    position: 0,
    notes: [],
    revision: 1,
    createdBy: { kind: "bot", name: "Yv" },
    createdAt: at(10, 3),
    updatedAt: at(10, 18),
    log: [],
    ...g,
  }) as GoalRecord;

export const MAIN_GOAL_ID = "g-main";
export const PROPOSED_GOAL_ID = "g-pricing";

export const GOALS: GoalRecord[] = [
  goal({
    id: MAIN_GOAL_ID,
    title: "Build Northstar landing page",
    detail: "Design, build, and verify the responsive landing page for #northstar-web in Studio Preview.",
    status: "in_progress",
    ownerBotId: "yv",
  }),
  goal({ id: "g-hero", parentId: MAIN_GOAL_ID, title: "Hero layout & design tokens", status: "done", ownerBotId: "z" }),
  goal({ id: "g-build", parentId: MAIN_GOAL_ID, title: "Build responsive HTML & CSS", status: "done", ownerBotId: "soso" }),
  goal({ id: "g-qa", parentId: MAIN_GOAL_ID, title: "Responsive & contrast QA", status: "in_review", ownerBotId: "dell", reviewerBotId: "yv" }),
  goal({
    id: PROPOSED_GOAL_ID,
    title: "Add pricing & booking flow",
    detail: "Create pricing tiers, FAQ accordion, and a discovery-call booking form for the landing page.",
    status: "proposed",
    ownerBotId: "yv",
  }),
];

// ── Preview comments (capture 03) ───────────────────────────────────────────

export const COMMENTS: PreviewComment[] = [
  {
    id: "c-cta",
    anchor: { kind: "pin", x: 0.22, y: 0.53 },
    body: "Bump the primary CTA hit area to 44px on mobile so it passes touch target guidelines.",
    status: "open",
    author: "Dell",
    createdAt: DEMO_NOW - 3 * 60_000,
    updatedAt: DEMO_NOW - 3 * 60_000,
  },
  {
    id: "c-h1",
    anchor: { kind: "area", x: 0.04, y: 0.19, width: 0.62, height: 0.18 },
    body: "Hero headline wraps cleanly at 390px and passes AA contrast. Good to ship once #1 is tuned.",
    status: "open",
    author: "Dell",
    createdAt: DEMO_NOW - 3 * 60_000,
    updatedAt: DEMO_NOW - 3 * 60_000,
  },
];

// ── Approval request (spec §4.5) ────────────────────────────────────────────

export const APPROVAL_MESSAGE: Message = {
  id: "m-approval",
  role: "bot",
  kind: "options",
  at: at(10, 20),
  from: from("soso"),
  card: {
    title: "Save updated index.html",
    subtitle: "Save updated index.html to #northstar-web?",
    options: ["Allow", "Deny", "Always allow"],
    requestType: "permission",
    tool: "Write",
    risk: "everyday",
    details: {
      what: "Write file",
      where: "#northstar-web/index.html",
      buddy: "SoSo",
      project: "#northstar-web",
      risk: "everyday",
    },
  },
};

// ── Onboarding team review (capture 08; reasons from spec §4.2) ─────────────

const proposed = (id: string, name: string, title: string, reason: string): ProposedBuddy => ({
  id,
  name,
  title,
  description: reason,
  reason,
  modelSelection: null,
});

/** First team: capture 08. Regenerate swaps in the app's own proposeTeam() output. */
export const DEVELOPMENT_TEAM = {
    focus: "Development" as const,
    team: [
      proposed("yv", "Yv", "CEO", "Plans work and coordinates handoffs."),
      proposed("z", "Z", "UI/UX Designer", "Designs layouts and visual systems."),
      proposed("soso", "SoSo", "Developer", "Writes code and wires up files."),
      proposed("marty", "Marty", "Marketer", "Crafts positioning and launch copy."),
      proposed("dell", "Dell", "Tester", "Verifies accessibility and quality."),
    ],
};

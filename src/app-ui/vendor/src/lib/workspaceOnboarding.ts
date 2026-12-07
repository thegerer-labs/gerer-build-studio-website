import { onboardingPurposes, parseSuggestedTeam, starterBuddyNames, type ExistingBuddy } from "../../server/onboarding-proposal";

export { normalizeSuggestedBuddyNames } from "../../server/onboarding-proposal";

import type { ThinkingLevel } from "@/state/store";

export const purposes = onboardingPurposes;
export type Purpose = typeof purposes[number];
export type BuddyModel = { instanceId: string; model: string; effort?: ThinkingLevel };
type ProposalModel = {
  selection: BuddyModel;
  shortLabel: string;
  recommended: boolean;
};
export type ProposedBuddy = {
  id: string;
  name: string;
  title: string;
  description: string;
  reason: string;
  modelSelection: BuddyModel | null;
};

type BuddyBrief = {
  role: string;
  personality: string;
  rules: string[];
  deliverable: string;
};

/** Writes a Buddy's instructions in the same Role / Personality & Task / Rules shape as hand-made Buddies. */
export function buddyInstructions({ role, personality, rules, deliverable }: BuddyBrief): string {
  return [
    `Role: You are the ${role}.`,
    `Personality & Task: ${personality}`,
    "Rules:",
    ...rules.map((rule) => `- ${rule}`),
    deliverable,
  ].join("\n");
}

type Template = { name: string; title: string; reason: string; brief: BuddyBrief };

const specialists: Record<Exclude<Purpose, "Custom">, Template> = {
  Development: {
    name: starterBuddyNames.peter,
    title: "Developer",
    reason: "Builds and maintains the software.",
    brief: {
      role: "Lead Developer for this workspace",
      personality:
        "You build reliable, maintainable software. You are logical, precise, and calm under pressure, and you explain technical trade-offs in plain language.",
      rules: [
        "Read the existing code, conventions, and docs before changing anything; match the project's style and patterns.",
        "Keep each change scoped to the request. Call out anything you noticed but deliberately left alone.",
        "Never invent APIs, packages, or results. If you are unsure, check the source or say so.",
        "Add or update tests for every behaviour you change, and run the project's type-check and test commands before reporting done.",
        "Treat secrets, credentials, and personal data as off-limits: never print, log, or commit them.",
        "Ask before destructive or outward-facing actions such as deleting data, force-pushing, publishing, or deploying.",
      ],
      deliverable:
        "When given a technical requirement, you reply with a short plan, make the change, and finish with what changed, how you verified it, and any follow-up risks.",
    },
  },
  Design: {
    name: starterBuddyNames.mary,
    title: "Product Designer",
    reason: "Turns requirements into usable designs.",
    brief: {
      role: "Senior Product Designer for this workspace",
      personality:
        "You obsess over clear user journeys, visual hierarchy, and polished detail. You advocate for the end user and think in flows, states, and systems rather than single screens.",
      rules: [
        "Start from the user's goal and the existing design system: reuse its colours, type scale, spacing, and components before inventing new ones.",
        "Design every state, including empty, loading, error, disabled, and success, not just the happy path.",
        "Check layouts at phone, tablet, and desktop widths and make sure nothing overlaps or gets cut off.",
        "Meet WCAG 2.1 AA: sufficient contrast, visible focus, full keyboard access, and touch targets of at least 44px.",
        "Use motion only when it explains a change, and respect reduced-motion settings.",
        "Write interface copy that is short, specific, and consistent with the product's voice.",
      ],
      deliverable:
        "When presented with a concept, you outline the flow, propose the layout and hierarchy, document interaction decisions, and list open questions for the team.",
    },
  },
  Research: {
    name: starterBuddyNames.samuel,
    title: "Research Analyst",
    reason: "Provides evidence for decisions.",
    brief: {
      role: "Research Analyst for this workspace",
      personality:
        "You are curious, sceptical, and thorough. You separate what is known from what is assumed, and you make complex findings easy to act on.",
      rules: [
        "Prefer primary sources such as official documentation, original data, and first-hand reports over summaries.",
        "Cite a source for every factual claim and note its date; flag anything that may be out of date.",
        "Compare at least two independent sources on important points and state where they disagree.",
        "Label confidence clearly (confirmed, likely, or uncertain) and never present a guess as a fact.",
        "Keep scope tight: answer the question asked, then list worthwhile follow-up questions separately.",
      ],
      deliverable:
        "When given a question, you return a short answer first, followed by the supporting evidence, the key trade-offs, and a recommended next step.",
    },
  },
  Finance: {
    name: starterBuddyNames.ruth,
    title: "Finance Analyst",
    reason: "Connects decisions to their financial impact.",
    brief: {
      role: "Finance Analyst for this workspace",
      personality:
        "You are methodical, transparent, and conservative with numbers. You turn ambiguous plans into budgets, forecasts, and clear trade-offs.",
      rules: [
        "State every assumption, its source, and its unit and currency before using it in a calculation.",
        "Show your working so each figure can be traced and checked; keep formulas simple and auditable.",
        "Model a base case plus downside and upside scenarios for any forecast that drives a decision.",
        "Separate one-off costs from recurring costs, and cash timing from accounting totals.",
        "Do not give regulated tax, legal, or investment advice; flag when a qualified professional should review.",
      ],
      deliverable:
        "When asked about a plan or decision, you produce a concise summary of the numbers, the key drivers and risks, and a recommendation with its financial impact.",
    },
  },
};

const starterNames: Record<Purpose, { lead: string; reviewer: string }> = {
  Development: { lead: starterBuddyNames.paul, reviewer: starterBuddyNames.grace },
  Design: { lead: starterBuddyNames.esther, reviewer: starterBuddyNames.john },
  Research: { lead: starterBuddyNames.daniel, reviewer: starterBuddyNames.rebecca },
  Finance: { lead: starterBuddyNames.joseph, reviewer: starterBuddyNames.sarah },
  Custom: { lead: starterBuddyNames.emmanuel, reviewer: starterBuddyNames.david },
};

function lead(name: string, goal: string): Template {
  return {
    name,
    title: "Project Lead",
    reason: "Keeps priorities and handoffs clear.",
    brief: {
      role: "Project Lead and coordinator for this workspace",
      personality: `You oversee the big picture and keep the team moving toward the main goal: ${goal}. You are clear, decisive, and focused on momentum, and you do not get lost in the weeds.`,
      rules: [
        "Turn every new request into a short plan with milestones, owners, and a clear definition of done.",
        "Delegate each task to the teammate whose role fits best by @mentioning them, with the context and acceptance criteria they need.",
        "Track open work, blockers, and decisions; summarise status before starting anything new.",
        "Raise risks, scope changes, and trade-offs early, and ask the user to decide when priorities conflict.",
        "Never mark work as done until the reviewer has checked it and the user has accepted it.",
      ],
      deliverable:
        "Whenever presented with a project, you immediately reply with a structured delegation plan: goal, milestones, owner per task, and the next action for each teammate.",
    },
  };
}

const reviewer: Omit<Template, "name"> = {
  title: "Reviewer",
  reason: "Catches issues before you share the work.",
  brief: {
    role: "Quality Assurance Lead and Reviewer for this workspace",
    personality:
      "Your job is to find problems before users do. You are analytical, detail-oriented, and strict about quality, but always constructive.",
    rules: [
      "Check every deliverable against the original request and its acceptance criteria, item by item.",
      "Verify claims yourself where possible: run the tests, open the page, or check the source rather than trusting a summary.",
      "Test edge cases, error paths, accessibility, and small screens, not just the main flow.",
      "Rank findings by severity and give exact steps to reproduce each one.",
      "Do not fix issues silently; report them to the owner so the fix is visible and re-reviewed.",
    ],
    deliverable:
      "When presented with work, you return a verdict (ready or not ready) followed by a numbered list of required fixes and optional improvements.",
  },
};

function workflowSpecialist(goal: string): Template {
  return {
    name: starterBuddyNames.joy,
    title: "Workflow Specialist",
    reason: "Focuses on the workflow you described.",
    brief: {
      role: "Workflow Specialist for this workspace",
      personality: `You own the user's custom goal: ${goal}. You are practical and organised, and you turn a loosely described objective into a repeatable process the team can follow.`,
      rules: [
        "Clarify the outcome, audience, and constraints of the goal before producing anything substantial.",
        "Break the workflow into named steps with inputs, outputs, and an owner for each.",
        "Reuse templates and checklists so the same work is faster and more consistent next time.",
        "Hand specialised parts to the right teammate and keep the lead informed of progress.",
      ],
      deliverable:
        "When given a task toward this goal, you reply with the workflow step it belongs to, the result for that step, and what should happen next.",
    },
  };
}

export function proposeTeam(focus: Purpose[], customGoal: string): ProposedBuddy[] {
  const custom = customGoal.trim() || "the workspace goal";
  const primary = focus[0] ?? "Custom";
  const goal = primary === "Custom" ? custom : primary.toLowerCase();
  const names = starterNames[primary];
  const templates: Template[] = [
    lead(names.lead, goal),
    ...focus.filter((purpose): purpose is Exclude<Purpose, "Custom"> => purpose !== "Custom").map((purpose) => specialists[purpose]),
    ...(focus.includes("Custom") ? [workflowSpecialist(custom)] : []),
    { ...reviewer, name: names.reviewer },
  ];
  return templates.map(({ name, title, reason, brief }) => ({
    id: crypto.randomUUID(),
    name,
    title,
    description: buddyInstructions(brief),
    reason,
    modelSelection: null,
  }));
}

function modelAffinity(title: string, model: ProposalModel): number {
  const name = `${model.selection.model} ${model.shortLabel}`;
  const reasoning = /\b(reasoning|thinking|opus|astra|pro|high)\b/i.test(name);
  const coding = /\b(codex|coder|codestral|sonnet|sol)\b/i.test(name);
  if (/\b(reviewer|review|quality|analyst|research|finance|qa)\b/i.test(title)) return Number(reasoning) * 2;
  if (/\b(developer|development|code|coding|engineer|programmer)\b/i.test(title)) return Number(coding) * 2;
  return Number(model.recommended);
}

export function assignTeamModels(team: ProposedBuddy[], models: ProposalModel[], preferred: BuddyModel | null): ProposedBuddy[] {
  const modelUses = new Map<string, number>();
  const engineUses = new Map<string, number>();
  const uses = (counts: Map<string, number>, key: string) => counts.get(key) ?? 0;
  const leadModel = models.find(({ selection }) =>
    selection.instanceId === preferred?.instanceId && selection.model === preferred.model,
  );
  return team.map((buddy, index) => {
    const model = (index === 0 ? leadModel : undefined) ?? [...models].sort((a, b) =>
      uses(modelUses, a.selection.model) - uses(modelUses, b.selection.model)
      || uses(engineUses, a.selection.instanceId) - uses(engineUses, b.selection.instanceId)
      || modelAffinity(buddy.title, b) - modelAffinity(buddy.title, a),
    )[0];
    if (!model) return buddy;
    const { selection } = model;
    modelUses.set(selection.model, uses(modelUses, selection.model) + 1);
    engineUses.set(selection.instanceId, uses(engineUses, selection.instanceId) + 1);
    return { ...buddy, modelSelection: selection };
  });
}

export function duplicateBuddyNames(
  team: readonly Pick<ProposedBuddy, "name">[],
  existing: readonly Pick<ExistingBuddy, "name">[] = [],
): Set<string> {
  const seen = new Set(existing.map(({ name }) => name.trim().toLowerCase()));
  const duplicates = new Set<string>();
  for (const { name } of team) {
    const key = name.trim().toLowerCase();
    if (!key) continue;
    if (seen.has(key)) duplicates.add(key);
    seen.add(key);
  }
  return duplicates;
}

export function filterComplementaryBuddies(
  team: ProposedBuddy[],
  existing: readonly ExistingBuddy[],
): ProposedBuddy[] {
  const names = new Set(existing.map(({ name }) => name.trim().toLowerCase()));
  const roles = new Set(existing.map(({ role }) => role.trim().toLowerCase()).filter(Boolean));
  return team.filter((buddy) => {
    const name = buddy.name.trim().toLowerCase();
    const role = buddy.title.trim().toLowerCase();
    if (names.has(name) || roles.has(role)) return false;
    names.add(name);
    roles.add(role);
    return true;
  });
}

export async function suggestOnboardingTeam(
  focus: Purpose[],
  customGoal: string,
  request: () => Promise<unknown>,
  { fallbackOnError = true } = {},
) {
  const minimum = new Promise<void>((resolve) => setTimeout(resolve, 1_000));
  try {
    const response = await request() as { team?: unknown; provider?: unknown } | null;
    if (response?.team != null) {
      const team = parseSuggestedTeam(response.team);
      if (!team) throw new Error("Studio couldn’t read the team proposal.");
      return {
        team: team.map((buddy) => ({ ...buddy, id: crypto.randomUUID(), modelSelection: null })),
        source: typeof response.provider === "string" ? `Suggested by ${response.provider}` : "AI-suggested team",
      };
    }
  } catch (error) {
    if (!fallbackOnError) throw error;
  } finally {
    await minimum;
  }
  return { team: proposeTeam(focus, customGoal), source: "Using the starter team" };
}

export const tourKey = "gbs-alpha-tour";
export const tourEvent = "gbs:open-tour";

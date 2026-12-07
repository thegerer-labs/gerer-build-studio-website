import type { InstanceInfo, ModelSelection, ThinkingLevel } from "@/state/store";

export const THINKING_LEVEL_ORDER: ReadonlyArray<ThinkingLevel> = [
  "quick",
  "balanced",
  "thorough",
  "extra",
  "max",
];

export interface ThinkingLevelMeta {
  level: ThinkingLevel;
  label: string;
  hint: string;
  isDefault?: boolean;
}

export const THINKING_LEVEL_META: Record<ThinkingLevel, ThinkingLevelMeta> = {
  quick: {
    level: "quick",
    label: "Quick",
    hint: "Fastest answers, light thinking",
  },
  balanced: {
    level: "balanced",
    label: "Balanced",
    hint: "Good for most work",
    isDefault: true,
  },
  thorough: {
    level: "thorough",
    label: "Thorough",
    hint: "Thinks longer on harder tasks",
  },
  extra: {
    level: "extra",
    label: "Extra thorough",
    hint: "For tricky problems; slower",
  },
  max: {
    level: "max",
    label: "Maximum",
    hint: "Deepest thinking; slowest, uses the most of your plan",
  },
};

export const STANDARD_THINKING_LABEL = "Standard";
export const DEFAULT_THINKING_LABEL = "Default";
export const DEFAULT_THINKING_HINT = "Uses the model's default thinking level.";
export const NO_THINKING_TOOLTIP = "This model doesn't have thinking levels.";

export function thinkingLevelLabel(level: ThinkingLevel | undefined): string {
  return level ? THINKING_LEVEL_META[level].label : STANDARD_THINKING_LABEL;
}

export function thinkingLevelHint(level: ThinkingLevel | undefined): string {
  return level ? THINKING_LEVEL_META[level].hint : NO_THINKING_TOOLTIP;
}

export interface ThinkingMenuCoords {
  top?: number;
  bottom?: number;
  right: number;
  maxHeight: number;
  placement: "below" | "above";
}

/**
 * Computes fixed viewport coordinates for ThinkingMenu, flipping upward when
 * space below the trigger is insufficient and clamping maxHeight so every
 * option stays reachable within the viewport.
 */
export function computeThinkingMenuCoords(
  triggerRect: { top: number; bottom: number; right: number },
  viewport: { width: number; height: number },
  itemCount: number,
): ThinkingMenuCoords {
  const margin = 8;
  const gap = 8;
  const width = Math.min(356, Math.max(240, viewport.width - margin * 2));
  const right = Math.max(margin, Math.min(viewport.width - triggerRect.right, viewport.width - width - margin));
  const estimatedHeight = Math.min(380, 52 + Math.max(1, itemCount) * 56);
  const spaceBelow = Math.max(0, viewport.height - triggerRect.bottom - gap - margin);
  const spaceAbove = Math.max(0, triggerRect.top - gap - margin);

  if (spaceBelow < estimatedHeight && spaceAbove > spaceBelow) {
    return {
      bottom: Math.max(margin, viewport.height - triggerRect.top + gap),
      right,
      maxHeight: Math.max(120, Math.min(380, spaceAbove)),
      placement: "above",
    };
  }
  return {
    top: Math.max(margin, triggerRect.bottom + gap),
    right,
    maxHeight: Math.max(120, Math.min(380, spaceBelow)),
    placement: "below",
  };
}

export function snapClientThinkingLevel(
  target: ThinkingLevel,
  supported: ReadonlyArray<ThinkingLevel>,
): ThinkingLevel | undefined {
  if (!supported.length) return undefined;
  if (supported.includes(target)) return target;
  const targetIdx = THINKING_LEVEL_ORDER.indexOf(target);
  let best = supported[0]!;
  let bestDist = Math.abs(THINKING_LEVEL_ORDER.indexOf(best) - targetIdx);
  for (const candidate of supported.slice(1)) {
    const dist = Math.abs(THINKING_LEVEL_ORDER.indexOf(candidate) - targetIdx);
    if (dist < bestDist) {
      best = candidate;
      bestDist = dist;
    }
  }
  return best;
}

export interface ModelThinkingInfo {
  modelLabel: string;
  supportedLevels: ThinkingLevel[];
  defaultLevel?: ThinkingLevel;
  effectiveLevel?: ThinkingLevel;
  displayLabel: string;
  hint: string;
  supported: boolean;
}

export type ThinkingInstanceLike = Pick<InstanceInfo, "instanceId" | "models">;

export function modelThinkingInfo(
  instances: ReadonlyArray<ThinkingInstanceLike>,
  selection: Pick<ModelSelection, "instanceId" | "model" | "label" | "effort"> | null | undefined,
): ModelThinkingInfo {
  if (!selection) {
    return {
      modelLabel: "",
      supportedLevels: [],
      displayLabel: STANDARD_THINKING_LABEL,
      hint: NO_THINKING_TOOLTIP,
      supported: false,
    };
  }
  const instance = instances.find((i) => i.instanceId === selection.instanceId);
  const option = instance?.models.options.find((o) => o.id === selection.model);
  const modelLabel = option?.label ?? selection.label ?? selection.model;
  const supportedLevels = THINKING_LEVEL_ORDER.filter((lvl) => option?.efforts?.includes(lvl));
  if (!supportedLevels.length) {
    return {
      modelLabel,
      supportedLevels: [],
      displayLabel: STANDARD_THINKING_LABEL,
      hint: NO_THINKING_TOOLTIP,
      supported: false,
    };
  }
  const defaultLevel =
    option?.defaultEffort && supportedLevels.includes(option.defaultEffort)
      ? option.defaultEffort
      : snapClientThinkingLevel("balanced", supportedLevels);
  // TH-QA-05: A legacy stored selection with no `effort` preserves provider
  // default and renders "Default" rather than misleadingly claiming "Balanced".
  if (selection.effort === undefined) {
    return {
      modelLabel,
      supportedLevels,
      defaultLevel,
      effectiveLevel: undefined,
      displayLabel: DEFAULT_THINKING_LABEL,
      hint: DEFAULT_THINKING_HINT,
      supported: true,
    };
  }
  const effectiveLevel = supportedLevels.includes(selection.effort)
    ? selection.effort
    : defaultLevel;
  return {
    modelLabel,
    supportedLevels,
    defaultLevel,
    effectiveLevel,
    displayLabel: thinkingLevelLabel(effectiveLevel),
    hint: thinkingLevelHint(effectiveLevel),
    supported: true,
  };
}

export function resolveEffortOnModelSwitch(
  previousEffort: ThinkingLevel | undefined,
  nextSupportedLevels: ReadonlyArray<ThinkingLevel>,
  nextDefaultEffort?: ThinkingLevel,
): { nextEffort: ThinkingLevel | undefined; snapped: boolean; toast?: string } {
  const ordered = THINKING_LEVEL_ORDER.filter((lvl) => nextSupportedLevels.includes(lvl));
  if (!ordered.length) {
    if (previousEffort) {
      return {
        nextEffort: undefined,
        snapped: true,
        toast: `${thinkingLevelLabel(previousEffort)} isn't available on this model, using ${STANDARD_THINKING_LABEL}.`,
      };
    }
    return { nextEffort: undefined, snapped: false };
  }

  if (!previousEffort) {
    const fallback =
      nextDefaultEffort && ordered.includes(nextDefaultEffort)
        ? nextDefaultEffort
        : snapClientThinkingLevel("balanced", ordered);
    return { nextEffort: fallback, snapped: false };
  }

  if (ordered.includes(previousEffort)) {
    return { nextEffort: previousEffort, snapped: false };
  }

  const snappedLevel = snapClientThinkingLevel(previousEffort, ordered)!;
  return {
    nextEffort: snappedLevel,
    snapped: true,
    toast: `${thinkingLevelLabel(previousEffort)} isn't available on this model, using ${thinkingLevelLabel(snappedLevel)}.`,
  };
}

/**
 * Resolves a model switch when the Buddy may also have a direct-chat Thinking
 * override (`chatThinking`). Computes snap/toast from the effective chat level
 * so switching models preserves the override when supported or snaps + toasts
 * when the new model does not support it (TH-QA-09).
 */
export function resolveModelSwitchWithChatOverride(
  buddyEffort: ThinkingLevel | undefined,
  chatThinking: ThinkingLevel | null | undefined,
  nextSupportedLevels: ReadonlyArray<ThinkingLevel>,
  nextDefaultEffort?: ThinkingLevel,
): {
  modelEffort: ThinkingLevel | undefined;
  chatThinking?: ThinkingLevel | null;
  toast?: string;
} {
  const buddyResolved = resolveEffortOnModelSwitch(buddyEffort, nextSupportedLevels, nextDefaultEffort);
  if (chatThinking) {
    const chatResolved = resolveEffortOnModelSwitch(chatThinking, nextSupportedLevels, nextDefaultEffort);
    return {
      modelEffort: buddyResolved.nextEffort,
      chatThinking: chatResolved.nextEffort ?? null,
      ...(chatResolved.toast ? { toast: chatResolved.toast } : {}),
    };
  }
  return {
    modelEffort: buddyResolved.nextEffort,
    ...(buddyResolved.toast ? { toast: buddyResolved.toast } : {}),
  };
}

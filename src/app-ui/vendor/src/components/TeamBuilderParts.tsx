import { useId, useState, type ReactNode } from "react";
import { AlertCircle, ChartNoAxesCombined, Check, Code2, LayoutTemplate, Pencil, Search, Settings2, Sparkles, Trash2, X } from "lucide-react";
import { cn } from "@/lib/cn";
import { stateForBot } from "@/lib/mascot";
import type { OnboardingInstanceRow } from "@/lib/onboardingCopy";
import { modelThinkingInfo, resolveEffortOnModelSwitch } from "@/lib/thinking";
import { purposes, type ProposedBuddy, type Purpose } from "@/lib/workspaceOnboarding";
import type { ThinkingLevel } from "@/state/store";
import { MausAvatar } from "./Avatar";
import { ProviderMark } from "./ProviderIcons";
import { ThinkingChip, ThinkingSnapToast } from "./ThinkingChip";
import "./Onboarding.css";

export const inputClass =
  "w-full rounded-xl border border-hairline/70 bg-panel px-4 py-3 text-[14px] text-ink placeholder:text-ink-secondary/55 transition-colors hover:border-hairline focus:border-accent/70 focus:bg-card focus:outline-none focus:ring-3 focus:ring-accent/20 disabled:opacity-50";

export const primaryPill =
  "gbs-onboard-cta inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-full bg-accent px-6 py-2.5 text-[14px] font-semibold text-white transition-all duration-150 hover:brightness-110 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-40";

export const ghostButton =
  "inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-full px-4 py-2.5 text-[14px] font-medium text-ink-secondary transition-colors hover:bg-raised/70 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-40";

export const toolbarButton =
  "inline-flex min-h-9 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-hairline/70 bg-card px-3 py-1.5 text-[12px] font-medium text-ink transition-colors hover:border-hairline hover:bg-raised/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-40";

const purposeDetails: Record<
  Purpose,
  {
    icon: typeof Code2;
    copy: string;
    iconBg: string;
    iconText: string;
  }
> = {
  Development: {
    icon: Code2,
    copy: "Build, debug, and ship software projects.",
    iconBg: "bg-sky-500/12 border-sky-500/25",
    iconText: "text-sky-500",
  },
  Design: {
    icon: LayoutTemplate,
    copy: "Craft interfaces, flows, and visual systems.",
    iconBg: "bg-violet-500/12 border-violet-500/25",
    iconText: "text-violet-500",
  },
  Research: {
    icon: Search,
    copy: "Investigate topics and compare primary evidence.",
    iconBg: "bg-teal-500/12 border-teal-500/25",
    iconText: "text-teal-500",
  },
  Finance: {
    icon: ChartNoAxesCombined,
    copy: "Model budgets, forecasts, and key trade-offs.",
    iconBg: "bg-amber-500/12 border-amber-500/25",
    iconText: "text-amber-500",
  },
  Custom: {
    icon: Settings2,
    copy: "Describe your own workflow or goal in your own words.",
    iconBg: "bg-raised/70 border-hairline/70",
    iconText: "text-ink",
  },
};

const buddyColors = ["purple", "blue", "green", "orange", "mint", "teal", "coral", "cyan"] as const;

export type Engine = OnboardingInstanceRow & {
  enabled?: boolean;
  canGenerateText?: boolean;
  models?: {
    default: string;
    options: Array<{
      id: string;
      label: string;
      efforts?: ThinkingLevel[];
      defaultEffort?: ThinkingLevel;
    }>;
  };
};

export function modelOptions(engines: Engine[] | null) {
  return (engines ?? []).flatMap((engine) => {
    if (engine.enabled === false || engine.snapshot.state !== "available" || engine.snapshot.authenticated === false) return [];
    const signedIn = engine.snapshot.authenticated === true;
    return (engine.models?.options ?? []).map((model) => ({
      value: JSON.stringify([engine.instanceId, model.id]),
      selection: {
        instanceId: engine.instanceId,
        model: model.id,
        ...(model.defaultEffort ? { effort: model.defaultEffort } : {}),
      },
      efforts: model.efforts ?? [],
      defaultEffort: model.defaultEffort,
      driverKind: engine.driverKind,
      shortLabel: `${engine.displayName} · ${model.label}`,
      label: `${engine.displayName} · ${model.label}${signedIn ? "" : " (sign-in unverified)"}`,
      recommended: signedIn && model.id === engine.models?.default,
      signedIn,
    }));
  });
}

export function Field({ label, optional, children }: { label: string; optional?: boolean; children: ReactNode }) {
  return (
    <label className="block space-y-2">
      <span className="flex items-center gap-1.5 text-[13px] font-medium text-ink/90">
        {label}
        {optional && <span className="font-normal text-ink-secondary/70">(optional)</span>}
      </span>
      {children}
    </label>
  );
}

export function TeamSuggestionProvider({ engines, value, onChange }: {
  engines: Engine[] | null;
  value: string;
  onChange: (instanceId: string) => void;
}) {
  const groupId = useId();
  const helperId = `${groupId}-help`;
  const ready = (engines ?? []).filter((engine) =>
    engine.canGenerateText && engine.enabled !== false &&
    engine.snapshot.state === "available" && engine.snapshot.authenticated === true,
  );
  const unavailable = engines !== null && Boolean(value) && !ready.some((engine) => engine.instanceId === value);
  const options = [
    { id: "", name: "Automatic", driverKind: null },
    ...ready.map((engine) => ({ id: engine.instanceId, name: engine.displayName, driverKind: engine.driverKind })),
  ];
  const help = engines === null
    ? "Checking signed-in providers…"
    : ready.length
      ? "Let Studio choose a provider or select one for this suggestion."
      : "Automatic uses a starter team until a supported provider is signed in.";

  return (
    <div className="rounded-2xl border border-hairline/65 bg-panel/80 p-3.5 sm:p-4">
      <fieldset className="min-w-0" aria-describedby={helperId}>
        <legend className="text-[13px] font-semibold text-ink">Team suggestion provider</legend>
        <p id={helperId} className="mt-1 text-[12px] leading-5 text-ink-secondary">{help}</p>
        {unavailable && (
          <p role="alert" className="mt-2.5 flex items-start gap-2 text-[12px] leading-5 text-warning">
            <AlertCircle size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
            Your previous provider is unavailable. Choose an option below.
          </p>
        )}
        <div className={cn("mt-3 grid gap-2", ready.length > 0 && "sm:grid-cols-2")}>
          {options.map((option) => {
            const selected = option.id === value;
            return (
              <label key={option.id} className={cn("block min-w-0 cursor-pointer", !option.id && ready.length > 1 && "sm:col-span-2")}>
                <input
                  type="radio"
                  name={groupId}
                  value={option.id}
                  checked={selected}
                  onChange={() => onChange(option.id)}
                  className="peer sr-only"
                />
                <span
                  data-selected={selected ? "true" : undefined}
                  className="gbs-provider-option flex min-h-12 items-center gap-2.5 rounded-xl border px-3 py-2 transition-colors peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent"
                >
                  <span className="grid size-7 shrink-0 place-items-center rounded-lg border border-hairline/65 bg-inset text-ink-secondary" aria-hidden="true">
                    {option.driverKind ? <ProviderMark driverKind={option.driverKind} size={15} /> : <Sparkles size={14} />}
                  </span>
                  <span className="min-w-0 flex-1 break-words text-[13px] font-medium text-ink">{option.name}</span>
                  <span
                    className={cn(
                      "grid size-4 shrink-0 place-items-center rounded-full border",
                      selected ? "border-accent bg-accent text-white" : "border-hairline bg-inset",
                    )}
                    aria-hidden="true"
                  >
                    {selected && <Check size={10} strokeWidth={3} />}
                  </span>
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>
    </div>
  );
}

export function TeamPurposePicker({ focus, custom, customOptional, onPurposeChange, onCustomChange }: {
  focus: Purpose[];
  custom: string;
  customOptional?: boolean;
  onPurposeChange: (purpose: Purpose) => void;
  onCustomChange: (custom: string) => void;
}) {
  return (
    <>
      <div className="grid gap-3.5 sm:grid-cols-2">
        {purposes.map((purpose) => {
          const selected = focus.includes(purpose);
          const isPrimary = focus[0] === purpose;
          const { icon: Icon, copy, iconBg, iconText } = purposeDetails[purpose];
          const isCustom = purpose === "Custom";

          return (
            <button
              type="button"
              key={purpose}
              aria-pressed={selected}
              aria-label={purpose}
              onClick={() => onPurposeChange(purpose)}
              className={cn(
                "gbs-purpose-card group flex min-w-0 cursor-pointer flex-col rounded-2xl border p-5 text-left transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-50",
                isCustom && "sm:col-span-2",
              )}
            >
              <div className="flex w-full items-start justify-between gap-3">
                <span
                  className={cn(
                    "flex size-10 items-center justify-center rounded-xl border transition-colors",
                    selected ? "border-accent/40 bg-accent/15 text-accent-border" : cn(iconBg, iconText),
                  )}
                  aria-hidden="true"
                >
                  <Icon size={19} />
                </span>

                <div className="flex items-center gap-2">
                  {isPrimary && (
                    <span className="rounded-full border border-accent/35 bg-accent/15 px-2 py-0.5 text-[10px] font-semibold tracking-wide text-accent-border">
                      Primary
                    </span>
                  )}
                  <span
                    className={cn(
                      "flex size-5 items-center justify-center rounded-full border transition-all",
                      selected
                        ? "border-accent bg-accent text-white"
                        : "border-hairline bg-inset group-hover:border-ink-secondary/50",
                    )}
                    aria-hidden="true"
                  >
                    {selected && <Check size={12} strokeWidth={3} />}
                  </span>
                </div>
              </div>

              <span className="mt-4 block text-[15px] font-semibold text-ink">{purpose}</span>
              <span className="mt-1 block text-[13px] leading-relaxed text-ink-secondary">{copy}</span>
            </button>
          );
        })}
      </div>

      {focus.includes("Custom") && (
        <div className="rounded-2xl border border-accent/25 bg-panel/90 p-4 sm:p-5">
          <Field label="What do you want to accomplish?" optional={customOptional}>
            <textarea
              name="customGoal"
              className={inputClass}
              placeholder="e.g. Plan a product launch, write technical specs, manage client deliverables…"
              maxLength={500}
              rows={3}
              value={custom}
              onChange={(event) => onCustomChange(event.target.value)}
            />
          </Field>
        </div>
      )}
    </>
  );
}

export function TeamRegenerateConfirmation({ onKeep, onReplace }: { onKeep: () => void; onReplace: () => void }) {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-warning/35 bg-warning/10 px-4 py-3 text-[13px] text-ink"
    >
      <span>Regenerating will replace your manual team edits.</span>
      <div className="flex items-center gap-2">
        <button
          type="button"
          className="cursor-pointer rounded-full border border-hairline/80 bg-panel px-3 py-1.5 text-xs font-medium text-ink hover:bg-raised"
          onClick={onKeep}
        >
          Keep edits
        </button>
        <button
          type="button"
          className="cursor-pointer rounded-full bg-warning px-3 py-1.5 text-xs font-semibold text-black hover:brightness-110"
          onClick={onReplace}
        >
          Replace proposal
        </button>
      </div>
    </div>
  );
}

function DuplicateNameBadge() {
  return (
    <span className="inline-flex rounded-full border border-warning/35 bg-warning/10 px-2.5 py-0.5 text-[11px] font-medium text-warning">
      Already exists in workspace
    </span>
  );
}

export function TeamBuddyGrid({
  team, options, activeBuddy, setActiveBuddy, isBuddyInvalid, duplicateNames, saving, reducedMotion, patchBuddy, onRemove,
}: {
  team: ProposedBuddy[];
  options: ReturnType<typeof modelOptions>;
  activeBuddy: string | null;
  setActiveBuddy: (id: string | null) => void;
  isBuddyInvalid: (buddy: ProposedBuddy) => boolean;
  duplicateNames?: ReadonlySet<string>;
  saving: boolean;
  reducedMotion: boolean;
  patchBuddy: (id: string, patch: Partial<ProposedBuddy>) => void;
  onRemove: (id: string) => void;
}) {
  const [thinkingToast, setThinkingToast] = useState<string | null>(null);
  const thinkingInstances = Array.from(
    options.reduce((map, item) => {
      const existing = map.get(item.selection.instanceId);
      const opt = {
        id: item.selection.model,
        label: item.shortLabel.split(" · ").slice(1).join(" · ") || item.selection.model,
        efforts: item.efforts,
        defaultEffort: item.defaultEffort,
      };
      if (existing) existing.models.options.push(opt);
      else map.set(item.selection.instanceId, { instanceId: item.selection.instanceId, models: { default: opt.id, options: [opt] } });
      return map;
    }, new Map<string, { instanceId: string; models: { default: string; options: Array<{ id: string; label: string; efforts?: ThinkingLevel[]; defaultEffort?: ThinkingLevel }> } }>()).values(),
  );

  return (
    <div className="grid gap-3.5 sm:grid-cols-2">
      {team.map((buddy, index) => {
        const value = buddy.modelSelection
          ? JSON.stringify([buddy.modelSelection.instanceId, buddy.modelSelection.model])
          : "";
        const model = options.find((item) => item.value === value);
        const expanded = activeBuddy === buddy.id;
        const invalid = isBuddyInvalid(buddy);
        const duplicate = duplicateNames?.has(buddy.name.trim().toLowerCase());
        const color = buddyColors[index % buddyColors.length];
        const avatarState = stateForBot({
          name: buddy.name,
          title: buddy.title,
          description: buddy.description,
        });

        if (expanded) {
          return (
            <article
              key={buddy.id}
              id={`team-buddy-${buddy.id}`}
              className={cn("gbs-team-card--expanded rounded-2xl border p-5 sm:col-span-2", duplicate && "border-warning/55")}
            >
              <div className="flex items-center justify-between gap-3 border-b border-hairline/60 pb-4">
                <div className="flex min-w-0 items-center gap-3.5">
                  <MausAvatar
                    size={46}
                    color={color}
                    state={avatarState}
                    animated={!reducedMotion}
                    trackPointer={!reducedMotion}
                  />
                  <div className="min-w-0">
                    <h3 className="truncate text-[15px] font-semibold text-ink">
                      {buddy.name || "New Buddy"}
                    </h3>
                    <p className="truncate text-[12px] text-accent-border">
                      {buddy.title || "Define role and responsibilities"}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  aria-label="Close editor"
                  onClick={() => setActiveBuddy(null)}
                  className="inline-flex size-8 cursor-pointer items-center justify-center rounded-full text-ink-secondary transition-colors hover:bg-raised/80 hover:text-ink focus-visible:outline-2 focus-visible:outline-accent"
                >
                  <X size={16} aria-hidden="true" />
                </button>
              </div>

              <div className="mt-4 space-y-4">
              {duplicate && <DuplicateNameBadge />}
                <div className="grid gap-3.5 sm:grid-cols-2">
                  <Field label="Name">
                    <input
                      name={`buddy-name-${buddy.id}`}
                      className={inputClass}
                      disabled={saving}
                      maxLength={48}
                      placeholder="e.g. Kit"
                      value={buddy.name}
                      onChange={(event) => patchBuddy(buddy.id, { name: event.target.value })}
                    />
                  </Field>
                  <Field label="Role">
                    <input
                      name={`buddy-role-${buddy.id}`}
                      className={inputClass}
                      disabled={saving}
                      maxLength={80}
                      placeholder="e.g. Developer"
                      value={buddy.title}
                      onChange={(event) => patchBuddy(buddy.id, { title: event.target.value })}
                    />
                  </Field>
                </div>

                <Field label="Responsibilities">
                  <textarea
                    name={`buddy-desc-${buddy.id}`}
                    className={inputClass}
                    disabled={saving}
                    maxLength={2400}
                    rows={10}
                    placeholder="Describe what this Buddy owns and how it should help."
                    value={buddy.description}
                    onChange={(event) => patchBuddy(buddy.id, { description: event.target.value })}
                  />
                </Field>

                <Field label="AI engine and model">
                  <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
                    <select
                      name={`buddy-model-${buddy.id}`}
                      className={cn(inputClass, "gbs-select h-[34px] flex-1 cursor-pointer py-1 text-[13px]")}
                      disabled={saving}
                      value={value}
                      onChange={(event) => {
                        const next = options.find((item) => item.value === event.target.value);
                        if (!next) {
                          patchBuddy(buddy.id, { modelSelection: null });
                          return;
                        }
                        const { nextEffort, toast } = resolveEffortOnModelSwitch(
                          buddy.modelSelection?.effort,
                          next.efforts,
                          next.defaultEffort,
                        );
                        if (toast) setThinkingToast(toast);
                        patchBuddy(buddy.id, {
                          modelSelection: {
                            instanceId: next.selection.instanceId,
                            model: next.selection.model,
                            ...(nextEffort ? { effort: nextEffort } : {}),
                          },
                        });
                      }}
                    >
                      <option value="">Unassigned (set later)</option>
                      {value && !model && (
                        <option value={value}>Previously selected model (unavailable)</option>
                      )}
                      {options.map((item) => (
                        <option key={item.value} value={item.value}>
                          {item.label}
                        </option>
                      ))}
                    </select>
                    <ThinkingChip
                      instances={thinkingInstances}
                      selection={buddy.modelSelection}
                      disabled={saving || !buddy.modelSelection}
                      variant="field"
                      onChange={(effort) => {
                        if (!buddy.modelSelection) return;
                        patchBuddy(buddy.id, {
                          modelSelection: { ...buddy.modelSelection, effort },
                        });
                      }}
                    />
                  </div>
                  {buddy.modelSelection && (
                    <p className="mt-1.5 text-[11.5px] text-ink-secondary">
                      {modelThinkingInfo(thinkingInstances, buddy.modelSelection).hint}
                    </p>
                  )}
                </Field>
                <ThinkingSnapToast message={thinkingToast} onDismiss={() => setThinkingToast(null)} />

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-hairline/55 pt-3.5">
                  <button
                    type="button"
                    className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] font-medium text-danger transition-colors hover:bg-danger/10 focus-visible:outline-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-40"
                    disabled={team.length < 2 || saving}
                    onClick={() => {
                      onRemove(buddy.id);
                      setActiveBuddy(null);
                    }}
                  >
                    <Trash2 size={14} aria-hidden="true" />
                    Remove Buddy
                  </button>
                  <button
                    type="button"
                    className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-full bg-raised px-4 py-1.5 text-[12.5px] font-semibold text-ink transition-colors hover:bg-raised-hover focus-visible:outline-2 focus-visible:outline-accent"
                    onClick={() => setActiveBuddy(null)}
                  >
                    <Check size={14} aria-hidden="true" />
                    Done
                  </button>
                </div>
              </div>
            </article>
          );
        }

        return (
          <article
            key={buddy.id}
            className={cn(
              "gbs-team-card group rounded-2xl border transition-all duration-150",
              invalid && "border-warning/55",
            )}
          >
            <button
              type="button"
              aria-expanded={false}
              aria-label={`Edit ${buddy.name || "new Buddy"}`}
              onClick={() => setActiveBuddy(buddy.id)}
              className="flex h-full w-full cursor-pointer items-start gap-3.5 rounded-2xl p-4 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              <div className="relative mt-0.5 shrink-0">
                <MausAvatar
                  size={50}
                  color={color}
                  state={avatarState}
                  animated={!reducedMotion}
                  trackPointer={!reducedMotion}
                />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="truncate text-[15px] font-semibold text-ink">
                      {buddy.name || "New Buddy"}
                    </div>
                    <div className="truncate text-[12px] font-medium text-accent-border">
                      {buddy.title || "Needs a role"}
                    </div>
                  </div>
                  <span
                    className="inline-flex size-7 shrink-0 items-center justify-center rounded-full text-ink-secondary/65 transition-colors group-hover:bg-raised/80 group-hover:text-ink"
                    aria-hidden="true"
                  >
                    <Pencil size={13} />
                  </span>
                </div>
                <p className="mt-1.5 line-clamp-2 text-[12.5px] leading-snug text-ink-secondary">
                  {buddy.reason || buddy.description || "Add responsibilities for this Buddy."}
                </p>
                <div className="mt-3 flex flex-wrap items-center gap-1.5">
                  <span
                    className={cn(
                      "inline-flex max-w-full items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium",
                      model
                        ? "border-hairline/65 bg-inset text-ink-secondary"
                        : value
                          ? "border-warning/35 bg-warning/10 text-warning"
                          : "border-hairline/60 bg-inset/70 text-ink-secondary/75",
                    )}
                  >
                    {model && <ProviderMark driverKind={model.driverKind} size={11} />}
                    <span className="truncate">
                      {model?.shortLabel ?? (value ? "Unavailable model" : "Unassigned")}
                    </span>
                  </span>
                  {duplicate && <DuplicateNameBadge />}
                </div>
              </div>
            </button>
          </article>
        );
      })}
    </div>
  );
}

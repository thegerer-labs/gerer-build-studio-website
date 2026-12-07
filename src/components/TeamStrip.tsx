/**
 * Team strip (one-to-one-parity-spec.md §4.2): onboarding step 4 "Review
 * your team" — the app's TeamBuddyGrid and toolbar. Regenerate swaps to the
 * app's own proposeTeam() output for the next purpose, after the same
 * "Suggesting your team…" status the app shows while it waits.
 */
import { useEffect, useRef, useState } from "react";
import { Loader2, Plus, RefreshCw } from "lucide-react";
import { AppFrame } from "../app-ui/AppFrame";
import { INERT } from "../app-ui/shells/inert";
import { useMediaQuery } from "../app-ui/hooks";
import { DEVELOPMENT_TEAM } from "../app-ui/data/northstar";
import { TeamBuddyGrid, modelOptions, toolbarButton } from "@/components/TeamBuilderParts";
import { proposeTeam, type ProposedBuddy, type Purpose } from "@/lib/workspaceOnboarding";
import { useSiteMotion } from "../lib/useSiteMotion";

const OPTIONS = modelOptions(null);
const TEAMS: Array<{ focus: Purpose; team: ProposedBuddy[] }> = [
  DEVELOPMENT_TEAM,
  { focus: "Design", team: proposeTeam(["Design"], "") },
  { focus: "Research", team: proposeTeam(["Research"], "") },
];
const SUGGEST_MS = 700;

export function TeamStrip() {
  const narrow = useMediaQuery("(max-width: 900px)");
  const motion = useSiteMotion();
  const [index, setIndex] = useState(0);
  const [team, setTeam] = useState<ProposedBuddy[]>(TEAMS[0].team);
  const [generating, setGenerating] = useState(false);
  const [activeBuddy, setActiveBuddy] = useState<string | null>(null);
  const timer = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const focus = TEAMS[index].focus;
  const focusLabel = new Intl.ListFormat("en", { type: "conjunction" }).format([focus.toLowerCase()]);
  const unassignedCount = team.filter((buddy) => !buddy.modelSelection).length;

  const regenerate = () => {
    setGenerating(true);
    setActiveBuddy(null);
    timer.current = window.setTimeout(() => {
      const next = (index + 1) % TEAMS.length;
      setIndex(next);
      setTeam(TEAMS[next].team);
      setGenerating(false);
    }, SUGGEST_MS);
  };

  return (
    <section id="buddies" className="section section--hairline">
      <div className="container">
        <div className="section-head">
          <h2 className="section-title">A team for every job.</h2>
        </div>

        <AppFrame
          width={narrow ? 390 : 780}
          label="Review your team — Gérer Build Studio onboarding demo"
          summary={`Onboarding step: review your team. ${team.length} suggested Buddies: ${team
            .map((b) => `${b.name}, ${b.title}`)
            .join("; ")}. Regenerate suggests a team for another purpose.`}
          className="app-frame--team"
        >
          <div className="gbs-onboard-stage w-full px-5 pt-8 pb-10 sm:px-9 md:px-12">
            <h3 className="text-[clamp(1.6rem,2.7vw,2.15rem)] font-semibold leading-[1.15] tracking-[-0.03em] text-ink">
              Review your team
            </h3>
            <p className="mt-2.5 max-w-[56ch] text-[14px] leading-relaxed text-ink-secondary">
              Tailored for {focusLabel}. Click any Buddy to customize their role, responsibilities, or AI model.
            </p>

            {generating ? (
              <p role="status" className="mt-7 flex items-center gap-2 text-[14px] text-ink-secondary">
                <Loader2 size={17} className="animate-spin motion-reduce:animate-none" aria-hidden="true" />
                Suggesting your team…
              </p>
            ) : (
              <div className="mt-7 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2 text-[12.5px] text-ink-secondary">
                    <span className="font-medium text-ink">
                      {team.length} {team.length === 1 ? "Buddy" : "Buddies"}
                    </span>
                    {unassignedCount > 0 && (
                      <>
                        <span aria-hidden="true" className="text-ink-secondary/40">·</span>
                        <span>{unassignedCount} unassigned — you can pick models anytime</span>
                      </>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button type="button" className={toolbarButton} {...INERT}>
                      <Plus size={14} aria-hidden="true" />
                      Add Buddy
                    </button>
                    <button type="button" className={toolbarButton} onClick={regenerate}>
                      <RefreshCw size={13} aria-hidden="true" />
                      Regenerate
                    </button>
                  </div>
                </div>

                <TeamBuddyGrid
                  team={team}
                  options={OPTIONS}
                  activeBuddy={activeBuddy}
                  setActiveBuddy={setActiveBuddy}
                  isBuddyInvalid={(buddy) => !buddy.name.trim() || !buddy.title.trim()}
                  saving={false}
                  reducedMotion={!motion}
                  patchBuddy={(id, patch) => setTeam((t) => t.map((b) => (b.id === id ? { ...b, ...patch } : b)))}
                  onRemove={(id) => setTeam((t) => t.filter((b) => b.id !== id))}
                />
              </div>
            )}
          </div>
        </AppFrame>
      </div>
    </section>
  );
}

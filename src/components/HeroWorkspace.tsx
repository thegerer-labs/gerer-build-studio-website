/**
 * Hero — the workspace (one-to-one-parity-spec.md §4.1).
 * The app's sidebar, room column and docked quick preview at natural size
 * (1440×900), scaled as a whole. Transcript chrome, avatars, activity pills,
 * annotations and the comments drawer are the app's own components.
 */
import { useEffect, useMemo, useState } from "react";
import { AppFrame } from "../app-ui/AppFrame";
import { Sidebar } from "../app-ui/shells/Sidebar";
import { RoomColumn } from "../app-ui/shells/RoomColumn";
import { QuickPreview } from "../app-ui/shells/QuickPreview";
import { useInView, useShowcaseTimeline } from "../app-ui/useShowcaseTimeline";
import { useMediaQuery, useTypewriter } from "../app-ui/hooks";
import { BOTS, COMMENTS, GOALS, MSG, ROOM, activity, at, botById } from "../app-ui/data/northstar";
import { summarizeGoals } from "@/lib/goals";
import { formatTime, type Message } from "@/state/store";
import type { MausState } from "@/lib/mascot";
import type { PreviewComment } from "@/lib/previewCommentsStore";
import { BuddyAvatar } from "./BuddyAvatar";

interface HeroWorkspaceProps {
  isPlaying: boolean;
  onToggleMotion: () => void;
}

/** Step start times (ms), spec §4.1 timeline. */
const STEPS = [0, 1500, 3000, 5500, 7000, 9000, 10500, 12000];
const HOLD_MS = 6000;

const SOSO_WORK = [activity("a-s1", "soso", "Write", at(10, 9)), activity("a-s2", "soso", "Edit", at(10, 10))];
const DELL_CHECK = [activity("a-d1", "dell", "preview_open", at(10, 13)), activity("a-d2", "dell", "preview_screenshot", at(10, 14))];
const done = (rows: Message[]) => rows.map((m) => ({ ...m, tool: m.tool ? { ...m.tool, ok: true } : m.tool }));

const GOAL_SUMMARY = summarizeGoals(GOALS);
const SIDEBAR_BEFORE = "SoSo: Built index.html and styles.css with responsive…";
const SIDEBAR_AFTER = "Dell: Reviewed index.html at 1440px and 390px in Studio…";

function useHeroScript(step: number) {
  const streaming = useTypewriter(MSG.tokens.text ?? "", step === 2, 2200);
  return useMemo(() => {
    const messages: Message[] = [MSG.brief, MSG.plan];
    if (step >= 3) messages.push(MSG.tokens);
    if (step >= 3) messages.push(...(step >= 4 ? done(SOSO_WORK) : SOSO_WORK));
    if (step >= 4) messages.push(MSG.built);
    if (step >= 5) messages.push(...(step >= 6 ? done(DELL_CHECK) : DELL_CHECK));
    if (step >= 7) messages.push(MSG.review);
    const speaker =
      step === 1 ? { bot: botById("z") } : step === 2 ? { bot: botById("z"), streaming } : null;
    const memberStates: Record<string, MausState> = {
      yv: "idle",
      z: step === 1 ? "thinking" : step === 2 ? "writing" : "idle",
    };
    const busy = step === 1 || step === 2 ? "z" : step === 3 ? "soso" : step === 5 || step === 6 ? "dell" : null;
    return { messages, speaker, memberStates, busy };
  }, [step, streaming]);
}

export function HeroWorkspace({ isPlaying, onToggleMotion }: HeroWorkspaceProps) {
  const [ref, inView] = useInView<HTMLDivElement>();
  const [interacted, setInteracted] = useState(false);
  const { step } = useShowcaseTimeline({ steps: STEPS, loopHoldMs: HOLD_MS, inView, interacted });
  const narrow = useMediaQuery("(max-width: 900px)");
  const [mobilePane, setMobilePane] = useState<"room" | "preview">("preview");

  const script = useHeroScript(step);

  // Preview: reloads when SoSo's message lands (step 4), pins drop at step 6.
  const [frameStatus, setFrameStatus] = useState<"loading" | "loaded">("loaded");
  const [reloadKey, setReloadKey] = useState(0);
  useEffect(() => {
    // Leaving step 4 early (pause, reduced motion, visitor takeover) must not
    // strand the footer on "Loading preview…": every other step shows a loaded page.
    if (step !== 4) {
      setFrameStatus("loaded");
      return;
    }
    setFrameStatus("loading");
    setReloadKey((k) => k + 1);
    const t = window.setTimeout(() => setFrameStatus("loaded"), 900);
    return () => window.clearTimeout(t);
  }, [step]);

  const [comments, setComments] = useState<PreviewComment[]>(COMMENTS);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [activeId, setActiveId] = useState<string | null>(null);
  const shownComments = step >= 6 ? comments : [];

  const take = () => setInteracted(true);
  const group = { ...ROOM, busyBotId: script.busy };
  const roomPreview = step >= 7 ? SIDEBAR_AFTER : SIDEBAR_BEFORE;
  const roomTime = formatTime(step >= 7 ? MSG.review.at : MSG.built.at);
  const botStates: Record<string, MausState> = { [script.busy ?? ""]: "working" };

  const room = (
    <RoomColumn
      group={group}
      members={BOTS}
      messages={script.messages}
      speaker={script.speaker}
      memberStates={script.memberStates}
      layout={narrow ? "tight" : "standard"}
      collapsedHeader
      goalSummary={GOAL_SUMMARY}
      previewOpen
      showHeader={!narrow}
      headerInert
    />
  );
  const preview = (
    <QuickPreview
      width={narrow ? 390 : 420}
      comments={shownComments}
      onCommentsChange={(next) => {
        take();
        setComments(next);
      }}
      drawerOpen={drawerOpen}
      onDrawerOpenChange={(open) => {
        take();
        setDrawerOpen(open);
      }}
      frameStatus={frameStatus}
      reloadKey={reloadKey}
      activeId={activeId}
      onActiveIdChange={(id) => {
        take();
        setActiveId(id);
        if (id) setDrawerOpen(true);
      }}
      pulseId={step === 6 && !interacted ? COMMENTS[0].id : null}
    />
  );

  return (
    <div className="hero-stage" ref={ref}>
      <div className="hero-frame-bar">
        {narrow && (
          <div className="segmented" role="tablist" aria-label="Workspace panes">
            {(["room", "preview"] as const).map((pane) => (
              <button
                key={pane}
                type="button"
                role="tab"
                aria-selected={mobilePane === pane}
                className={`segmented__item ${mobilePane === pane ? "is-active" : ""}`}
                onClick={() => setMobilePane(pane)}
              >
                {pane === "room" ? "Room chat" : "Preview"}
              </button>
            ))}
          </div>
        )}
        <button
          type="button"
          id="motion-toggle"
          className="motion-toggle-btn"
          aria-pressed={!isPlaying}
          aria-label={isPlaying ? "Pause animations" : "Play animations"}
          onClick={onToggleMotion}
        >
          <span className="motion-toggle-btn__dot" aria-hidden="true" />
          <span>{isPlaying ? "Pause" : "Play"}</span>
        </button>
      </div>

      <div className="hero-peekers" aria-hidden="true">
        <div className="hero-peeker hero-peeker--left">
          <BuddyAvatar color="purple" mood={step >= 7 ? "happy" : "idle"} size={52} />
        </div>
        <div className="hero-peeker hero-peeker--mid">
          <BuddyAvatar color="blue" mood={step === 1 || step === 2 ? "working" : "curious"} size={46} />
        </div>
        <div className="hero-peeker hero-peeker--right">
          <BuddyAvatar color="orange" mood={step === 3 ? "working" : "idle"} size={50} />
        </div>
      </div>

      {narrow ? (
        <AppFrame
          width={390}
          height={700}
          label="Gérer Build Studio workspace demo"
          summary="A Gérer Build Studio room: you brief Yv, Z sets the design tokens, SoSo builds the page and Dell pins two review comments in Studio Preview."
          className="app-frame--hero"
        >
          <div className="flex h-full w-full overflow-hidden bg-app">{mobilePane === "room" ? room : preview}</div>
        </AppFrame>
      ) : (
        <AppFrame
          width={1440}
          height={900}
          label="Gérer Build Studio workspace demo"
          summary="A Gérer Build Studio room: you brief Yv, Z sets the design tokens, SoSo builds the page and Dell pins two review comments in Studio Preview."
          className="app-frame--hero"
        >
          <div className="flex h-full w-full overflow-hidden bg-app">
            <Sidebar
              bots={BOTS}
              room={group}
              roomPreview={roomPreview}
              roomTime={roomTime}
              proposedCount={GOAL_SUMMARY.proposed}
              botStates={botStates}
            />
            {room}
            {preview}
          </div>
        </AppFrame>
      )}
    </div>
  );
}

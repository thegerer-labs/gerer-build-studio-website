/**
 * How it works — five steps (one-to-one-parity-spec.md §4.3). Each frame is a
 * crop of the same workspace at natural size: the room column, the app's own
 * GoalsPanel against the in-memory goals backend, and the quick preview with
 * the app's source view and comments drawer.
 */
import { useEffect, useLayoutEffect, useMemo, useState, type ReactNode } from "react";
import { AppFrame } from "../app-ui/AppFrame";
import { RoomColumn } from "../app-ui/shells/RoomColumn";
import { QuickPreview, type PreviewTab } from "../app-ui/shells/QuickPreview";
import { useInView, useShowcaseTimeline } from "../app-ui/useShowcaseTimeline";
import { useMediaQuery, useTypewriter } from "../app-ui/hooks";
import { createDemoGoals, type DemoGoalsBackend } from "../app-ui/data/demoGoalsApi";
import { BOTS, COMMENTS, GOALS, MSG, PROJECT, PROPOSED_GOAL_ID, ROOM, activity, at, botById } from "../app-ui/data/northstar";
import { formatCommentsHandoff } from "../app-ui/vendor/server/preview-comments-model";
import { GoalsPanel } from "@/components/GoalsPanel";
import { summarizeGoals, type GoalRecord } from "@/lib/goals";
import { DemoStoreProvider, EMPTY_DEMO_STATE, useDemoStore, type Group, type Message } from "@/state/store";
import type { PreviewComment } from "@/lib/previewCommentsStore";

const GOAL_SUMMARY = summarizeGoals(GOALS);
const SOSO_WORK = [activity("w-s1", "soso", "Write", at(10, 9)), activity("w-s2", "soso", "Edit", at(10, 10))];

function Step({
  num,
  title,
  desc,
  caption,
  alt,
  children,
  reset,
}: {
  num: string;
  title: string;
  desc: string;
  caption: string;
  alt?: boolean;
  children: ReactNode;
  reset?: { onReset: () => void; disabled: boolean };
}) {
  return (
    <li className={`workflow-step ${alt ? "workflow-step--alt" : ""}`}>
      <figure className="workflow-figure">
        <div className="workflow-showcase">
          {children}
          {reset && (
            <button type="button" className="showcase-reset" onClick={reset.onReset} disabled={reset.disabled}>
              Reset
            </button>
          )}
        </div>
        <figcaption className="workflow-copy">
          <span className="workflow-num" aria-hidden="true">
            {num}
          </span>
          <h3 className="workflow-title">{title}</h3>
          <p className="workflow-desc">{desc}</p>
          <p className="workflow-caption">{caption}</p>
        </figcaption>
      </figure>
    </li>
  );
}

// ── 01 Ask ──────────────────────────────────────────────────────────────────

const ASK_STEPS = [0, 2600, 3200, 4600, 7600];

function AskFrame({ narrow }: { narrow: boolean }) {
  const [ref, inView] = useInView<HTMLDivElement>();
  const { step } = useShowcaseTimeline({ steps: ASK_STEPS, loopHoldMs: 5000, inView, interacted: false });
  const typed = useTypewriter(MSG.brief.text ?? "", step === 0, 2200);
  const streamed = useTypewriter(MSG.plan.text ?? "", step === 3, 2800);
  const yv = botById("yv");
  const messages: Message[] = step >= 1 ? (step >= 4 ? [MSG.brief, MSG.plan] : [MSG.brief]) : [];
  const speaker = step === 2 ? { bot: yv } : step === 3 ? { bot: yv, streaming: streamed } : null;
  return (
    <div ref={ref}>
      <AppFrame
        width={narrow ? 390 : 720}
        height={narrow ? 560 : 520}
        label="Ask step demo"
        summary="You type a brief to Yv in the Northstar Website room and send it; Yv thinks, then replies with the plan and hands off to Z."
      >
        <RoomColumn
          group={{ ...ROOM, busyBotId: step === 2 || step === 3 ? "yv" : null }}
          members={BOTS}
          messages={messages}
          speaker={speaker}
          memberStates={{ yv: step === 2 ? "thinking" : step === 3 ? "writing" : "idle" }}
          layout={narrow ? "tight" : "standard"}
          goalSummary={GOAL_SUMMARY}
          composerText={step === 0 ? typed : ""}
          headerInert
        />
      </AppFrame>
    </div>
  );
}

// ── 02 Plan / 05 Done: the app's GoalsPanel on the in-memory goals backend ──

function useGoalsDemo(room: Group, seed: GoalRecord[]) {
  const backend = useMemo<DemoGoalsBackend>(() => createDemoGoals(room.id, seed), [room.id, seed]);
  // Layout effect: runs before GoalsPanel's own fetch effect, so its first load is answered.
  useLayoutEffect(() => backend.register(), [backend]);
  const store = useDemoStore(() => ({ ...EMPTY_DEMO_STATE, bots: BOTS, groups: [room] }));
  const scopeKey = `room:${room.id}`;
  const reset = () => {
    backend.reset();
    store.dispatch({ type: "goalsSet", scopeKey, goals: backend.list() });
  };
  const goals = store.state.goalsByScope[scopeKey];
  return { backend, store, reset, goals, scopeKey };
}

function GoalsFrame({ room, store, narrow, label, summary }: {
  room: Group;
  store: ReturnType<typeof useDemoStore>;
  narrow: boolean;
  label: string;
  summary: string;
}) {
  return (
    <DemoStoreProvider value={store}>
      <AppFrame fluid width={narrow ? 390 : 400} height={narrow ? 560 : 600} label={label} summary={summary}>
        <GoalsPanel
          scope={{ kind: "room", group: room, members: BOTS }}
          docked={false}
          touchesRightEdge={false}
          className="w-full max-w-none border-l-0 shadow-none"
        />
      </AppFrame>
    </DemoStoreProvider>
  );
}

const PLAN_ROOM: Group = { ...ROOM, messages: [MSG.brief, MSG.plan] };

function PlanStep({ narrow }: { narrow: boolean }) {
  const { store, reset, goals } = useGoalsDemo(PLAN_ROOM, GOALS);
  const pristine = goals?.find((g) => g.id === PROPOSED_GOAL_ID)?.status === "proposed";
  return (
    <Step
      num="02"
      title="Plan"
      desc="Yv proposes goals. You approve before work starts."
      caption="Proposed goal — Approve or Reject with note"
      alt
      reset={{ onReset: reset, disabled: goals === undefined || pristine }}
    >
      <GoalsFrame
        room={PLAN_ROOM}
        store={store}
        narrow={narrow}
        label="Goals panel demo"
        summary="The room's Goals panel: the landing page goal with three sub-goals, and a new goal Yv proposed. Approve adds it to the plan; Reject with note drops it."
      />
    </Step>
  );
}

const DONE_ROOM: Group = { ...ROOM, id: "room-northstar-done", threadId: "t-room-northstar-done", messages: [MSG.review] };
const DONE_SEED: GoalRecord[] = GOALS.filter((g) => g.id !== PROPOSED_GOAL_ID).map((g) => ({
  ...g,
  scope: { kind: "room", id: DONE_ROOM.id },
}));
const DONE_STEPS = [0, 1600, 2600];

function DoneStep({ narrow }: { narrow: boolean }) {
  const [ref, inView] = useInView<HTMLDivElement>();
  const { backend, store, scopeKey } = useGoalsDemo(DONE_ROOM, DONE_SEED);
  const { step } = useShowcaseTimeline({ steps: DONE_STEPS, loopHoldMs: 6000, inView, interacted: false });
  const { dispatch } = store;

  // QA passes, then the main goal completes — through the app's own GoalStore rules.
  useEffect(() => {
    if (step === 0) backend.reset();
    const finish = (id: string) => {
      const goal = backend.store.get(id);
      if (goal && goal.status !== "done") backend.store.update(id, { revision: goal.revision, status: "done" }, { actor: { kind: "user" } });
    };
    if (step >= 1) finish("g-qa");
    if (step >= 2) finish("g-main");
    dispatch({ type: "goalsSet", scopeKey, goals: backend.list() });
  }, [step, backend, dispatch, scopeKey]);

  return (
    <Step
      num="05"
      title="Done"
      desc="Every goal is checked off. You get the last look."
      caption="Progress at 100% — Dell's sign-off on index.html"
    >
      <div ref={ref} className="workflow-split">
        {!narrow && (
          <AppFrame width={520} height={600} label="Final QA message demo" summary="Dell reports the responsive and contrast review of index.html and hands it to you for a final look.">
            <RoomColumn group={DONE_ROOM} members={BOTS} messages={[MSG.review]} goalSummary={GOAL_SUMMARY} showHeader={false} showComposer={false} />
          </AppFrame>
        )}
        <GoalsFrame
          room={DONE_ROOM}
          store={store}
          narrow={narrow}
          label="Completed goals demo"
          summary="The Goals panel at completion: every sub-goal checked and the progress bar full."
        />
      </div>
    </Step>
  );
}

// ── 03 Build ────────────────────────────────────────────────────────────────

const BUILD_TABS: PreviewTab[] = [
  { id: "tab-index", title: "index.html", file: "index.html" },
  { id: "tab-styles", title: "styles.css", file: "styles.css" },
];

function BuildStep({ narrow }: { narrow: boolean }) {
  const [tab, setTab] = useState(BUILD_TABS[0].id);
  const [sourceMode, setSourceMode] = useState(true);
  const preview = (
    <QuickPreview
      width={narrow ? 390 : 560}
      tabs={BUILD_TABS}
      activeTabId={tab}
      onSelectTab={setTab}
      comments={[]}
      onCommentsChange={() => {}}
      drawerOpen={false}
      onDrawerOpenChange={() => {}}
      sourceMode={sourceMode}
      onSourceModeChange={setSourceMode}
    />
  );
  return (
    <Step
      num="03"
      title="Build"
      desc="Each Buddy works in their role on your project."
      caption="SoSo's index.html in the Studio Preview source view"
    >
      <AppFrame
        width={narrow ? 390 : 980}
        height={narrow ? 600 : 560}
        label="Build step demo"
        summary="SoSo works on the project while Studio Preview shows index.html in its source view; the tabs switch between index.html and styles.css, and Back to live preview shows the page."
      >
        <div className="flex h-full w-full overflow-hidden bg-app">
          {!narrow && (
            <RoomColumn group={{ ...ROOM, busyBotId: "soso" }} members={BOTS} messages={[MSG.tokens, ...SOSO_WORK]} goalSummary={GOAL_SUMMARY} showHeader={false} showComposer={false} />
          )}
          {preview}
        </div>
      </AppFrame>
    </Step>
  );
}

// ── 04 Review ───────────────────────────────────────────────────────────────

function ReviewStep({ narrow }: { narrow: boolean }) {
  const [comments, setComments] = useState<PreviewComment[]>(COMMENTS);
  const [drawerOpen, setDrawerOpen] = useState(true);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [composer, setComposer] = useState("");
  const [toast, setToast] = useState<string | null>(null);
  // ≤900px shows one pane at a time, as the app does on a phone: the handoff
  // switches to the room so the visitor sees the draft in the message box.
  const [mobilePane, setMobilePane] = useState<"room" | "preview">("preview");
  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 2800);
    return () => window.clearTimeout(t);
  }, [toast]);

  const pristine = comments === COMMENTS && drawerOpen && !composer && !activeId && mobilePane === "preview";
  const reset = () => {
    setMobilePane("preview");
    setComments(COMMENTS);
    setDrawerOpen(true);
    setActiveId(null);
    setComposer("");
    setToast(null);
  };

  // "Send to Buddy" puts a comments handoff in the room's message box (MobilePreviewPanel.tsx:209).
  const send = (ids?: string[]) => {
    const chosen = ids ?? comments.filter((c) => c.status === "open").map((c) => c.id);
    if (!chosen.length) return;
    const subset = ids && ids.length !== comments.filter((c) => c.status === "open").length;
    const text = formatCommentsHandoff(
      { projectId: PROJECT.id, path: "index.html", comments },
      { ...(subset ? { ids: chosen } : {}), projectMention: PROJECT.mention },
    );
    if (!text) return;
    setComposer(text);
    setToast(`Added ${chosen.length} comment${chosen.length === 1 ? "" : "s"} to your message to ${ROOM.name}`);
    setDrawerOpen(false);
    setMobilePane("room");
  };

  const preview = (
    <QuickPreview
      width={narrow ? 390 : 520}
      comments={comments}
      onCommentsChange={setComments}
      drawerOpen={drawerOpen}
      onDrawerOpenChange={setDrawerOpen}
      activeId={activeId}
      onActiveIdChange={(id) => {
        setActiveId(id);
        if (id) setDrawerOpen(true);
      }}
      onSend={send}
      toast={toast}
    />
  );

  return (
    <Step
      num="04"
      title="Review"
      desc="Work returns for your comments in Preview."
      caption="Pin 1 and Area 2 on the live index.html in Studio Preview"
      alt
      reset={{ onReset: reset, disabled: pristine }}
    >
      {narrow && (
        <div className="hero-frame-bar">
          <div className="segmented" role="tablist" aria-label="Review demo panes">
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
        </div>
      )}
      <AppFrame
        width={narrow ? 390 : 940}
        height={narrow ? 640 : 600}
        label="Review step demo"
        summary="Studio Preview with Dell's two comments: a pin on the call-to-action and an area on the headline. Resolve moves a comment to Resolved; Send all open adds them to your message to the room."
      >
        <div className="flex h-full w-full overflow-hidden bg-app">
          {(!narrow || mobilePane === "room") && (
            <RoomColumn
              group={ROOM}
              members={BOTS}
              messages={[MSG.built]}
              goalSummary={GOAL_SUMMARY}
              layout={narrow ? "tight" : "standard"}
              showHeader={false}
              composerText={composer}
            />
          )}
          {(!narrow || mobilePane === "preview") && preview}
        </div>
      </AppFrame>
    </Step>
  );
}

export function WorkflowShowcases() {
  const narrow = useMediaQuery("(max-width: 900px)");
  return (
    <section id="how-it-works" className="section section--hairline">
      <div className="container">
        <div className="section-head">
          <h2 className="section-title">Say what you want. Watch it get built.</h2>
        </div>

        <ol className="workflow-list">
          <Step num="01" title="Ask" desc="Describe what you want in plain words." caption="Northstar Website room brief in chat">
            <AskFrame narrow={narrow} />
          </Step>
          <PlanStep narrow={narrow} />
          <BuildStep narrow={narrow} />
          <ReviewStep narrow={narrow} />
          <DoneStep narrow={narrow} />
        </ol>
      </div>
    </section>
  );
}

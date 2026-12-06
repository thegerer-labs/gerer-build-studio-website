import { useRef, useState, type KeyboardEvent } from "react";
import { BuddyAvatar, MAUS_COLORS } from "./BuddyAvatar";

export function WorkflowShowcases() {
  // Step 2 (Plan) interactive approval gate
  const [planState, setPlanState] = useState<"proposed" | "approved" | "rejected">("proposed");
  const [rejectNote, setRejectNote] = useState("");

  // Step 3 (Build) interactive file tabs
  const [codeTab, setCodeTab] = useState<"html" | "css">("html");
  const htmlTabRef = useRef<HTMLButtonElement>(null);
  const cssTabRef = useRef<HTMLButtonElement>(null);

  const selectCodeTab = (next: "html" | "css") => {
    setCodeTab(next);
    if (next === "html") {
      htmlTabRef.current?.focus();
    } else {
      cssTabRef.current?.focus();
    }
  };

  const handleCodeTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
      event.preventDefault();
      selectCodeTab(codeTab === "html" ? "css" : "html");
    } else if (event.key === "Home") {
      event.preventDefault();
      selectCodeTab("html");
    } else if (event.key === "End") {
      event.preventDefault();
      selectCodeTab("css");
    }
  };

  // Step 4 (Review) interactive comment pins + resolve toggle
  const [activePin, setActivePin] = useState<"pin1" | "area2">("pin1");
  const [resolvedPins, setResolvedPins] = useState<{ pin1: boolean; area2: boolean }>({
    pin1: false,
    area2: false,
  });

  // Step 5 (Done) interactive local file tree
  const [selectedFile, setSelectedFile] = useState<string>("index.html");

  const FILES = [
    { name: "index.html", meta: "4.2 KB · Approved", note: "Semantic landmarks, accessible modals, clean copy." },
    { name: "styles.css", meta: "9.8 KB · Approved", note: "Obsidian tokens, 3:1+ field borders, 44px mobile targets." },
    { name: "main.js", meta: "3.1 KB · Approved", note: "Synced Play/Pause motion and live form handling." },
    { name: "assets/", meta: "4 files · Ready", note: "App mark and crisp vector graphics." },
  ];

  const activeFileInfo = FILES.find((f) => f.name === selectedFile) ?? FILES[0];

  const toggleResolve = (pin: "pin1" | "area2") => {
    setResolvedPins((prev) => ({ ...prev, [pin]: !prev[pin] }));
  };

  return (
    <section id="how-it-works" className="section section--hairline">
      <div className="container">
        <div className="section-head">
          <h2 className="section-title">Say what you want. Watch it get built.</h2>
        </div>

        <ol className="workflow-list">
          {/* Step 1: Ask */}
          <li className="workflow-step">
            <figure className="workflow-figure">
              <div className="workflow-showcase">
                <div className="showcase-frame">
                  <div className="showcase-bar">
                    <span className="studio-project-pill">#northstar-web</span>
                    <span className="showcase-bar__title">Northstar Website</span>
                  </div>
                  <div className="ask-stream">
                    <div className="ask-bubble ask-bubble--user">
                      <span className="ask-author">You</span>
                      <p>
                        <span className="mention-chip">@Yv</span> Let&apos;s refresh the{" "}
                        <code>#northstar-web</code> landing page with sharper contrast and interactive review states.
                      </p>
                    </div>
                    <div className="ask-bubble ask-bubble--buddy">
                      <BuddyAvatar color={MAUS_COLORS.purple} mood="thinking" size={34} />
                      <div>
                        <span className="ask-author">Yv · Drafting goals</span>
                        <p className="ask-typing">
                          Breaking this into Design, Build, and QA goals for your approval
                          <span className="typing-dots" aria-hidden="true">
                            <span />
                            <span />
                            <span />
                          </span>
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <figcaption className="workflow-copy">
                <span className="workflow-num" aria-hidden="true">01</span>
                <h3 className="workflow-title">Ask</h3>
                <p className="workflow-desc">Describe what you want in plain words.</p>
                <p className="workflow-caption">Northstar Website room brief in chat</p>
              </figcaption>
            </figure>
          </li>

          {/* Step 2: Plan */}
          <li className="workflow-step workflow-step--alt">
            <figure className="workflow-figure">
              <div className="workflow-showcase">
                <div className="showcase-frame">
                  <div className="showcase-bar">
                    <span className="showcase-bar__title">Goals</span>
                    <span
                      className={`goal-status-badge is-${planState}`}
                      aria-live="polite"
                    >
                      {planState === "proposed" && "Proposed"}
                      {planState === "approved" && "Approved · In progress"}
                      {planState === "rejected" && "Changes requested"}
                    </span>
                  </div>
                  <div className="goal-panel">
                    <div className="goal-panel__head">
                      <BuddyAvatar
                        color={MAUS_COLORS.purple}
                        mood={planState === "approved" ? "celebrate" : planState === "rejected" ? "curious" : "attention"}
                        size={38}
                      />
                      <div>
                        <div className="goal-panel__title">Refresh #northstar-web landing page</div>
                        <div className="goal-panel__meta">Proposed by Yv · Waiting on your OK</div>
                      </div>
                    </div>

                    <ul className="goal-sublist">
                      <li>
                        <span className="goal-subdot" style={{ background: MAUS_COLORS.orange }} />
                        <span>Z — Polish hero spacing &amp; mobile layout</span>
                      </li>
                      <li>
                        <span className="goal-subdot" style={{ background: MAUS_COLORS.blue }} />
                        <span>SoSo — Implement responsive HTML &amp; CSS</span>
                      </li>
                      <li>
                        <span className="goal-subdot" style={{ background: MAUS_COLORS.teal }} />
                        <span>Dell — Verify contrast &amp; keyboard flow in Preview</span>
                      </li>
                    </ul>

                    <div className="goal-actions">
                      <button
                        type="button"
                        className="btn btn--primary btn--compact"
                        aria-pressed={planState === "approved"}
                        onClick={() => setPlanState("approved")}
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        className="btn btn--secondary btn--compact"
                        aria-pressed={planState === "rejected"}
                        onClick={() => setPlanState("rejected")}
                      >
                        Reject
                      </button>
                      {planState !== "proposed" && (
                        <button
                          type="button"
                          className="btn btn--ghost btn--compact"
                          onClick={() => {
                            setPlanState("proposed");
                            setRejectNote("");
                          }}
                        >
                          Reset
                        </button>
                      )}
                    </div>

                    {planState === "rejected" && (
                      <div className="goal-reject-note">
                        <label htmlFor="demo-reject-note" className="sr-only">
                          Revision note for Yv
                        </label>
                        <input
                          id="demo-reject-note"
                          type="text"
                          className="mini-input"
                          value={rejectNote}
                          onChange={(e) => setRejectNote(e.target.value)}
                          placeholder="Add a note for Yv (e.g., keep it one page)…"
                        />
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <figcaption className="workflow-copy">
                <span className="workflow-num" aria-hidden="true">02</span>
                <h3 className="workflow-title">Plan</h3>
                <p className="workflow-desc">Yv proposes goals. You approve before work starts.</p>
                <p className="workflow-caption">Proposed goal — Approve or Reject with note</p>
              </figcaption>
            </figure>
          </li>

          {/* Step 3: Build */}
          <li className="workflow-step">
            <figure className="workflow-figure">
              <div className="workflow-showcase">
                <div className="showcase-frame">
                  <div className="showcase-bar showcase-bar--tabs">
                    <div className="code-tabs" role="tablist" aria-label="Edited files">
                      <button
                        ref={htmlTabRef}
                        id="build-tab-html"
                        type="button"
                        role="tab"
                        aria-selected={codeTab === "html"}
                        aria-controls="build-panel-code"
                        tabIndex={codeTab === "html" ? 0 : -1}
                        className={`code-tab ${codeTab === "html" ? "is-active" : ""}`}
                        onClick={() => setCodeTab("html")}
                        onKeyDown={handleCodeTabKeyDown}
                      >
                        index.html
                      </button>
                      <button
                        ref={cssTabRef}
                        id="build-tab-css"
                        type="button"
                        role="tab"
                        aria-selected={codeTab === "css"}
                        aria-controls="build-panel-code"
                        tabIndex={codeTab === "css" ? 0 : -1}
                        className={`code-tab ${codeTab === "css" ? "is-active" : ""}`}
                        onClick={() => setCodeTab("css")}
                        onKeyDown={handleCodeTabKeyDown}
                      >
                        styles.css
                      </button>
                    </div>
                    <div className="code-pills">
                      <span className="activity-pill">
                        <BuddyAvatar color={MAUS_COLORS.orange} mood="working" size={18} />
                        Z
                      </span>
                      <span className="activity-pill">
                        <BuddyAvatar color={MAUS_COLORS.blue} mood="writing" size={18} />
                        SoSo
                      </span>
                    </div>
                  </div>

                  <pre
                    id="build-panel-code"
                    role="tabpanel"
                    tabIndex={0}
                    aria-labelledby={codeTab === "html" ? "build-tab-html" : "build-tab-css"}
                    className="code-pane"
                  >
                    {codeTab === "html" ? (
                      <code>
                        <span className="code-line">{"  <section class=\"hero\" id=\"top\">"}</span>
                        <span className="code-line code-line--add">{"+   <h1>Ship sharper web launches.</h1>"}</span>
                        <span className="code-line code-line--add">{"+   <button class=\"btn-primary\">Start a project</button>"}</span>
                        <span className="code-line">{"  </section>"}</span>
                      </code>
                    ) : (
                      <code>
                        <span className="code-line">{"  .btn-primary {"}</span>
                        <span className="code-line code-line--add">{"+   background: #0068D6; /* 5.31:1 AA */"}</span>
                        <span className="code-line code-line--add">{"+   min-height: 48px;"}</span>
                        <span className="code-line">{"  }"}</span>
                      </code>
                    )}
                  </pre>
                </div>
              </div>

              <figcaption className="workflow-copy">
                <span className="workflow-num" aria-hidden="true">03</span>
                <h3 className="workflow-title">Build</h3>
                <p className="workflow-desc">Each Buddy works in their role and inside your apps.</p>
                <p className="workflow-caption">Z &amp; SoSo edit index.html and styles.css</p>
              </figcaption>
            </figure>
          </li>

          {/* Step 4: Review */}
          <li className="workflow-step workflow-step--alt">
            <figure className="workflow-figure">
              <div className="workflow-showcase">
                <div className="showcase-frame">
                  <div className="showcase-bar">
                    <span className="showcase-bar__title">Studio Preview · Comments</span>
                    <span className="showcase-bar__meta">
                      {Number(!resolvedPins.pin1) + Number(!resolvedPins.area2)} open
                    </span>
                  </div>

                  <div className="review-split">
                    <div className="review-canvas">
                      <div className="review-canvas__card">
                        <span className="review-canvas__title">Northstar Launch</span>
                        <span className="review-canvas__cta">Start a project</span>
                      </div>
                      <button
                        type="button"
                        className={`review-pin ${activePin === "pin1" ? "is-selected" : ""} ${resolvedPins.pin1 ? "is-resolved" : ""}`}
                        style={{ top: "24%", right: "18%" }}
                        aria-label="Select Pin #1 comment"
                        aria-pressed={activePin === "pin1"}
                        onClick={() => setActivePin("pin1")}
                      >
                        #1
                      </button>
                      <button
                        type="button"
                        className={`review-pin ${activePin === "area2" ? "is-selected" : ""} ${resolvedPins.area2 ? "is-resolved" : ""}`}
                        style={{ bottom: "18%", left: "16%" }}
                        aria-label="Select Area #2 comment"
                        aria-pressed={activePin === "area2"}
                        onClick={() => setActivePin("area2")}
                      >
                        #2
                      </button>
                    </div>

                    <div className="review-drawer">
                      <div className="review-thread">
                        <div className="review-thread__top">
                          <span className={`review-badge ${resolvedPins[activePin] ? "is-resolved" : ""}`}>
                            {activePin === "pin1" ? "Pin #1" : "Area #2"}
                          </span>
                          <span className="review-thread__status">
                            {resolvedPins[activePin] ? "Resolved" : "Open"}
                          </span>
                        </div>
                        <p className="review-thread__text">
                          {activePin === "pin1"
                            ? "Raise CTA contrast to AA and keep the pill 48px tall."
                            : "Keep header padding tight at 390px so nav stays single-row."}
                        </p>
                        <button
                          type="button"
                          className="btn btn--secondary btn--compact"
                          onClick={() => toggleResolve(activePin)}
                        >
                          {resolvedPins[activePin] ? "Reopen" : "Resolve"}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <figcaption className="workflow-copy">
                <span className="workflow-num" aria-hidden="true">04</span>
                <h3 className="workflow-title">Review</h3>
                <p className="workflow-desc">Work returns for your comments in Preview.</p>
                <p className="workflow-caption">Pin #1 &amp; Area #2 on live index.html in Studio Preview</p>
              </figcaption>
            </figure>
          </li>

          {/* Step 5: Done */}
          <li className="workflow-step">
            <figure className="workflow-figure">
              <div className="workflow-showcase">
                <div className="showcase-frame">
                  <div className="showcase-bar">
                    <span className="showcase-bar__title">~/Projects/northstar-web</span>
                    <span className="goal-status-badge is-approved">Approved</span>
                  </div>

                  <div className="done-tree">
                    <div className="done-tree__files" role="list">
                      {FILES.map((file) => (
                        <button
                          key={file.name}
                          type="button"
                          className={`file-row ${selectedFile === file.name ? "is-selected" : ""}`}
                          aria-pressed={selectedFile === file.name}
                          onClick={() => setSelectedFile(file.name)}
                        >
                          <span className="file-row__name">{file.name}</span>
                          <span className="file-row__meta">{file.meta}</span>
                        </button>
                      ))}
                    </div>

                    <div className="done-tree__footer">
                      <BuddyAvatar color={MAUS_COLORS.teal} mood="success" size={34} />
                      <div className="done-tree__summary">
                        <strong>{activeFileInfo.name}</strong>
                        <span>{activeFileInfo.note}</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <figcaption className="workflow-copy">
                <span className="workflow-num" aria-hidden="true">05</span>
                <h3 className="workflow-title">Done</h3>
                <p className="workflow-desc">Real files land in your project folder.</p>
                <p className="workflow-caption">Approved page ready in your local #northstar-web folder</p>
              </figcaption>
            </figure>
          </li>
        </ol>
      </div>
    </section>
  );
}

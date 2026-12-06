import { useEffect, useState } from "react";
import { BuddyAvatar, MAUS_COLORS, type BuddyMood } from "./BuddyAvatar";

interface HeroWorkspaceProps {
  isPlaying: boolean;
  onToggleMotion: () => void;
}

const ROSTER: Array<{
  name: string;
  role: string;
  color: string;
  activeBeat: number;
  moodByBeat: [BuddyMood, BuddyMood, BuddyMood];
}> = [
  { name: "Yv", role: "Lead", color: MAUS_COLORS.purple, activeBeat: 0, moodByBeat: ["thinking", "proud", "happy"] },
  { name: "Z", role: "UI/UX", color: MAUS_COLORS.orange, activeBeat: 1, moodByBeat: ["curious", "working", "happy"] },
  { name: "SoSo", role: "Dev", color: MAUS_COLORS.blue, activeBeat: 1, moodByBeat: ["idle", "writing", "proud"] },
  { name: "Marty", role: "Copy", color: MAUS_COLORS.pink, activeBeat: 0, moodByBeat: ["happy", "idle", "happy"] },
  { name: "Dell", role: "QA", color: MAUS_COLORS.teal, activeBeat: 2, moodByBeat: ["idle", "testing", "preview"] },
];

const COMMENTS = {
  pin1: {
    badge: "#1",
    label: "Pin #1",
    author: "You",
    target: "Hero CTA button",
    note: "Make the primary CTA pill pop against the obsidian canvas.",
    reply: "SoSo: Updated to #0068D6 (5.31:1 AA contrast) and 48px height.",
  },
  area2: {
    badge: "#2",
    label: "Area #2",
    author: "Dell",
    target: "Header spacing",
    note: "Tighten top bar padding on mobile so both actions stay above the fold.",
    reply: "Z: Adjusted to 12px horizontal padding with 44px tap targets.",
  },
} as const;

type CommentKey = keyof typeof COMMENTS;

export function HeroWorkspace({ isPlaying, onToggleMotion }: HeroWorkspaceProps) {
  const [beat, setBeat] = useState<0 | 1 | 2>(1);
  const [selectedComment, setSelectedComment] = useState<CommentKey>("pin1");
  const [previewViewport, setPreviewViewport] = useState<"desktop" | "mobile">("desktop");
  const [mobileTab, setMobileTab] = useState<"room" | "preview">("preview");
  const [userInteracted, setUserInteracted] = useState(false);

  useEffect(() => {
    if (!isPlaying || userInteracted) return;
    const id = window.setInterval(() => {
      setBeat((prev) => ((prev + 1) % 3) as 0 | 1 | 2);
    }, 3400);
    return () => window.clearInterval(id);
  }, [isPlaying, userInteracted]);

  const handlePinClick = (key: CommentKey) => {
    setUserInteracted(true);
    setSelectedComment(key);
    setBeat(2);
  };

  const activeComment = COMMENTS[selectedComment];
  const peekMoodYv: BuddyMood = beat === 0 ? "thinking" : beat === 2 ? "happy" : "proud";
  const peekMoodZ: BuddyMood = beat === 1 ? "working" : beat === 2 ? "happy" : "curious";
  const peekMoodSoSo: BuddyMood = beat === 1 ? "writing" : beat === 2 ? "proud" : "idle";

  return (
    <div className="hero-stage">
      {/* Peeking scalloped Buddies perched on the top rim of the Studio window */}
      <div className="hero-peekers" aria-hidden="true">
        <div className="hero-peeker hero-peeker--left">
          <BuddyAvatar color={MAUS_COLORS.purple} mood={peekMoodYv} size={52} />
        </div>
        <div className="hero-peeker hero-peeker--mid">
          <BuddyAvatar color={MAUS_COLORS.orange} mood={peekMoodZ} size={46} />
        </div>
        <div className="hero-peeker hero-peeker--right">
          <BuddyAvatar color={MAUS_COLORS.blue} mood={peekMoodSoSo} size={50} />
        </div>
      </div>

      <div className="studio-window" role="region" aria-label="Interactive Gérer Build Studio workspace preview">
        {/* Window chrome */}
        <div className="studio-chrome">
          <div className="studio-chrome__left">
            <span className="traffic-lights" aria-hidden="true">
              <span className="traffic-dot traffic-dot--red" />
              <span className="traffic-dot traffic-dot--amber" />
              <span className="traffic-dot traffic-dot--green" />
            </span>
            <span className="studio-project-pill">#northstar-web</span>
            <span className="studio-room-title">Northstar Website</span>
          </div>

          <div className="studio-chrome__right">
            <div className="viewport-switch" role="group" aria-label="Preview viewport size">
              <button
                type="button"
                className={`chrome-pill ${previewViewport === "desktop" ? "is-active" : ""}`}
                aria-pressed={previewViewport === "desktop"}
                onClick={() => {
                  setUserInteracted(true);
                  setPreviewViewport("desktop");
                }}
              >
                Desktop
              </button>
              <button
                type="button"
                className={`chrome-pill ${previewViewport === "mobile" ? "is-active" : ""}`}
                aria-pressed={previewViewport === "mobile"}
                onClick={() => {
                  setUserInteracted(true);
                  setPreviewViewport("mobile");
                }}
              >
                Mobile
              </button>
            </div>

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
        </div>

        {/* Mobile-only pane switcher so 390px never cramps */}
        <div className="studio-mobile-tabs" role="tablist" aria-label="Workspace panes">
          <button
            type="button"
            role="tab"
            aria-selected={mobileTab === "room"}
            className={`studio-mobile-tab ${mobileTab === "room" ? "is-active" : ""}`}
            onClick={() => setMobileTab("room")}
          >
            Room chat
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mobileTab === "preview"}
            className={`studio-mobile-tab ${mobileTab === "preview" ? "is-active" : ""}`}
            onClick={() => setMobileTab("preview")}
          >
            Studio Preview
          </button>
        </div>

        {/* Workspace body */}
        <div className={`studio-body studio-body--mobile-${mobileTab}`}>
          {/* Left compact Roster rail */}
          <aside className="studio-roster" aria-label="Room Buddy roster">
            <div className="studio-roster__label">Buddies</div>
            <ul className="studio-roster__list">
              {ROSTER.map((member) => {
                const isBusy = member.activeBeat === beat;
                return (
                  <li key={member.name} className={`roster-item ${isBusy ? "is-busy" : ""}`}>
                    <BuddyAvatar
                      color={member.color}
                      mood={member.moodByBeat[beat]}
                      size={26}
                    />
                    <span className="roster-item__text">
                      <span className="roster-item__name">{member.name}</span>
                      <span className="roster-item__role">{member.role}</span>
                    </span>
                    <span
                      className={`roster-item__dot ${isBusy ? "is-live" : ""}`}
                      aria-hidden="true"
                    />
                  </li>
                );
              })}
            </ul>
          </aside>

          {/* Center Room chat stream */}
          <div className="studio-chat" aria-label="Northstar Website room stream">
            <div className="chat-msg chat-msg--human">
              <div className="chat-msg__meta">
                <span className="chat-msg__author">You</span>
                <span className="chat-msg__tag">#northstar-web</span>
              </div>
              <p className="chat-msg__body">
                Refresh the hero and CTA contrast on <code>index.html</code>, then open it in Preview for my comments.
              </p>
            </div>

            <div className={`chat-msg ${beat === 0 ? "is-highlighted" : ""}`}>
              <div className="chat-msg__meta">
                <BuddyAvatar color={MAUS_COLORS.purple} mood={beat === 0 ? "thinking" : "proud"} size={22} />
                <span className="chat-msg__author">Yv</span>
                <span className="chat-msg__pill chat-msg__pill--goal">Goal approved</span>
              </div>
              <p className="chat-msg__body">
                Plan locked. <strong>@Z</strong> refine spacing, <strong>@SoSo</strong> update <code>index.html</code> &amp; <code>styles.css</code>.
              </p>
            </div>

            <div className={`chat-activity-row ${beat === 1 ? "is-active" : ""}`}>
              <span className="activity-pill">
                <span className="activity-pill__dot" aria-hidden="true" />
                Z · Updating styles.css
              </span>
              <span className="activity-pill">
                <span className="activity-pill__dot" aria-hidden="true" />
                SoSo · Editing index.html
              </span>
            </div>

            <div className={`chat-msg ${beat === 2 ? "is-highlighted" : ""}`}>
              <div className="chat-msg__meta">
                <BuddyAvatar color={MAUS_COLORS.teal} mood={beat === 2 ? "preview" : "idle"} size={22} />
                <span className="chat-msg__author">Dell</span>
                <span className="chat-msg__pill chat-msg__pill--preview">2 comments</span>
              </div>
              <p className="chat-msg__body">
                Live Preview ready — Pin #1 &amp; Area #2 pinned on <code>index.html</code>.
              </p>
            </div>
          </div>

          {/* Right live Studio Preview pane */}
          <div className="studio-preview" aria-label="Studio Preview rendering northstar-web">
            <div className="preview-bar">
              <span className="preview-bar__url">northstar-web / index.html</span>
              <span className="preview-bar__badge">Live</span>
            </div>

            <div className={`preview-canvas-wrap is-${previewViewport}`}>
              <div className={`mini-site ${beat >= 1 ? "is-refined" : ""}`}>
                <div className="mini-site__nav">
                  <span className="mini-site__brand">Northstar</span>
                  <span className="mini-site__links" aria-hidden="true">
                    <span />
                    <span />
                    <span />
                  </span>
                </div>

                {/* Area #2 highlight */}
                <button
                  type="button"
                  className={`preview-pin preview-pin--area ${selectedComment === "area2" ? "is-selected" : ""}`}
                  aria-label="Inspect Area #2 comment on header spacing"
                  aria-pressed={selectedComment === "area2"}
                  onClick={() => handlePinClick("area2")}
                >
                  #2
                </button>

                <div className="mini-site__hero">
                  <span className="mini-site__eyebrow">NORTHSTAR STUDIO</span>
                  <div className="mini-site__headline">Ship sharper web launches.</div>
                  <div className="mini-site__sub">
                    Design systems and clean code, reviewed together in real time.
                  </div>
                  <div className="mini-site__cta-row">
                    <span className={`mini-site__cta ${beat >= 1 ? "is-upgraded" : ""}`}>
                      Start a project
                    </span>
                    <button
                      type="button"
                      className={`preview-pin preview-pin--dot ${selectedComment === "pin1" ? "is-selected" : ""}`}
                      aria-label="Inspect Pin #1 comment on Hero CTA button"
                      aria-pressed={selectedComment === "pin1"}
                      onClick={() => handlePinClick("pin1")}
                    >
                      #1
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Live comment inspector */}
            <div className="preview-comment-strip" aria-live="polite">
              <div className="preview-comment-strip__head">
                <span className="preview-comment-badge">{activeComment.label}</span>
                <span className="preview-comment-target">{activeComment.target}</span>
              </div>
              <p className="preview-comment-note">{activeComment.note}</p>
              <p className="preview-comment-reply">{activeComment.reply}</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

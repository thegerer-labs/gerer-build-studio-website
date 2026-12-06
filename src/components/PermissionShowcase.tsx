import { useState } from "react";
import { BuddyAvatar, MAUS_COLORS, type BuddyMood } from "./BuddyAvatar";

type PermissionMode = "ask" | "trusted" | "away";

const MODE_COPY: Record<
  PermissionMode,
  {
    label: string;
    mood: BuddyMood;
    title: string;
    detail: string;
    badge: string;
  }
> = {
  ask: {
    label: "Ask me",
    mood: "attention",
    title: "Save updated index.html to #northstar-web?",
    detail: "Every file write, command, and outward action pauses for your OK.",
    badge: "Waiting for your approval",
  },
  trusted: {
    label: "Trusted",
    mood: "working",
    title: "Workspace edits run automatically inside #northstar-web.",
    detail: "Outward actions — publishing, emails, or deleting files — still ask first.",
    badge: "Auto-approved inside project",
  },
  away: {
    label: "Away",
    mood: "sleeping",
    title: "Buddies queue big decisions and summarize progress for when you're back.",
    detail: "Safe steps continue quietly while approvals wait in your inbox.",
    badge: "Queued for your return",
  },
};

export function PermissionShowcase() {
  const [mode, setMode] = useState<PermissionMode>("ask");
  const [askReply, setAskReply] = useState<string | null>(null);

  const current = MODE_COPY[mode];

  return (
    <div className="permission-panel">
      <div className="permission-peeker" aria-hidden="true">
        <BuddyAvatar color={MAUS_COLORS.purple} mood={current.mood} size={52} />
      </div>

      <div className="permission-switcher" role="radiogroup" aria-label="Permission mode">
        {(["ask", "trusted", "away"] as const).map((key) => (
          <button
            key={key}
            type="button"
            role="radio"
            aria-checked={mode === key}
            className={`permission-seg ${mode === key ? "is-active" : ""}`}
            onClick={() => {
              setMode(key);
              setAskReply(null);
            }}
          >
            {MODE_COPY[key].label}
          </button>
        ))}
      </div>

      <div className="permission-card" aria-live="polite">
        <div className="permission-card__top">
          <span className="studio-project-pill">#northstar-web</span>
          <span className={`permission-card__badge is-${mode}`}>{current.badge}</span>
        </div>
        <div className="permission-card__title">{current.title}</div>
        <p className="permission-card__detail">{current.detail}</p>

        {mode === "ask" && (
          <div className="permission-card__actions">
            {(["Allow", "Deny", "Always allow"] as const).map((choice) => (
              <button
                key={choice}
                type="button"
                className={`btn ${choice === "Allow" ? "btn--primary" : "btn--secondary"} btn--compact`}
                aria-pressed={askReply === choice}
                onClick={() => setAskReply(choice)}
              >
                {choice}
              </button>
            ))}
          </div>
        )}

        {mode === "ask" && askReply && (
          <p className="permission-card__feedback">
            Recorded: <strong>{askReply}</strong> for this workspace action.
          </p>
        )}
      </div>
    </div>
  );
}

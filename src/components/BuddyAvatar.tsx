import { memo, useId } from "react";
import "../styles/buddy.css";

/** Ported directly from #gererbuildstudio src/components/BuddyAvatar.tsx & src/lib/mascot.ts */
export const BUDDY_BODY_TRANSFORM =
  "matrix(1.769343,1.021531,-1.021531,1.769343,97.81171,-1319.392747)";
export const BUDDY_BODY_PATH =
  "M623.767,424.333C660.019,424.333 692.739,442.428 709.774,467.298C739.405,461.757 775.336,472.099 800.971,497.733C826.605,523.368 836.947,559.299 831.406,588.93C856.276,605.965 874.371,638.685 874.371,674.937C874.371,711.19 856.276,743.91 831.406,760.944C836.947,790.575 826.605,826.507 800.971,852.141C775.336,877.776 739.405,888.117 709.774,882.576C692.739,907.447 660.019,925.542 623.767,925.542C587.514,925.542 554.794,907.447 537.76,882.576C508.129,888.117 472.197,877.776 446.563,852.141C420.929,826.507 410.587,790.575 416.128,760.944C391.257,743.91 373.162,711.19 373.162,674.937C373.162,638.685 391.257,605.965 416.128,588.93C410.587,559.299 420.929,523.368 446.563,497.733C472.197,472.099 508.129,461.757 537.76,467.298C554.794,442.428 587.514,424.333 623.767,424.333Z";

export const BUDDY_EYE_PATH =
  "M253,341C289.426,341 319,377.079 319,421.517L319,518.483C319,562.921 289.426,599 253,599C216.574,599 187,562.921 187,518.483L187,421.517C187,377.079 216.574,341 253,341Z";

export const BUDDY_EYES = [
  { transform: "matrix(1.380726,0,0,1.131783,-48.195736,-101.937984)" },
  { transform: "matrix(1.380726,0,0,1.131783,214.54845,-101.937984)" },
] as const;

export const BUDDY_EYE_FILL = "#FBEAFF";

export const MAUS_COLORS = {
  green: "#009957",
  blue: "#377FE6",
  red: "#D94B52",
  orange: "#E78531",
  purple: "#8057C8",
  cyan: "#0EA5C6",
  pink: "#D84F8B",
  yellow: "#D8A729",
  teal: "#01A492",
  coral: "#E5634E",
  mint: "#00C9A8",
} as const;

export type BuddyMood =
  | "idle"
  | "working"
  | "thinking"
  | "writing"
  | "preview"
  | "testing"
  | "attention"
  | "error"
  | "success"
  | "celebrate"
  | "happy"
  | "curious"
  | "excited"
  | "proud"
  | "playful"
  | "drowsy"
  | "sleeping";

const BADGE: Partial<Record<BuddyMood, string>> = {
  attention: "!",
  error: "!",
};

export interface BuddyAvatarProps {
  color: string;
  mood?: BuddyMood;
  size?: number;
  label?: string;
  className?: string;
}

export const BuddyAvatar = memo(function BuddyAvatar({
  color,
  mood = "idle",
  size = 44,
  label,
  className = "",
}: BuddyAvatarProps) {
  const shadeId = `buddy-shade-${useId().replace(/:/g, "")}`;
  const detailed = size >= 32;
  const badge = detailed ? BADGE[mood] : undefined;

  return (
    <span
      className={`buddy ${className}`.trim()}
      data-mood={mood}
      role={label ? "img" : undefined}
      aria-label={label ?? undefined}
      aria-hidden={label ? undefined : true}
      style={{ width: size, height: size }}
    >
      <span className="buddy-float">
        <span className="buddy-shake">
          <svg viewBox="0 0 1024 1024" focusable="false" aria-hidden="true" style={{ color }}>
            <defs>
              <radialGradient id={shadeId} cx="0.36" cy="0.3" r="0.78">
                <stop offset="0" stopColor="#fff" stopOpacity="0.24" />
                <stop offset="0.6" stopColor="#fff" stopOpacity="0" />
              </radialGradient>
            </defs>
            {detailed && <ellipse className="buddy-halo" cx="512" cy="512" rx="540" ry="530" />}
            <g className="buddy-spin">
              <path transform={BUDDY_BODY_TRANSFORM} d={BUDDY_BODY_PATH} fill="currentColor" />
            </g>
            <circle cx="512" cy="512" r="456" fill={`url(#${shadeId})`} />
            <g className="buddy-face">
              {BUDDY_EYES.map((eye, index) => (
                <g key={index} className={`buddy-eye buddy-eye-${index ? "b" : "a"}`}>
                  <g className="buddy-lid">
                    <path transform={eye.transform} d={BUDDY_EYE_PATH} fill={BUDDY_EYE_FILL} />
                  </g>
                </g>
              ))}
            </g>
            {detailed && mood === "preview" && (
              <path
                className="buddy-brackets"
                d="M120 250v-90h90m604 0h90v90M120 774v90h90m604 0h90v-90"
              />
            )}
            {detailed && mood === "testing" && (
              <g className="buddy-testdots">
                <circle cx="400" cy="720" r="26" />
                <circle cx="480" cy="720" r="26" />
                <circle cx="560" cy="720" r="26" />
              </g>
            )}
            {detailed && mood === "writing" && (
              <path className="buddy-caret" d="M330 720h300" />
            )}
            {detailed && mood === "thinking" && (
              <g className="buddy-thought">
                <circle cx="800" cy="230" r="34" />
                <circle cx="880" cy="140" r="48" />
              </g>
            )}
            {detailed && mood === "sleeping" && (
              <text className="buddy-zzz" x="820" y="240">
                z
              </text>
            )}
            {badge && (
              <g className="buddy-badge">
                <circle cx="872" cy="848" r="112" />
                <text x="872" y="896">
                  {badge}
                </text>
              </g>
            )}
            {detailed && (mood === "success" || mood === "celebrate") && (
              <path
                className="buddy-sparkles"
                d="M90 65l12 37 37 12-37 12-12 37-12-37-37-12 37-12zM930 70l12 37 37 12-37 12-12 37-12-37-37-12 37-12zM985 600l12 37 37 12-37 12-12 37-12-37-37-12 37-12zM40 640l9 27 27 9-27 9-9 27-9-27-27-9 27-9z"
              />
            )}
          </svg>
        </span>
      </span>
    </span>
  );
});

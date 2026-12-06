import { useState } from "react";
import { BuddyAvatar, MAUS_COLORS, type BuddyMood } from "./BuddyAvatar";

interface TeamMember {
  name: string;
  role: string;
  color: string;
  restMood: BuddyMood;
  hoverMood: BuddyMood;
}

interface TeamPreset {
  type: string;
  members: TeamMember[];
}

const TEAMS: TeamPreset[] = [
  {
    type: "Development",
    members: [
      { name: "Yv", role: "CEO", color: MAUS_COLORS.purple, restMood: "proud", hoverMood: "celebrate" },
      { name: "SoSo", role: "Developer", color: MAUS_COLORS.blue, restMood: "working", hoverMood: "excited" },
      { name: "Z", role: "UI/UX Designer", color: MAUS_COLORS.orange, restMood: "happy", hoverMood: "playful" },
      { name: "Marty", role: "Marketer", color: MAUS_COLORS.pink, restMood: "curious", hoverMood: "excited" },
      { name: "Dell", role: "Tester", color: MAUS_COLORS.teal, restMood: "preview", hoverMood: "testing" },
    ],
  },
  {
    type: "Design & Brand",
    members: [
      { name: "Mira", role: "Creative Lead", color: MAUS_COLORS.coral, restMood: "proud", hoverMood: "happy" },
      { name: "Z", role: "UI/UX Designer", color: MAUS_COLORS.orange, restMood: "playful", hoverMood: "excited" },
      { name: "Aria", role: "Illustrator", color: MAUS_COLORS.pink, restMood: "happy", hoverMood: "celebrate" },
      { name: "Leo", role: "Motion Designer", color: MAUS_COLORS.cyan, restMood: "excited", hoverMood: "working" },
      { name: "Noah", role: "Copywriter", color: MAUS_COLORS.yellow, restMood: "curious", hoverMood: "proud" },
    ],
  },
  {
    type: "Product Launch",
    members: [
      { name: "Yv", role: "Lead", color: MAUS_COLORS.purple, restMood: "proud", hoverMood: "celebrate" },
      { name: "Marty", role: "Launch Strategist", color: MAUS_COLORS.pink, restMood: "excited", hoverMood: "playful" },
      { name: "Kai", role: "Researcher", color: MAUS_COLORS.mint, restMood: "thinking", hoverMood: "curious" },
      { name: "SoSo", role: "Web Engineer", color: MAUS_COLORS.blue, restMood: "writing", hoverMood: "working" },
      { name: "Dell", role: "QA Reviewer", color: MAUS_COLORS.teal, restMood: "testing", hoverMood: "success" },
    ],
  },
];

export function TeamStrip() {
  const [teamIndex, setTeamIndex] = useState(0);
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);

  const team = TEAMS[teamIndex];

  const handleCycleTeam = () => {
    setTeamIndex((prev) => (prev + 1) % TEAMS.length);
    setHoveredIndex(null);
  };

  return (
    <section id="buddies" className="section section--hairline">
      <div className="container">
        <div className="section-head section-head--row">
          <div>
            <h2 className="section-title">A team for every job.</h2>
          </div>
          <button
            type="button"
            className="team-switcher-btn"
            onClick={handleCycleTeam}
            aria-label={`Showing ${team.type} team. Reload to meet another team.`}
          >
            <span className="team-switcher-btn__dot" aria-hidden="true" />
            <span>{team.type} team — reload to meet another.</span>
          </button>
        </div>

        <div className="buddy-constellation" aria-live="polite">
          {team.members.map((member, index) => {
            const isHovered = hoveredIndex === index;
            return (
              <div
                key={`${team.type}-${member.name}`}
                className={`buddy-node buddy-node--${index}`}
                tabIndex={0}
                onMouseEnter={() => setHoveredIndex(index)}
                onMouseLeave={() => setHoveredIndex(null)}
                onFocus={() => setHoveredIndex(index)}
                onBlur={() => setHoveredIndex(null)}
              >
                <div
                  className="buddy-node__halo"
                  style={{ ["--halo-color" as string]: member.color }}
                  aria-hidden="true"
                />
                <BuddyAvatar
                  color={member.color}
                  mood={isHovered ? member.hoverMood : member.restMood}
                  size={76}
                  label={`${member.name}, ${member.role}`}
                />
                <div className="buddy-node__name">{member.name}</div>
                <div className="buddy-node__role">{member.role}</div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

/**
 * Site-level Buddy avatar: the app's real MausAvatar (vendored from
 * src/components/Avatar.tsx), animated only while site motion is playing.
 */
import { MausAvatar } from "@/components/Avatar";
import type { MausColor, MausState } from "@/lib/mascot";
import { useSiteMotion } from "../lib/useSiteMotion";

export type { MausColor, MausState };

/** Canonical Buddy colours (one-to-one-parity-spec.md §3). */
export const BUDDY_COLORS = {
  Yv: "purple",
  SoSo: "orange",
  Z: "blue",
  Marty: "red",
  Dell: "green",
} as const satisfies Record<string, MausColor>;

export function BuddyAvatar({
  color,
  mood = "idle",
  size = 44,
  trackPointer = true,
}: {
  color: MausColor;
  mood?: MausState;
  size?: number;
  trackPointer?: boolean;
}) {
  const playing = useSiteMotion();
  return <MausAvatar color={color} state={mood} size={size} animated={playing} trackPointer={playing && trackPointer} />;
}

import { useEffect, useState } from "react";

/** True while the site's Pause / Play control (and prefers-reduced-motion) allows motion. */
export function useSiteMotion(): boolean {
  const read = () => typeof document === "undefined" || document.documentElement.dataset.motion !== "paused";
  const [playing, setPlaying] = useState(read);
  useEffect(() => {
    const root = document.documentElement;
    const observer = new MutationObserver(() => setPlaying(read()));
    observer.observe(root, { attributes: true, attributeFilter: ["data-motion"] });
    setPlaying(read());
    return () => observer.disconnect();
  }, []);
  return playing;
}

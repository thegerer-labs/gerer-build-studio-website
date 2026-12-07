import { useEffect, useState } from "react";

/** Reveals `text` word by word while `active` (the app's streaming bubble look). */
export function useTypewriter(text: string, active: boolean, durationMs = 2000): string {
  const words = text.split(/(\s+)/);
  const [count, setCount] = useState(active ? 0 : words.length);
  useEffect(() => {
    if (!active) {
      setCount(words.length);
      return;
    }
    setCount(0);
    const stepMs = Math.max(16, durationMs / words.length);
    let n = 0;
    const id = window.setInterval(() => {
      n += 1;
      setCount(n);
      if (n >= words.length) window.clearInterval(id);
    }, stepMs);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- restart only when the text or activity changes
  }, [text, active, durationMs]);
  return words.slice(0, count).join("");
}

export function useMediaQuery(query: string): boolean {
  const get = () => typeof window !== "undefined" && window.matchMedia(query).matches;
  const [matches, setMatches] = useState(get);
  useEffect(() => {
    const mql = window.matchMedia(query);
    const on = () => setMatches(mql.matches);
    on();
    mql.addEventListener("change", on);
    return () => mql.removeEventListener("change", on);
  }, [query]);
  return matches;
}

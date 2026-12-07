import { useEffect, useRef, useState, type RefObject } from "react";
import { useSiteMotion } from "../lib/useSiteMotion";

/** True once ≥40% of the element is on screen (spec §5). */
export function useInView<T extends Element>(threshold = 0.4): [RefObject<T | null>, boolean] {
  const ref = useRef<T>(null);
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      setInView(true);
      return;
    }
    const io = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting), { threshold });
    io.observe(el);
    return () => io.disconnect();
  }, [threshold]);
  return [ref, inView];
}

/**
 * Scripted timeline: returns the current step index (0…steps.length-1).
 * Advances only while site motion is playing, the frame is in view, and the
 * visitor hasn't taken over. Paused or reduced motion shows the final step.
 */
export function useShowcaseTimeline({
  steps,
  loopHoldMs,
  inView,
  interacted,
}: {
  /** Step start times in ms from loop start. */
  steps: number[];
  /** How long the final step holds before the loop restarts. */
  loopHoldMs: number;
  inView: boolean;
  interacted: boolean;
}): { step: number; playing: boolean } {
  const motion = useSiteMotion();
  const last = steps.length - 1;
  const running = motion && inView && !interacted;
  const [step, setStep] = useState(motion ? 0 : last);
  const startRef = useRef<number | null>(null);

  useEffect(() => {
    if (!motion || interacted) {
      setStep(last);
      startRef.current = null;
      return;
    }
    if (!running) return;
    const total = steps[last] + loopHoldMs;
    if (startRef.current === null) {
      setStep(0);
      startRef.current = performance.now();
    }
    let timer = 0;
    const tick = () => {
      const elapsed = (performance.now() - (startRef.current ?? 0)) % total;
      let s = 0;
      for (let i = 0; i <= last; i++) if (elapsed >= steps[i]) s = i;
      setStep(s);
      const next = s < last ? steps[s + 1] - elapsed : total - elapsed;
      timer = window.setTimeout(tick, Math.max(16, next));
    };
    tick();
    return () => window.clearTimeout(timer);
  }, [running, motion, interacted, last, loopHoldMs, steps]);

  return { step, playing: running };
}

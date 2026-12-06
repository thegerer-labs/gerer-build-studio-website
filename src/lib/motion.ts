import { useCallback, useEffect, useRef, useState } from "react";

function readInitialMotion(): boolean {
  if (typeof document === "undefined") return true;
  const current = document.documentElement.dataset.motion;
  if (current === "paused") return false;
  if (current === "playing") return true;
  const prefersReduced =
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  document.documentElement.dataset.motion = prefersReduced ? "paused" : "playing";
  return !prefersReduced;
}

export function useMotionControl() {
  const [isPlaying, setIsPlaying] = useState<boolean>(readInitialMotion);
  const manualOverrideRef = useRef(false);

  useEffect(() => {
    document.documentElement.dataset.motion = isPlaying ? "playing" : "paused";
  }, [isPlaying]);

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onChange = (event: MediaQueryListEvent) => {
      if (manualOverrideRef.current) return;
      const nextPlaying = !event.matches;
      document.documentElement.dataset.motion = nextPlaying ? "playing" : "paused";
      setIsPlaying(nextPlaying);
    };
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  const toggleMotion = useCallback(() => {
    manualOverrideRef.current = true;
    setIsPlaying((prev) => {
      const next = !prev;
      document.documentElement.dataset.motion = next ? "playing" : "paused";
      return next;
    });
  }, []);

  const pauseMotion = useCallback(() => {
    manualOverrideRef.current = true;
    document.documentElement.dataset.motion = "paused";
    setIsPlaying(false);
  }, []);

  return { isPlaying, toggleMotion, pauseMotion };
}

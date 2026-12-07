/**
 * A showcase frame: renders app UI at its natural pixel size inside `.gbs-app`
 * (scoped app tokens + preflight) and scales the whole frame to fit, so every
 * internal px stays exactly as in the app (spec §4.1).
 */
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import "./app-theme.css";

/**
 * The app's menus (size menu, thinking chip, ••• menu) portal to <body>.
 * The site itself renders no portals, so anything React portals there comes
 * from an app frame: give it the app scope (tokens, preflight, dark scheme).
 */
let portalScopeInstalled = false;
function installPortalScope() {
  if (portalScopeInstalled || typeof document === "undefined") return;
  portalScopeInstalled = true;
  const root = document.getElementById("root");
  new MutationObserver((records) => {
    for (const record of records) {
      record.addedNodes.forEach((node) => {
        if (node instanceof HTMLElement && node !== root && node.tagName !== "SCRIPT") node.classList.add("gbs-app", "gbs-app--portal");
      });
    }
  }).observe(document.body, { childList: true });
}

export function AppFrame({
  width,
  height,
  label,
  summary,
  minScale = 0,
  maxScale = 1,
  className = "",
  fluid = false,
  children,
}: {
  /** Natural size in app px. */
  width: number;
  /** Natural height; omit to follow the content's height. */
  height?: number;
  label: string;
  /** Visually hidden description of what the demo shows (spec §6). */
  summary: string;
  /** Below this scale the frame keeps the scale and scrolls horizontally instead. */
  minScale?: number;
  maxScale?: number;
  className?: string;
  /**
   * Fill the container up to `width` instead of scaling. Use for crops whose
   * app layout is responsive anyway; popovers that position against the
   * screen (PermissionModeChip) stay exact because nothing is transformed.
   */
  fluid?: boolean;
  children: ReactNode;
}) {
  installPortalScope();
  const outerRef = useRef<HTMLDivElement>(null);
  const appRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const [contentHeight, setContentHeight] = useState(height ?? 0);

  useLayoutEffect(() => {
    if (height !== undefined) return;
    const el = appRef.current;
    if (!el) return;
    const measure = () => setContentHeight(el.offsetHeight);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [height]);
  const naturalHeight = height ?? contentHeight;

  useLayoutEffect(() => {
    const el = outerRef.current;
    if (!el) return;
    if (fluid) return;
    const measure = () => {
      const available = el.clientWidth;
      if (!available) return;
      setScale(Math.max(minScale, Math.min(maxScale, available / width)));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [width, minScale, maxScale, fluid]);

  if (fluid) {
    return (
      <div ref={outerRef} className={`app-frame app-frame--fluid ${className}`}>
        <div ref={appRef} role="region" aria-label={label} className="gbs-app app-frame__app" style={{ maxWidth: width, height }}>
          {children}
        </div>
        <p className="sr-only">{summary}</p>
      </div>
    );
  }

  return (
    <div ref={outerRef} className={`app-frame ${className}`}>
      <div className="app-frame__viewport" style={{ width: width * scale, height: naturalHeight * scale }}>
        <div
          ref={appRef}
          role="region"
          aria-label={label}
          className="gbs-app app-frame__app"
          style={{ width, height, transform: scale === 1 ? undefined : `scale(${scale})` }}
        >
          {children}
        </div>
      </div>
      <p className="sr-only">{summary}</p>
    </div>
  );
}

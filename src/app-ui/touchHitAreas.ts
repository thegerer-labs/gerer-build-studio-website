/**
 * 44px touch hit areas at ≤900px (one-to-one-parity-spec.md §6).
 *
 * App controls keep their exact app pixels. Each one gets a transparent
 * ::after (see `.hit-area` in global.css) that grows toward 44×44 screen px.
 * Scaled frames are accounted for, and neighbours split the space between
 * them at the midpoint so no two hit areas overlap. Where controls sit
 * closer than 44px apart (dense app toolbars), each gets the largest area
 * that doesn't cover its neighbour.
 */

const MEDIA = "(max-width: 900px)";
const TARGET = 44;
const SCOPES = ".app-frame, .hero-frame-bar, .showcase-reset";
const CONTROLS = 'button, a[href], [role="tab"], [role="button"], input:not([type="hidden"]), select, summary';

interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

function collect(): HTMLElement[] {
  const out = new Set<HTMLElement>();
  document.querySelectorAll<HTMLElement>(SCOPES).forEach((scope) => {
    if (scope.matches(CONTROLS)) out.add(scope);
    scope.querySelectorAll<HTMLElement>(CONTROLS).forEach((el) => out.add(el));
  });
  return [...out].filter((el) => {
    if (el.closest("[inert]") || el.getAttribute("aria-disabled") === "true") return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  });
}

/** Nearest ancestor box that clips overflow (else the viewport), in screen px. */
function clipBox(el: HTMLElement): Box {
  for (let p = el.parentElement; p; p = p.parentElement) {
    const cs = getComputedStyle(p);
    if (cs.overflowX !== "visible" || cs.overflowY !== "visible") {
      const r = p.getBoundingClientRect();
      return { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
    }
  }
  return { left: 0, top: 0, right: window.innerWidth, bottom: window.innerHeight };
}

function clear(el: HTMLElement) {
  if (!el.classList.contains("hit-area")) return;
  el.classList.remove("hit-area", "hit-area--anchor");
  for (const side of ["t", "r", "b", "l"]) el.style.removeProperty(`--hit-${side}`);
}

function apply() {
  const els = collect();
  const rects = els.map((el) => el.getBoundingClientRect());
  const want: Box[] = rects.map((r) => {
    const gx = Math.max(0, (TARGET - r.width) / 2);
    const gy = Math.max(0, (TARGET - r.height) / 2);
    return { left: r.left - gx, right: r.right + gx, top: r.top - gy, bottom: r.bottom + gy };
  });
  const limit: Box[] = want.map((w) => ({ ...w }));

  for (let i = 0; i < els.length; i++) {
    for (let j = i + 1; j < els.length; j++) {
      const a = want[i];
      const b = want[j];
      if (a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top) continue;
      const ra = rects[i];
      const rb = rects[j];
      const gapX = Math.max(rb.left - ra.right, ra.left - rb.right);
      const gapY = Math.max(rb.top - ra.bottom, ra.top - rb.bottom);
      if (gapX < 0 && gapY < 0) continue; // nested or overlapping controls: leave as the app has them
      if (gapX >= 0 && (gapY < 0 || gapX >= gapY)) {
        const [l, r] = ra.right <= rb.left ? [i, j] : [j, i];
        const mid = (rects[l].right + rects[r].left) / 2;
        limit[l].right = Math.min(limit[l].right, mid);
        limit[r].left = Math.max(limit[r].left, mid);
      } else {
        const [t, btm] = ra.bottom <= rb.top ? [i, j] : [j, i];
        const mid = (rects[t].bottom + rects[btm].top) / 2;
        limit[t].bottom = Math.min(limit[t].bottom, mid);
        limit[btm].top = Math.max(limit[btm].top, mid);
      }
    }
  }

  // Shift any shortfall to the free side: a control boxed in on one side
  // (e.g. the Always allow scope arrow beside its main half) grows the other
  // way, up to the next control's area or the nearest clipping ancestor.
  for (let i = 0; i < els.length; i++) {
    const box = limit[i];
    const clip = clipBox(els[i]);
    const others = limit.filter((_, k) => k !== i);
    const shortX = TARGET - (box.right - box.left);
    if (shortX > 0.5) {
      const rows = others.filter((o) => o.top < box.bottom && o.bottom > box.top);
      if (box.left > want[i].left) {
        const stop = Math.min(clip.right, ...rows.filter((o) => o.left >= box.right).map((o) => o.left));
        box.right = Math.max(box.right, Math.min(box.right + shortX, stop));
      } else if (box.right < want[i].right) {
        const stop = Math.max(clip.left, ...rows.filter((o) => o.right <= box.left).map((o) => o.right));
        box.left = Math.min(box.left, Math.max(box.left - shortX, stop));
      }
    }
    const shortY = TARGET - (box.bottom - box.top);
    if (shortY > 0.5) {
      const cols = others.filter((o) => o.left < box.right && o.right > box.left);
      if (box.top > want[i].top) {
        const stop = Math.min(clip.bottom, ...cols.filter((o) => o.top >= box.bottom).map((o) => o.top));
        box.bottom = Math.max(box.bottom, Math.min(box.bottom + shortY, stop));
      } else if (box.bottom < want[i].bottom) {
        const stop = Math.max(clip.top, ...cols.filter((o) => o.bottom <= box.top).map((o) => o.bottom));
        box.top = Math.min(box.top, Math.max(box.top - shortY, stop));
      }
    }
  }

  const live = new Set(els);
  document.querySelectorAll<HTMLElement>(".hit-area").forEach((el) => {
    if (!live.has(el)) clear(el);
  });
  els.forEach((el, i) => {
    const r = rects[i];
    const box = limit[i];
    const grow = [r.top - box.top, box.right - r.right, box.bottom - r.bottom, r.left - box.left].map((v) => Math.max(0, v));
    if (grow.every((v) => v < 0.5)) {
      clear(el);
      return;
    }
    // Screen px → the element's own px (frames are scaled with transform).
    const scale = el.offsetWidth ? r.width / el.offsetWidth : 1;
    el.classList.add("hit-area");
    if (!el.classList.contains("hit-area--anchor") && getComputedStyle(el).position === "static") el.classList.add("hit-area--anchor");
    // ::after is placed from the padding edge, so add each border back in or
    // a bordered control (Deny) loses its border width from the target.
    const cs = getComputedStyle(el);
    const border = [cs.borderTopWidth, cs.borderRightWidth, cs.borderBottomWidth, cs.borderLeftWidth].map((v) => parseFloat(v) || 0);
    (["t", "r", "b", "l"] as const).forEach((side, k) => el.style.setProperty(`--hit-${side}`, `${(grow[k] / scale + border[k]).toFixed(2)}px`));
  });
}

let installed = false;

export function installTouchHitAreas() {
  if (installed || typeof window === "undefined") return;
  installed = true;
  const mq = window.matchMedia(MEDIA);
  let frame = 0;
  const schedule = () => {
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      if (mq.matches) apply();
      else document.querySelectorAll<HTMLElement>(".hit-area").forEach(clear);
    });
  };
  // Only child-list changes: our own style writes don't retrigger the pass.
  new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true });
  const ro = new ResizeObserver(schedule);
  ro.observe(document.body);
  window.addEventListener("resize", schedule);
  mq.addEventListener("change", schedule);
  schedule();
}

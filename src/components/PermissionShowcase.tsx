/**
 * Control (one-to-one-parity-spec.md §4.5): a room-column crop with the app's
 * PermissionModeChip in the header and SoSo's approval request rendered by
 * the app's OptionCard (CompactApprovalCard). The card follows the room mode
 * the way the app resolves it: Trusted and Away auto-allow an everyday action.
 */
import { useCallback, useEffect, useRef } from "react";
import { AppFrame } from "../app-ui/AppFrame";
import { RoomColumn } from "../app-ui/shells/RoomColumn";
import { APPROVAL_MESSAGE, BOTS, GOALS, ROOM } from "../app-ui/data/northstar";
import { DemoStoreProvider, EMPTY_DEMO_STATE, useDemoStore, type DemoState } from "@/state/store";
import { summarizeGoals } from "@/lib/goals";
import type { PermissionModeConfig } from "../app-ui/vendor/server/permission-types";

const initialState = (): DemoState => ({
  ...EMPTY_DEMO_STATE,
  bots: BOTS,
  groups: [{ ...ROOM, permissionMode: { mode: "ask" }, messages: [APPROVAL_MESSAGE] }],
});

const GOAL_SUMMARY = summarizeGoals(GOALS);
const GAP = 8;

/**
 * The app's permission popover opens below the chip with position: fixed and
 * no height cap: right for a desktop window, but on a long page the expanded
 * Away options can run past the bottom of the viewport. Without touching the
 * vendored component, keep it anchored to the chip (below, or above when only
 * that fits), clamp it between the site header and the viewport bottom, and let its body scroll when the
 * viewport is shorter than the menu, so Turn on Away mode stays reachable.
 */
function useFitPermissionPopover(rootRef: React.RefObject<HTMLDivElement | null>) {
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    let observed: HTMLElement | null = null;
    const ro = new ResizeObserver(() => fit());
    const set = (el: HTMLElement, prop: "top" | "maxHeight" | "overflowY", value: string) => {
      if (el.style[prop] !== value) el.style[prop] = value;
    };
    function fit() {
      const dialog = root!.querySelector<HTMLElement>('[role="dialog"][aria-label="Permission mode"]');
      if (dialog !== observed) {
        if (observed) ro.unobserve(observed);
        observed = dialog;
        if (dialog) ro.observe(dialog);
      }
      const trigger = root!.querySelector<HTMLElement>('button[aria-haspopup="dialog"]');
      if (!dialog || !trigger) return;
      const vh = window.innerHeight;
      // The site's sticky header sits above the popover, so the usable area starts below it.
      const header = document.querySelector<HTMLElement>(".site-header");
      const minTop = Math.max(0, header?.getBoundingClientRect().bottom ?? 0) + GAP;
      const t = trigger.getBoundingClientRect();
      const room = vh - GAP - minTop;
      const natural = dialog.scrollHeight;
      const height = Math.min(natural, room);
      const below = vh - GAP - (t.bottom + GAP);
      const above = t.top - GAP - minTop;
      let top = natural <= below || below >= above ? t.bottom + GAP : t.top - GAP - height;
      top = Math.max(minTop, Math.min(top, vh - GAP - height));
      set(dialog, "top", `${Math.round(top)}px`);
      set(dialog, "maxHeight", natural > room ? `${room}px` : "");
      set(dialog, "overflowY", natural > room ? "auto" : "");
    }
    const mo = new MutationObserver(fit);
    mo.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ["style"] });
    window.addEventListener("scroll", fit, { passive: true });
    window.addEventListener("resize", fit);
    return () => {
      mo.disconnect();
      ro.disconnect();
      window.removeEventListener("scroll", fit);
      window.removeEventListener("resize", fit);
    };
  }, [rootRef]);
}

export function PermissionShowcase() {
  const rootRef = useRef<HTMLDivElement>(null);
  useFitPermissionPopover(rootRef);
  const store = useDemoStore(initialState);
  const { state, dispatch, reset } = store;
  const group = state.groups[0];
  const card = group.messages.find((m) => m.id === APPROVAL_MESSAGE.id)?.card;
  const mode = group.permissionMode?.mode ?? "ask";

  // Trusted / Away: an everyday-risk request runs on its own (server-side auto-approve in the app).
  useEffect(() => {
    if (mode === "ask" || !card || card.answered || card.dismissed) return;
    dispatch({
      type: "groupPatched",
      group: {
        id: group.id,
        messages: group.messages.map((m) =>
          m.id === APPROVAL_MESSAGE.id && m.card ? { ...m, card: { ...m.card, answered: "Allow", autoApproved: true } } : m,
        ),
      },
    });
  }, [mode, card, dispatch, group.id, group.messages]);

  const onPermissionChange = useCallback(
    (next: PermissionModeConfig) => dispatch({ type: "groupPatched", group: { id: group.id, permissionMode: next } }),
    [dispatch, group.id],
  );

  const pristine = mode === "ask" && !card?.answered;

  return (
    <div className="control-showcase" ref={rootRef}>
      <DemoStoreProvider value={store}>
        <AppFrame
          fluid
          width={720}
          height={400}
          label="Permission mode and approval demo"
          summary="A Gérer Build Studio room header with the permission mode chip set to Ask me, and SoSo asking to save an updated index.html. Allow, Deny or Always allow answers it; Trusted or Away mode allows it automatically."
          className="app-frame--control"
        >
          <RoomColumn
            group={group}
            members={BOTS}
            messages={group.messages}
            collapsedHeader
            goalSummary={GOAL_SUMMARY}
            onPermissionChange={onPermissionChange}
            showComposer={false}
          />
        </AppFrame>
      </DemoStoreProvider>
      <button type="button" className="showcase-reset" onClick={reset} disabled={pristine}>
        Reset
      </button>
    </div>
  );
}

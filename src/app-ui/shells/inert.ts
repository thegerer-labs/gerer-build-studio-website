/** Controls the demo doesn't run: not focusable, announced as disabled, with a site tooltip (spec §4.1, §6). */
export const INERT = {
  "aria-disabled": true,
  tabIndex: -1,
  title: "Demo — try it in the app",
  onClick: (e: { preventDefault(): void }) => e.preventDefault(),
} as const;

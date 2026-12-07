#!/usr/bin/env node
/**
 * sync-app-ui — vendors the Gérer Build Studio app's real display components
 * into the website (one-to-one-parity-spec.md §1).
 *
 *   node scripts/sync-app-ui.mjs           copy the allow-list from the app repo, rewrite MANIFEST.json
 *   node scripts/sync-app-ui.mjs --verify  fail if a vendored file was edited by hand, or (when the
 *                                          app source sits next to the website) if the app changed
 *
 * Files are copied byte-for-byte. Anything the app reads from its store, server or
 * other screens is provided by the scripted stubs in src/app-ui/stubs/, never edited here.
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const WEBSITE = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const APP = resolve(WEBSITE, "..");
const VENDOR = join(WEBSITE, "src/app-ui/vendor");
const MANIFEST = join(VENDOR, "MANIFEST.json");

/** Paths relative to the app repo root. Keep in step with the spec's allow-list. */
export const ALLOW_LIST = [
  // Buddies
  "src/components/BuddyAvatar.tsx",
  "src/components/BuddyAvatar.css",
  "src/components/Avatar.tsx",
  "src/components/BuddyIcons.tsx",
  "src/lib/mascot.ts",
  "src/lib/buddyMotion.ts",
  "src/lib/windowVisibility.ts",
  // Chat chrome
  "src/components/ReferencePill.tsx",
  "src/components/ProjectFileIcon.tsx",
  "src/components/FileLinkNotice.tsx",
  "src/components/ActivityGroupPill.tsx",
  "src/components/TranscriptChrome.tsx",
  "src/lib/activitySummary.ts",
  "src/lib/useActivityDisplay.ts",
  "src/lib/useTranscriptWindow.ts",
  "src/lib/chatScrollState.ts",
  "src/lib/pathMentions.ts",
  "src/lib/mobilePreviewUrl.ts",
  "src/lib/cn.ts",
  // Control
  "src/components/PermissionModeChip.tsx",
  "src/components/OptionCard.tsx",
  "src/components/Switch.tsx",
  "src/components/ThinkingChip.tsx",
  "src/lib/thinking.ts",
  "src/components/HeaderMoreMenu.tsx",
  // Studio Preview: comments, annotations, size menu
  "src/components/preview-comments/CommentsDrawer.tsx",
  "src/components/preview-comments/CommentPopover.tsx",
  "src/components/preview-comments/PreviewBottomToolbar.tsx",
  "src/components/preview-comments/AnnotationOverlayLayer.tsx",
  "src/components/PreviewSizeMenu.tsx",
  "src/lib/previewSizes.ts",
  "src/lib/previewAnnotations.ts",
  "src/lib/previewAnnotationsDom.ts",
  "src/lib/previewCommentsStore.ts",
  "src/lib/shortcuts.ts",
  "src/lib/platform.ts",
  "server/preview-comments-model.ts",
  "server/prompt-types.ts",
  // Onboarding: team review grid
  "src/components/TeamBuilderParts.tsx",
  "src/components/Onboarding.css",
  "src/lib/onboardingCopy.ts",
  "src/lib/workspaceOnboarding.ts",
  "server/onboarding-proposal.ts",
  // Goals panel (runs unmodified against the scripted goals API in stubs/)
  "src/components/GoalsPanel.tsx",
  "src/components/LiveBuddyAvatar.tsx",
  "src/components/RoomActivityPanel.tsx",
  "src/components/ResizeHandle.tsx",
  "src/lib/usePanelResize.ts",
  "src/lib/panelLayout.ts",
  "src/lib/layoutTokens.ts",
  "src/lib/roomActivity.ts",
  "src/lib/goals.ts",
  "server/goals.ts",
  // Shared server types the components import
  "server/permission-types.ts",
  "server/activity-commands.ts",
  "server/contracts.ts",
  "server/usage-types.ts",
  "server/previewFormats.ts",
];

/**
 * Rules taken from the app's src/styles.css, by marker (start inclusive, end exclusive).
 * Written to vendor/src/styles.app.css. The site locks the dark theme, so
 * `@media (prefers-color-scheme: light)` blocks are dropped (spec §0 rule 4).
 */
export const STYLE_SOURCE = "src/styles.css";
export const STYLE_REGIONS = [
  { name: "theme tokens", start: "@theme {", end: "\n}\n", includeEnd: true },
  { name: "preview annotations", start: "@keyframes gbs-annotation-pulse", end: "/* Keep the full-bleed welcome" },
  { name: "motion keyframes", start: "@keyframes panel-in", end: "/* SupaMaus vector motion" },
  { name: "chat markdown (base)", start: "/* ── Obsidian-style documents", end: ".markdown-reading .callout {" },
  { name: "chat markdown (chat scale)", start: "/* Chat bubbles share the Obsidian", end: ".markdown-reading .md-image {" },
  { name: "chat layout + reference pills", start: "/* Chat layout follows", end: "/* Narrow/tight chat image bounds" },
  { name: "composer pills", start: "/* Inline clickable tagged pills", end: "/* ── Word editor" },
];
export const STYLE_OUT = "src/styles.app.css";

function dropLightBlocks(css) {
  const marker = "@media (prefers-color-scheme: light)";
  let out = "";
  let i = 0;
  for (;;) {
    const at = css.indexOf(marker, i);
    if (at === -1) return out + css.slice(i);
    out += css.slice(i, at);
    let depth = 0;
    let j = css.indexOf("{", at);
    for (; j < css.length; j++) {
      if (css[j] === "{") depth++;
      else if (css[j] === "}" && --depth === 0) break;
    }
    i = j + 1;
    while (css[i] === "\n") i++;
  }
}

function extractStyles(source) {
  const parts = STYLE_REGIONS.map((r) => {
    const start = source.indexOf(r.start);
    if (start === -1) fail(`styles: start marker not found for "${r.name}": ${r.start}`);
    const endAt = source.indexOf(r.end, start + r.start.length);
    if (endAt === -1) fail(`styles: end marker not found for "${r.name}": ${r.end}`);
    const chunk = source.slice(start, r.includeEnd ? endAt + r.end.length : endAt);
    return `/* ── ${r.name} (from ${STYLE_SOURCE}) ── */\n${dropLightBlocks(chunk).trim()}\n`;
  });
  return `/* Generated by scripts/sync-app-ui.mjs from the app's ${STYLE_SOURCE}. Do not edit. */\n\n${parts.join("\n")}`;
}

const sha256 = (buf) => createHash("sha256").update(buf).digest("hex");
const verify = process.argv.includes("--verify");
const appAvailable = existsSync(join(APP, "src/components/BuddyAvatar.tsx"));

function fail(msg) {
  console.error(`sync-app-ui: ${msg}`);
  process.exit(1);
}

if (verify) {
  if (!existsSync(MANIFEST)) fail("MANIFEST.json is missing. Run `npm run sync:app-ui` from the app repo.");
  const manifest = JSON.parse(readFileSync(MANIFEST, "utf8"));
  const problems = [];
  for (const entry of manifest.files) {
    const vendored = join(VENDOR, entry.path);
    if (!existsSync(vendored)) { problems.push(`missing vendored ${entry.path}`); continue; }
    if (sha256(readFileSync(vendored)) !== entry.sha256) problems.push(`${entry.path} was edited by hand`);
    if (appAvailable) {
      const src = join(APP, entry.path);
      if (!existsSync(src)) problems.push(`${entry.path} no longer exists in the app`);
      else if (sha256(readFileSync(src)) !== entry.sha256) problems.push(`${entry.path} changed in the app — re-run the sync`);
    }
  }
  if (manifest.styles) {
    const out = join(VENDOR, STYLE_OUT);
    if (!existsSync(out) || sha256(readFileSync(out)) !== manifest.styles.sha256) problems.push(`${STYLE_OUT} was edited by hand`);
    if (appAvailable && sha256(readFileSync(join(APP, STYLE_SOURCE))) !== manifest.styles.sourceSha256) {
      problems.push(`${STYLE_SOURCE} changed in the app — re-run the sync`);
    }
  } else problems.push("MANIFEST.json has no styles entry");
  const listed = new Set(manifest.files.map((f) => f.path));
  for (const p of ALLOW_LIST) if (!listed.has(p)) problems.push(`${p} is allow-listed but not vendored`);
  if (problems.length) fail(`\n  - ${problems.join("\n  - ")}`);
  console.log(`sync-app-ui: ${manifest.files.length} vendored files match${appAvailable ? " the app source" : " the manifest (app source not present)"}.`);
  process.exit(0);
}

if (!appAvailable) fail(`app source not found at ${APP}. Run this from the Gérer Build Studio repo.`);
const missing = ALLOW_LIST.filter((p) => !existsSync(join(APP, p)));
if (missing.length) fail(`allow-listed files missing from the app:\n  - ${missing.join("\n  - ")}`);

rmSync(join(VENDOR, "src"), { recursive: true, force: true });
rmSync(join(VENDOR, "server"), { recursive: true, force: true });
const files = ALLOW_LIST.map((p) => {
  const buf = readFileSync(join(APP, p));
  const out = join(VENDOR, p);
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, buf);
  return { path: p, sha256: sha256(buf), bytes: buf.length };
});
const styleSource = readFileSync(join(APP, STYLE_SOURCE));
const styleOut = Buffer.from(extractStyles(styleSource.toString("utf8")));
writeFileSync(join(VENDOR, STYLE_OUT), styleOut);
const styles = {
  path: STYLE_OUT,
  source: STYLE_SOURCE,
  sourceSha256: sha256(styleSource),
  regions: STYLE_REGIONS.map((r) => r.name),
  sha256: sha256(styleOut),
};
writeFileSync(
  MANIFEST,
  JSON.stringify(
    {
      note: "Byte-for-byte copies of Gérer Build Studio app files. Do not edit; re-run scripts/sync-app-ui.mjs.",
      files,
      styles,
    },
    null,
    2,
  ) + "\n",
);
console.log(`sync-app-ui: vendored ${files.length} files into src/app-ui/vendor.`);

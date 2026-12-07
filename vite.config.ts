import { existsSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

const APP_UI = resolve(__dirname, "src/app-ui");
const VENDOR = join(APP_UI, "vendor");
const STUBS = join(APP_UI, "stubs");
const EXTENSIONS = ["", ".ts", ".tsx", ".js", ".css", "/index.ts", "/index.tsx"];

function findFile(base: string): string | null {
  for (const ext of EXTENSIONS) {
    const candidate = base + ext;
    if (existsSync(candidate) && statSync(candidate).isFile()) return candidate;
  }
  return null;
}

/** The site locks the app's dark theme (spec §0 rule 4): drop light-scheme blocks from vendored CSS. */
function dropLightSchemeBlocks(css: string): string {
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
  }
}

/**
 * Resolves the vendored app components' imports the way the app does, with the
 * scripted stubs layered on top: `@/x` and relative imports inside the vendored
 * tree look in `stubs/` first, then `vendor/` (mirrors tsconfig paths + rootDirs).
 */
function appUiOverlay(): Plugin {
  return {
    name: "gbs-app-ui-overlay",
    enforce: "pre",
    resolveId(source, importer) {
      let logical: string | null = null;
      if (source.startsWith("@/")) {
        logical = join("src", source.slice(2));
      } else if (importer && source.startsWith(".")) {
        const importerPath = importer.split("?")[0];
        const root = importerPath.startsWith(VENDOR + "/") ? VENDOR : importerPath.startsWith(STUBS + "/") ? STUBS : null;
        if (!root) return null;
        logical = relative(root, resolve(dirname(importerPath), source));
      }
      if (!logical) return null;
      return findFile(join(STUBS, logical)) ?? findFile(join(VENDOR, logical));
    },
    transform(code, id) {
      const path = id.split("?")[0];
      if (path.startsWith(VENDOR + "/") && path.endsWith(".css")) return { code: dropLightSchemeBlocks(code), map: null };
      return null;
    },
  };
}

export default defineConfig({
  plugins: [appUiOverlay(), tailwindcss(), react()],
  server: {
    port: 4173,
    strictPort: false,
  },
});

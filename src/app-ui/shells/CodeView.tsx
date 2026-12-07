/**
 * Shell of the app's source view: EditorHost header (src/components/preview-editors/
 * EditorHost.tsx:982) + CodeView (CodeView.tsx:173) — the same CodeMirror 6
 * component, theme and basicSetup as the app. Lazy-loaded; read-only content is
 * the real demo page source, editing stays local to the visitor's browser.
 */
import { useMemo, useState } from "react";
import CodeMirror from "@uiw/react-codemirror";
import { EditorView } from "@codemirror/view";
import type { Extension } from "@codemirror/state";
import { html } from "@codemirror/lang-html";
import { css } from "@codemirror/lang-css";
import { Check, Eye, Pencil, WrapText } from "lucide-react";
import { cn } from "@/lib/cn";
import indexHtml from "../../../public/showcase/northstar/index.html?raw";
import stylesCss from "../../../public/showcase/northstar/styles.css?raw";

export default function CodeView({ file }: { file: "index.html" | "styles.css" }) {
  const isHtml = file === "index.html";
  const [editable, setEditable] = useState(true);
  const [wrap, setWrap] = useState(true);
  const [value, setValue] = useState(isHtml ? indexHtml : stylesCss);
  const extensions = useMemo(() => {
    const list: Extension[] = [isHtml ? html() : css()];
    if (wrap) list.push(EditorView.lineWrapping);
    return list;
  }, [isHtml, wrap]);

  return (
    <div className="relative flex h-full w-full flex-col bg-panel outline-none">
      <div className="flex h-9 shrink-0 items-center justify-between gap-2 border-b border-hairline/40 px-3 text-[12px] text-ink-secondary">
        <div className="flex min-w-0 items-center gap-2">
          <span className="truncate font-medium text-ink">{file}</span>
          <span className="inline-flex items-center gap-1 text-[11px]" aria-live="polite">
            <Check className="h-3 w-3 text-success" />
            <span>Saved</span>
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <button type="button" disabled className="h-6 rounded-md bg-accent px-2.5 text-[11.5px] font-medium text-white transition-colors hover:brightness-110 disabled:opacity-40">
            Save
          </button>
        </div>
      </div>
      <div className="flex min-h-0 w-full flex-1 flex-col bg-panel">
        <div className="flex h-8 shrink-0 items-center justify-between gap-2 border-b border-hairline/40 bg-raised/40 px-3 text-[11.5px] text-ink-secondary">
          <div className="flex min-w-0 items-center gap-2">
            <span className="rounded bg-inset px-1.5 py-0.5 font-mono text-[10.5px] uppercase text-ink">{isHtml ? "html" : "css"}</span>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => setEditable((v) => !v)}
              aria-pressed={editable}
              className={cn(
                "inline-flex h-6 items-center gap-1 rounded-md border px-2 text-[11px] font-medium transition-colors",
                editable ? "border-accent/50 bg-accent/15 text-accent" : "border-hairline/60 bg-inset text-ink hover:bg-raised-hover",
              )}
            >
              {editable ? <Eye className="h-3 w-3" /> : <Pencil className="h-3 w-3" />}
              <span>{editable ? "Editing" : "Read-only"}</span>
            </button>
            <button
              type="button"
              onClick={() => setWrap((v) => !v)}
              aria-pressed={wrap}
              title="Toggle word wrap"
              className={cn(
                "inline-flex h-6 items-center gap-1 rounded-md border px-2 text-[11px] transition-colors",
                wrap ? "border-accent/40 bg-accent/10 text-ink" : "border-hairline/60 bg-inset text-ink-secondary hover:text-ink",
              )}
            >
              <WrapText className="h-3 w-3" />
              <span>Wrap</span>
            </button>
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-auto text-[12.5px]">
          <CodeMirror
            value={value}
            height="100%"
            theme="dark"
            editable={editable}
            extensions={extensions}
            basicSetup={{
              lineNumbers: true,
              foldGutter: true,
              searchKeymap: true,
              highlightActiveLine: editable,
              highlightActiveLineGutter: editable,
              syntaxHighlighting: true,
            }}
            onChange={setValue}
            className="h-full"
          />
        </div>
      </div>
    </div>
  );
}

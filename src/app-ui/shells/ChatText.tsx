/**
 * Shell for the app's ChatMarkdown.tsx (bot bubbles) and ProjectMentionText.tsx
 * (user bubbles, bulletin). Covers the markdown the scripted transcript uses
 * (paragraphs, "- " lists, **bold**, `code`, [file](file)) and renders mentions
 * with the vendored ReferencePill, the same way the app does.
 */
import { Fragment, type ReactNode } from "react";
import { ReferencePill } from "@/components/ReferencePill";
import { commentReferenceMatches } from "../vendor/server/preview-comments-model";
import { BOTS, PROJECT } from "../data/northstar";

const MENTION_RE = /(@[A-Za-z][\w]*|#[a-z0-9][\w-]*)/g;

/** @Buddy and #project pills inside plain text (ProjectMentionText.tsx). */
export function MentionText({ text }: { text: string }) {
  // Comment references and `./file` references become pills first (composer handoff from Preview).
  const refs = commentReferenceMatches(text);
  if (refs.length || /`\.\/[^`]+`/.test(text)) {
    const out: ReactNode[] = [];
    let last = 0;
    const pushRest = (chunk: string) => {
      chunk.split(/(`\.\/[^`]+`)/).forEach((piece, i) => {
        if (/^`\.\/[^`]+`$/.test(piece)) {
          const rawPath = piece.slice(1, -1);
          out.push(<ReferencePill key={`f${out.length}-${i}`} kind="file" rawPath={rawPath} cleanPath={rawPath.slice(2)} project={PROJECT} />);
        } else if (piece) out.push(<PlainMentions key={`t${out.length}-${i}`} text={piece} />);
      });
    };
    for (const ref of refs) {
      pushRest(text.slice(last, ref.start));
      out.push(<ReferencePill key={`c${ref.start}`} kind="comment" label={ref.label} ids={ref.ids} filePath="index.html" projectId={PROJECT.id} />);
      last = ref.end;
    }
    pushRest(text.slice(last));
    return <>{out}</>;
  }
  return <PlainMentions text={text} />;
}

function PlainMentions({ text }: { text: string }) {
  const parts = text.split(MENTION_RE);
  return (
    <>
      {parts.map((part, i) => {
        if (part.startsWith("@")) {
          const bot = BOTS.find((b) => b.name.toLowerCase() === part.slice(1).toLowerCase());
          if (bot) return <ReferencePill key={i} kind="bot" bot={bot} titleOverride={`Open ${bot.name}`} />;
        }
        if (part === `#${PROJECT.mention}`) {
          return <ReferencePill key={i} kind="project" project={PROJECT} titleOverride={`Open ${PROJECT.path}`} />;
        }
        return <Fragment key={i}>{part}</Fragment>;
      })}
    </>
  );
}

/** Inline markdown: **bold**, `code`, [label](file) — then mentions in the remaining text. */
function Inline({ text }: { text: string }) {
  const out: ReactNode[] = [];
  const re = /(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\([^)]+\))/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let k = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(<MentionText key={k++} text={text.slice(last, m.index)} />);
    const tok = m[0];
    if (tok.startsWith("**")) out.push(<strong key={k++}>{tok.slice(2, -2)}</strong>);
    else if (tok.startsWith("`")) out.push(<code key={k++}>{tok.slice(1, -1)}</code>);
    else {
      const label = tok.slice(1, tok.indexOf("]"));
      out.push(
        <a key={k++} href={`#${label}`} className="internal-link file-link" onClick={(e) => e.preventDefault()}>
          {label}
        </a>,
      );
    }
    last = m.index + tok.length;
  }
  if (last < text.length) out.push(<MentionText key={k++} text={text.slice(last)} />);
  return <>{out}</>;
}

/** Bot message body: `markdown-reading is-chat` exactly like ChatMarkdown.tsx:208. */
export function ChatMarkdown({ text }: { text: string }) {
  const blocks = text.split(/\n{2,}/);
  return (
    <div className="markdown-reading is-chat min-w-0">
      {blocks.map((block, i) => {
        const lines = block.split("\n");
        if (lines.every((l) => l.startsWith("- "))) {
          return (
            <ul key={i}>
              {lines.map((l, j) => (
                <li key={j}>
                  <Inline text={l.slice(2)} />
                </li>
              ))}
            </ul>
          );
        }
        return (
          <p key={i}>
            <Inline text={block} />
          </p>
        );
      })}
    </div>
  );
}

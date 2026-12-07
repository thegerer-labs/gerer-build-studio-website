import { useId, useState } from "react";
import { Check, ChevronDown, Loader2, X } from "lucide-react";
import { cn } from "@/lib/cn";
import {
  inspectableActivityItems,
  isExpandableActivityGroup,
  type ActivityGroupItem,
} from "@/lib/activitySummary";

const failureText = "text-danger [@media(prefers-color-scheme:light)]:text-[#b51e35]";

function StatusIcon({ ok, size = 13 }: { ok?: boolean; size?: number }) {
  if (ok === undefined) return <Loader2 size={size} role="img" aria-label="In progress" className="shrink-0 animate-spin" />;
  if (ok === false) return <X size={size} role="img" aria-label="Failed" className={cn("shrink-0", failureText)} />;
  return <Check size={size} role="img" aria-label="Completed" className="shrink-0 text-success" />;
}

/** Plain-mode activity pill with optional expandable raw tool details. */
export function ActivityGroupPill({ group }: { group: ActivityGroupItem }) {
  const [expanded, setExpanded] = useState(false);
  const detailsId = useId();
  const inspectable = inspectableActivityItems(group);
  const expandable = isExpandableActivityGroup(group);
  const failed = group.ok === false;
  const count = inspectable.length;

  const pillClasses = cn(
    "chat-tool flex max-w-full min-w-0 items-center gap-2 rounded-full border border-hairline/40 bg-panel px-3 py-1.5 text-[13px] font-sans",
    failed ? cn("border-danger/35", failureText) : "text-ink-secondary",
    expandable &&
      "cursor-pointer transition-colors hover:bg-raised hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60",
  );

  if (!expandable) {
    return (
      <div className="flex justify-start">
        <div className={pillClasses} title={group.label}>
          <StatusIcon ok={group.ok} />
          <span className="min-w-0 max-w-[480px] truncate">{group.label}</span>
        </div>
      </div>
    );
  }

  return (
    <div className="flex max-w-full min-w-0 flex-col items-start gap-1.5">
      <button
        type="button"
        aria-expanded={expanded}
        aria-controls={detailsId}
        onClick={() => setExpanded((open) => !open)}
        className={pillClasses}
        title={expanded ? `Hide ${count} step${count === 1 ? "" : "s"}` : `Show ${count} underlying step${count === 1 ? "" : "s"}`}
      >
        <StatusIcon ok={group.ok} />
        <span className="min-w-0 max-w-[480px] truncate">{group.label}</span>
        {count > 1 && (
          <span className="shrink-0 text-[11px] tabular-nums opacity-70">{count}</span>
        )}
        <ChevronDown
          size={13}
          className={cn("shrink-0 opacity-70 transition-transform", expanded && "rotate-180")}
        />
      </button>
      {expanded && (
        <ul
          id={detailsId}
          aria-label={`${group.label} details`}
          className="chat-tool-details flex max-w-full min-w-0 flex-col gap-1 rounded-xl border border-hairline/40 bg-panel/80 px-3 py-2 text-[12px]"
        >
          {inspectable.map((item) => {
            const rawName = item.tool?.name ?? "tool";
            const target = item.tool?.display?.target;
            const showTarget = Boolean(target && !rawName.toLowerCase().includes(target.toLowerCase()));
            const itemFailed = item.tool?.ok === false;
            return (
              <li
                key={item.id}
                className={cn(
                  "flex max-w-full min-w-0 items-center gap-2",
                  itemFailed ? failureText : "text-ink-secondary",
                )}
              >
                <StatusIcon ok={item.tool?.ok} size={12} />
                <span className="min-w-0 flex-1 break-all font-mono leading-snug" title={rawName}>
                  {rawName}
                  {showTarget && <span className="ml-1.5 font-sans opacity-75">· {target}</span>}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

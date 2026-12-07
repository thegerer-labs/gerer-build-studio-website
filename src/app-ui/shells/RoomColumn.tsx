/**
 * Shell of the app's room column (src/components/GroupView.tsx:188 — header :616,
 * bulletin :844, transcript :70/:897, thinking :953, streaming :178) and Composer
 * (src/components/Composer.tsx:868, ComposerPillInput.tsx:410). Class strings are
 * copied from the source. Pills, activity pills, chips and the approval card are
 * the vendored app components.
 */
import { useLayoutEffect, useMemo, useRef, type ReactNode } from "react";
import { AlarmClock, ArrowUp, ClipboardList, Clock, Paperclip, Pin, Settings2, Smartphone, Target } from "lucide-react";
import { ActivityGroupPill } from "@/components/ActivityGroupPill";
import { MausAvatar } from "@/components/Avatar";
import { HeaderMoreMenu } from "@/components/HeaderMoreMenu";
import { OptionCard } from "@/components/OptionCard";
import { PermissionModeChip } from "@/components/PermissionModeChip";
import { ThinkingChip } from "@/components/ThinkingChip";
import { DaySeparator } from "@/components/TranscriptChrome";
import { collapseActivities } from "@/lib/activitySummary";
import { cn } from "@/lib/cn";
import type { GoalSummary } from "@/lib/goals";
import type { MausState } from "@/lib/mascot";
import type { Bot, Group, Message } from "@/state/store";
import type { PermissionModeConfig } from "../vendor/server/permission-types";
import { INSTANCES, ROOM_THINKING_SELECTION } from "../data/northstar";
import { ChatMarkdown, MentionText } from "./ChatText";
import { INERT } from "./inert";

const formatTime = (ts: number) => new Date(ts).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

function ClusterLabel({ bot }: { bot: Bot }) {
  return (
    <div className="mt-1 flex items-center gap-1.5 pl-0.5">
      <MausAvatar color={bot.color} state="happy" size={16} motion="none" motionKey={0} />
      <span className="text-[11px] font-medium text-ink-secondary">{bot.name}</span>
    </div>
  );
}

function Transcript({ group, messages, members }: { group: Group; messages: Message[]; members: Bot[] }) {
  const memberOf = (id?: string) => members.find((b) => b.id === id);
  const items = useMemo(() => collapseActivities(messages, "plain"), [messages]);
  return (
    <>
      {items.map((item, i) => {
        const prev = items[i - 1];
        const itemAt = item.kind === "activity-group" ? item.at : item.message.at;
        const prevAt = prev ? (prev.kind === "activity-group" ? prev.at : prev.message.at) : undefined;
        const newDay = prevAt === undefined || new Date(prevAt).toDateString() !== new Date(itemAt).toDateString();
        const itemRole = item.kind === "activity-group" ? "bot" : item.message.role;
        const prevRole = prev ? (prev.kind === "activity-group" ? "bot" : prev.message.role) : undefined;
        const itemFrom = item.kind === "activity-group" ? item.from : item.message.from;
        const prevFromBotId = prev ? (prev.kind === "activity-group" ? prev.from?.botId : prev.message.from?.botId) : undefined;
        const user = itemRole === "user";
        const newCluster = !prev || prevRole !== itemRole || prevFromBotId !== itemFrom?.botId || newDay;

        if (item.kind === "activity-group") {
          const b = memberOf(itemFrom?.botId);
          return (
            <div key={item.id} className="contents">
              {newDay && <DaySeparator at={item.at} />}
              {b && newCluster && <ClusterLabel bot={b} />}
              <div className="animate-msg-in">
                <ActivityGroupPill group={item} />
              </div>
            </div>
          );
        }

        const m = item.message;
        const row =
          m.kind === "text" && m.text ? (
            <div className={cn("group flex w-full flex-col", user ? "items-end" : "items-start")}>
              <div className={cn("chat-message-line flex w-full items-end gap-1.5", user ? "justify-end" : "justify-start")}>
                <div
                  className={cn(
                    "chat-bubble min-w-0 max-w-[70%] rounded-2xl px-4 py-2.5 text-[15px] leading-relaxed",
                    user ? "chat-user-bubble whitespace-pre-wrap bg-bubble-user text-ink" : "bg-card text-ink",
                  )}
                  title={new Date(m.at).toLocaleString()}
                >
                  {user ? <MentionText text={m.text} /> : <ChatMarkdown text={m.text} />}
                </div>
                <span className="chat-message-time self-end pb-1 text-[11px] tabular-nums text-ink-secondary/70 opacity-0 transition-opacity group-hover:opacity-100">
                  {formatTime(m.at)}
                </span>
              </div>
            </div>
          ) : m.kind === "options" && m.card && m.from ? (
            <OptionCard botId={m.from.botId} threadId={group.threadId} message={m} />
          ) : null;
        if (!row) return null;
        const sender = memberOf(m.from?.botId);
        return (
          <div key={m.id} className="contents">
            {newDay && <DaySeparator at={m.at} />}
            {!user && sender && newCluster && <ClusterLabel bot={sender} />}
            <div className="w-full animate-msg-in" data-message-id={m.id}>
              {row}
            </div>
          </div>
        );
      })}
    </>
  );
}

export type RoomColumnProps = {
  group: Group;
  members: Bot[];
  messages: Message[];
  /** A member is thinking (dots) or streaming (text + caret). */
  speaker?: { bot: Bot; streaming?: string } | null;
  /** Per-member header avatar state. */
  memberStates?: Record<string, MausState>;
  layout?: "standard" | "narrow" | "tight";
  /** Header collapse as in capture 01 (secondary actions in the ••• menu). */
  collapsedHeader?: boolean;
  goalSummary: GoalSummary;
  goalsOpen?: boolean;
  previewOpen?: boolean;
  onPermissionChange?: (next: PermissionModeConfig) => void;
  /** Text typed in the composer (the composer is static markup — no editor). */
  composerText?: string;
  showHeader?: boolean;
  showComposer?: boolean;
  /** Header controls shown but not operable (scaled frames, where their popovers can't line up). */
  headerInert?: boolean;
  /** Extra node inside the transcript, after the messages. */
  footer?: ReactNode;
  className?: string;
};

export function RoomColumn({
  group,
  members,
  messages,
  speaker,
  memberStates = {},
  layout = "standard",
  collapsedHeader = true,
  goalSummary,
  goalsOpen = false,
  previewOpen = false,
  onPermissionChange,
  composerText = "",
  showHeader = true,
  showComposer = true,
  headerInert = false,
  footer,
  className,
}: RoomColumnProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const needsAttention = goalSummary.needsInput > 0 || goalSummary.proposed > 0;
  const tight = layout === "tight";

  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  });

  const hasContent = composerText.length > 0;

  return (
    <main className={cn("relative flex h-full min-w-0 flex-1 bg-app overflow-hidden", className)}>
      <section data-chat-layout={layout} className="relative flex h-full min-w-0 flex-1 flex-col overflow-hidden">
        {showHeader && (
          <div className="flex shrink-0 items-center justify-between gap-2 px-3.5 min-[1600px]:px-5 border-b border-transparent min-w-0 max-w-full h-[60px]">
            <div className="flex min-w-0 shrink items-center gap-2">
              <span className="max-w-[10rem] truncate text-[15px] font-semibold text-ink">{group.name}</span>
              {collapsedHeader && members.length > 2 ? (
                <div className="flex items-center -space-x-1.5 pr-1 shrink-0">
                  {members.slice(0, 2).map((b) => (
                    <span key={b.id} title={`${b.name}${group.busyBotId === b.id ? " — working…" : ""}`}>
                      <MausAvatar color={b.color} state={memberStates[b.id] ?? "idle"} size={24} />
                    </span>
                  ))}
                  <span className="flex h-6 items-center justify-center rounded-full bg-raised px-1.5 text-[10px] font-medium text-ink-secondary border border-hairline/60">
                    +{members.length - 2}
                  </span>
                </div>
              ) : (
                <div className="flex items-center gap-1.5 shrink-0">
                  {members.map((b) => (
                    <span key={b.id} title={`${b.name}${group.busyBotId === b.id ? " — working…" : ""}`}>
                      <MausAvatar color={b.color} state={memberStates[b.id] ?? "idle"} size={24} />
                    </span>
                  ))}
                </div>
              )}
            </div>
            <div className="flex shrink-0 items-center gap-1.5" inert={headerInert || undefined}>
              {!collapsedHeader && (
                <>
                  <button type="button" {...INERT} aria-label="Room settings" className="rounded-lg p-1.5 text-ink-secondary hover:bg-raised">
                    <Settings2 size={16} />
                  </button>
                  <button type="button" {...INERT} aria-label="Schedule run…" className="rounded-lg p-1.5 text-ink-secondary hover:bg-raised">
                    <AlarmClock size={16} />
                  </button>
                </>
              )}
              <div className="flex shrink-0 items-center gap-2">
                <PermissionModeChip
                  mode={group.permissionMode}
                  defaultMode="ask"
                  contextLabel="This room"
                  compact={collapsedHeader}
                  onChange={(next) => onPermissionChange?.(next)}
                  onOpenSettings={() => {}}
                />
                <ThinkingChip instances={INSTANCES} selection={ROOM_THINKING_SELECTION} disabled={Boolean(group.busyBotId)} onChange={() => {}} />
              </div>
              {(!collapsedHeader || needsAttention) && (
                <button
                  type="button"
                  {...INERT}
                  aria-label="Goals"
                  aria-pressed={goalsOpen}
                  className={cn(
                    "relative flex shrink-0 items-center gap-1.5 rounded-lg px-2 py-1.5 text-[12px] transition-colors",
                    goalsOpen
                      ? "bg-raised text-ink"
                      : goalSummary.needsInput > 0
                        ? "border border-warning/40 bg-warning/10 text-ink hover:bg-warning/15"
                        : goalSummary.proposed > 0
                          ? "border border-accent/35 bg-accent/10 text-ink hover:bg-accent/15"
                          : "text-ink-secondary hover:bg-raised/60 hover:text-ink",
                  )}
                >
                  <Target size={14} aria-hidden="true" />
                  {collapsedHeader ? (
                    <span className="font-semibold tabular-nums">{goalSummary.needsInput > 0 ? goalSummary.needsInput : goalSummary.proposed}</span>
                  ) : (
                    <>
                      <span className="tabular-nums">
                        {goalSummary.done}/{goalSummary.total}
                      </span>
                      {goalSummary.proposed > 0 && (
                        <span className="rounded-full bg-accent/20 px-1.5 py-0.5 text-[10px] font-semibold text-accent tabular-nums">
                          {goalSummary.proposed} to approve
                        </span>
                      )}
                    </>
                  )}
                </button>
              )}
              {collapsedHeader && (
                <HeaderMoreMenu
                  items={[
                    { id: "settings", label: "Room settings…", icon: <Settings2 size={14} />, onClick: () => {} },
                    { id: "schedule", label: "Schedule run…", icon: <AlarmClock size={14} />, onClick: () => {} },
                  ]}
                />
              )}
              <button
                type="button"
                {...INERT}
                aria-label={previewOpen ? "Hide mobile preview" : "Show mobile preview"}
                aria-pressed={previewOpen}
                className={cn(
                  "relative flex shrink-0 items-center gap-1.5 rounded-lg px-2 py-1.5 text-[12px]",
                  previewOpen ? "bg-raised text-ink" : "text-ink-secondary hover:bg-raised/60 hover:text-ink",
                )}
              >
                <Smartphone size={14} />
              </button>
              <button
                type="button"
                {...INERT}
                aria-label="Show tasks"
                aria-pressed={false}
                className="relative flex shrink-0 items-center gap-1.5 rounded-lg px-2 py-1.5 text-[12px] text-ink-secondary hover:bg-raised/60 hover:text-ink"
              >
                <ClipboardList size={14} />
              </button>
            </div>
          </div>
        )}

        {showHeader && (
          <div className="chat-inset mx-auto w-full max-w-[900px] px-5">
            <div className="mb-1 flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left" title="Room bulletin — shared instructions for every Buddy here">
              <Pin size={12} className="shrink-0 text-ink-secondary" />
              <span className="truncate text-[12.5px] text-ink-secondary">
                <MentionText text={group.bulletin.split("\n")[0]} />
              </span>
            </div>
          </div>
        )}

        <div className="relative flex min-h-0 flex-1 flex-col">
          <div ref={scrollRef} className="chat-scroll min-w-0 flex-1 overflow-y-auto px-5 [overflow-anchor:none]">
            <div
              className="chat-transcript mx-auto flex max-w-[900px] flex-col gap-3 pb-4"
              role="log"
              aria-live="off"
              aria-label={`Room ${group.name}`}
            >
              <Transcript group={group} messages={messages} members={members} />
              {speaker && !speaker.streaming && (
                <>
                  <ClusterLabel bot={speaker.bot} />
                  <div className="flex justify-start">
                    <div className="chat-bubble flex items-center gap-1.5 rounded-2xl bg-raised px-4 py-3">
                      <span className="size-1.5 animate-bounce rounded-full bg-ink-secondary [animation-delay:0ms]" />
                      <span className="size-1.5 animate-bounce rounded-full bg-ink-secondary [animation-delay:150ms]" />
                      <span className="size-1.5 animate-bounce rounded-full bg-ink-secondary [animation-delay:300ms]" />
                    </div>
                  </div>
                </>
              )}
              {speaker?.streaming && (
                <>
                  <ClusterLabel bot={speaker.bot} />
                  <div className="flex w-full justify-start">
                    <div className="chat-bubble min-w-0 max-w-[70%] rounded-2xl bg-card px-4 py-2.5 text-[15px] leading-relaxed text-ink">
                      <ChatMarkdown text={speaker.streaming} />
                      <span className="animate-caret ml-0.5 inline-block h-[14px] w-[2px] bg-ink align-middle" />
                    </div>
                  </div>
                </>
              )}
              {footer}
            </div>
          </div>
        </div>

        {showComposer && (
          <div className="chat-composer px-5 pb-5 pt-2">
            <div className="mx-auto max-w-[900px]">
              <div className="chat-composer-pill border bg-raised/60 transition-[border-radius,border-color,background-color] duration-150 grid grid-cols-[auto_minmax(0,1fr)_auto] items-end gap-x-2 rounded-3xl py-2 pl-2 pr-2 chat-composer-border border-hairline/40">
                <button
                  type="button"
                  {...INERT}
                  aria-label="Attach images or files"
                  className="chat-composer-action flex size-8 shrink-0 items-center justify-center rounded-full text-ink-secondary transition-colors hover:bg-raised hover:text-ink col-start-1 row-start-1"
                >
                  <Paperclip size={18} />
                </button>
                <div className="relative min-w-0 flex-1 self-center col-start-2 row-start-1">
                  {!hasContent && (
                    <div
                      aria-hidden="true"
                      className="chat-composer-placeholder pointer-events-none absolute inset-0 flex items-center truncate py-1 text-[15px] leading-6 text-ink-secondary select-none"
                    >
                      {tight ? "Message…" : `Message ${group.name} — @ for Buddies, # for projects`}
                    </div>
                  )}
                  <div className="chat-composer-input max-h-40 w-full overflow-y-auto py-1 text-[15px] leading-6 text-ink" aria-label={`Message ${group.name}`}>
                    <div className="chat-composer-editor">
                      {hasContent ? <MentionText text={composerText} /> : <br />}
                    </div>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1.5 justify-self-end col-start-3 row-start-1">
                  {hasContent && (
                    <button type="button" {...INERT} aria-label="Send later…" className="chat-composer-action flex shrink-0 items-center justify-center rounded-full p-2 text-ink-secondary hover:bg-raised disabled:opacity-40">
                      <Clock size={16} />
                    </button>
                  )}
                  {hasContent && (
                    <button type="button" {...INERT} aria-label="Send message" className="chat-composer-action flex size-8 shrink-0 items-center justify-center rounded-full text-white bg-accent hover:brightness-110">
                      <ArrowUp size={17} />
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </section>
    </main>
  );
}

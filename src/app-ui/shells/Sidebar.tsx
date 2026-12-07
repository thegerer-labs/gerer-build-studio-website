/**
 * Shell of the app's Sidebar (src/components/Sidebar.tsx:804; rows :167 and :537,
 * sections :736). Class strings are copied from the source; avatars are the
 * vendored MausAvatar / RoomAvatar / InitialsAvatar.
 */
import { AlarmClock, ChevronDown, FolderKanban, LayoutGrid, ListTodo, MonitorSmartphone, Pin, Plus, Search, Settings } from "lucide-react";
import type { ReactNode } from "react";
import { InitialsAvatar, MausAvatar } from "@/components/Avatar";
import { RoomAvatar } from "@/components/BuddyIcons";
import { cn } from "@/lib/cn";
import type { MausState } from "@/lib/mascot";
import type { Bot, Group } from "@/state/store";
import { PERSON } from "../data/northstar";
import { INERT } from "./inert";

function Section({ label, count, children }: { label: string; count: number; children: ReactNode }) {
  return (
    <section aria-label={label} className="mb-3 last:mb-0">
      <h2 className="sticky top-0 z-10 bg-panel pb-1 pt-1">
        <button
          type="button"
          {...INERT}
          className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-[11px] font-medium text-ink-secondary hover:bg-raised/40 hover:text-ink"
        >
          <ChevronDown size={12} aria-hidden="true" />
          <span className="flex-1">{label}</span>
          <span className="tabular-nums text-ink-secondary/70">{count}</span>
        </button>
      </h2>
      <div className="space-y-0.5">{children}</div>
    </section>
  );
}

const rowClass = (selected: boolean) =>
  cn(
    "group flex items-center gap-2.5 rounded-xl border text-left transition-colors min-h-[64px] w-full px-2.5 py-2",
    selected ? "border-accent/20 bg-accent/10" : "border-transparent hover:bg-raised/50",
  );

function BotRow({ bot, state = "idle", preview }: { bot: Bot; state?: MausState; preview?: string }) {
  return (
    <button type="button" {...INERT} className={rowClass(false)} title={`${bot.name} · ${bot.title}`}>
      <span className="relative shrink-0">
        <MausAvatar color={bot.color} state={state} size={40} />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-2">
          <span className="flex min-w-0 flex-1 items-baseline gap-1 overflow-hidden text-[13px]">
            {bot.pinned && <Pin size={12} className="mr-0.5 shrink-0 self-center text-ink-secondary" />}
            <span className="shrink-0 font-semibold text-ink">{bot.name}</span>
            <span className="min-w-0 truncate font-normal text-ink-secondary">· {bot.title}</span>
          </span>
        </div>
        {preview && (
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-[12px] leading-5 text-ink-secondary">{preview}</span>
          </div>
        )}
      </div>
    </button>
  );
}

export function Sidebar({
  bots,
  room,
  roomPreview,
  roomTime,
  proposedCount,
  botStates = {},
}: {
  bots: Bot[];
  room: Group;
  roomPreview: string;
  roomTime: string;
  proposedCount: number;
  botStates?: Record<string, MausState>;
}) {
  const members = room.memberIds.map((id) => bots.find((b) => b.id === id)).filter((b): b is Bot => Boolean(b));
  const pinned = bots.filter((b) => b.pinned);
  const others = bots.filter((b) => !b.pinned);
  return (
    <aside className="relative flex h-full shrink-0 flex-col border-r border-hairline/40 bg-panel" style={{ width: 320 }}>
      <div className="flex items-center pt-3.5 pb-1 px-4 justify-between">
        <div className="flex items-center gap-2">
          <span className="size-3 rounded-full bg-[#ff5f57]" />
          <span className="size-3 rounded-full bg-[#febc2e]" />
          <span className="size-3 rounded-full bg-[#28c840]" />
        </div>
        <button type="button" {...INERT} aria-label="Create" className="rounded-md p-1 text-ink-secondary hover:bg-raised hover:text-ink">
          <Plus size={20} strokeWidth={2} aria-hidden="true" />
        </button>
      </div>
      <div className="px-3 pt-2 pb-3 w-full">
        <div className="flex items-center gap-2 rounded-lg border border-hairline/40 bg-inset/50 px-3 py-2">
          <Search size={16} className="text-ink-secondary" aria-hidden="true" />
          <span className="w-full truncate text-[14px] text-ink-secondary">Search conversations</span>
        </div>
      </div>
      <div className="min-h-0 w-full flex-1 overflow-hidden px-2 pb-2" aria-label="Conversations">
        <Section label="Pinned" count={pinned.length}>
          {pinned.map((b) => (
            <BotRow key={b.id} bot={b} state={botStates[b.id] ?? "idle"} />
          ))}
        </Section>
        <Section label="Rooms" count={1}>
          <button type="button" {...INERT} className={rowClass(true)} aria-current="page" title={room.name}>
            <span className="relative shrink-0">
              <RoomAvatar group={room} members={members} />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline justify-between gap-2">
                <span className="truncate text-[13px] font-semibold text-ink">{room.name}</span>
                <span className="shrink-0 text-[10px] tabular-nums text-ink-secondary">{roomTime}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="truncate text-[12px] leading-5 text-ink-secondary">{roomPreview}</span>
                {proposedCount > 0 && (
                  <span
                    title={`${proposedCount} proposed goal${proposedCount === 1 ? "" : "s"} awaiting approval`}
                    className="inline-flex shrink-0 items-center rounded-full border border-accent/35 bg-accent/15 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-accent"
                  >
                    {proposedCount}
                  </span>
                )}
              </div>
            </div>
          </button>
        </Section>
        <Section label="Buddies" count={others.length}>
          {others.map((b) => (
            <BotRow key={b.id} bot={b} state={botStates[b.id] ?? "idle"} />
          ))}
        </Section>
      </div>
      <div className="shrink-0 border-t border-hairline/40 px-3 pb-3 pt-2 flex flex-col gap-0.5 w-full">
        <h2 className="px-3 pb-1 pt-1 text-[11px] font-medium text-ink-secondary">Workspace</h2>
        <button type="button" {...INERT} className="flex items-center gap-3 rounded-xl p-2 text-left hover:bg-raised w-full px-3 py-1.5">
          <AlarmClock size={18} className="text-ink-secondary" />
          <span className="min-w-0 flex-1 truncate text-[13px] text-ink">Schedules</span>
          <span className="rounded-full bg-raised px-2 text-[11px] text-ink-secondary">0</span>
        </button>
        <button type="button" {...INERT} className="flex items-center gap-3 rounded-xl p-2 text-left hover:bg-raised w-full px-3 py-1.5">
          <ListTodo size={18} className="text-ink-secondary" aria-hidden="true" />
          <span className="min-w-0 flex-1 truncate text-[13px] text-ink">Task Board</span>
        </button>
        <button type="button" {...INERT} className="flex items-center gap-3 rounded-xl p-2 text-left hover:bg-raised w-full px-3 py-1.5">
          <FolderKanban size={18} className="text-ink-secondary" aria-hidden="true" />
          <span className="text-[13px] text-ink">Projects</span>
        </button>
        <h2 className="mt-1 border-t border-hairline/30 px-3 pb-1 pt-2 text-[11px] font-medium text-ink-secondary">Tools</h2>
        <button type="button" {...INERT} className="flex items-center gap-3 rounded-xl p-2 text-left hover:bg-raised w-full px-3 py-1.5">
          <MonitorSmartphone size={18} className="text-ink-secondary" aria-hidden="true" />
          <span className="text-[13px] text-ink">Preview</span>
        </button>
        <button type="button" {...INERT} className="flex items-center gap-3 rounded-xl p-2 text-left hover:bg-raised w-full px-3 py-1.5">
          <LayoutGrid size={18} className="text-ink-secondary" aria-hidden="true" />
          <span className="text-[13px] text-ink">Apps &amp; Services</span>
        </button>
        <div className="mt-2 flex items-center gap-1 border-t border-hairline/40 pt-2">
          <button type="button" {...INERT} className="flex min-w-0 flex-1 items-center gap-3 rounded-xl px-3 py-2 text-left hover:bg-raised/50">
            <InitialsAvatar initials={PERSON.initials} size={28} />
            <span className="truncate text-[13px] text-ink">{PERSON.name}</span>
          </button>
          <button type="button" {...INERT} aria-label="App settings" className="rounded-md p-2 text-ink-secondary hover:bg-raised hover:text-ink">
            <Settings size={18} aria-hidden="true" />
          </button>
        </div>
      </div>
    </aside>
  );
}

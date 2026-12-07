/**
 * Stub for the app's src/state/store.tsx.
 *
 * Same export names and the type fields the vendored components read
 * (store.tsx:43-200). State comes from the showcase that renders the
 * component; `dispatch` only updates that showcase's local state, and
 * `api()` never touches the network.
 */
import { createContext, useContext, useMemo, useReducer, type ReactNode } from "react";
import type { RoomActivityState } from "@/lib/roomActivity";
import type { MausColor } from "@/lib/mascot";
import type { GoalApprovalMode, GoalRecord, GoalSummary } from "@/lib/goals";
import type { ToolActivityDisplay } from "../../server/contracts";
import type { PromptCardData } from "../../server/prompt-types";
import type {
  DefaultAlwaysAllowScope,
  PermissionGrantScope,
  PermissionModeConfig,
  PermissionRisk,
} from "../../server/permission-types";

export type { MausColor } from "@/lib/mascot";

export interface Attachment {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  dataUrl?: string;
  textContent?: string;
  path?: string;
  url?: string;
}

export interface OptionCardData {
  title: string;
  subtitle: string;
  options: string[];
  answered?: string;
  dismissed?: boolean;
  dismissReason?: "expired" | "cancelled";
  requestId?: string;
  requestType?: "permission" | "question";
  autoApproved?: boolean;
  appId?: string;
  approvalSource?: "studio";
  tool?: string;
  risk?: PermissionRisk;
  grantId?: string;
  grantScope?: PermissionGrantScope;
  batchCount?: number;
  batchItems?: string[];
  details?: {
    what?: string;
    where?: string;
    buddy?: string;
    project?: string;
    risk?: PermissionRisk;
    arguments?: string;
  };
}

export interface Message {
  id: string;
  role: "bot" | "user";
  kind: "text" | "options" | "activity" | "screen" | "prompt";
  text?: string;
  attachments?: Attachment[];
  card?: OptionCardData;
  prompt?: PromptCardData;
  tool?: { name: string; ok?: boolean; display?: ToolActivityDisplay };
  steered?: "pending" | "native" | "restarted" | "queued" | "cancelled" | "failed";
  at: number;
  parentId?: string | null;
  from?: { botId: string; name: string; color: MausColor };
  reactions?: Array<{ emoji: string; by: string }>;
  comm?: { groupId: string; withBotId: string; withName: string; withColor: MausColor };
  goalId?: string;
}

export type ThinkingLevel = "quick" | "balanced" | "thorough" | "extra" | "max";

export interface ModelSelection {
  instanceId: string;
  model: string;
  label?: string;
  effort?: ThinkingLevel;
}

export interface InstanceInfo {
  instanceId: string;
  driverKind: string;
  displayName: string;
  models: {
    default: string;
    options: Array<{
      id: string;
      label: string;
      efforts?: ThinkingLevel[];
      defaultEffort?: ThinkingLevel;
    }>;
  };
}

export interface Group {
  id: string;
  threadId: string;
  name: string;
  memberIds: string[];
  bulletin: string;
  unread: boolean;
  createdAt: number;
  busyBotId?: string | null;
  queuedBotIds?: string[];
  defaultResponderId?: string | null;
  goals?: { approval: GoalApprovalMode };
  permissionMode?: PermissionModeConfig | null;
  goalSummary?: GoalSummary;
  messages: Message[];
}

export interface Bot {
  id: string;
  threadId: string;
  name: string;
  title: string;
  description: string;
  color: MausColor;
  mascotExpression?: string | null;
  unread: boolean;
  busy?: boolean;
  pinned?: boolean;
  messages: Message[];
  activeLeafId?: string | null;
}

export type Action =
  | {
      type: "answerCard";
      botId: string;
      threadId?: string;
      messageId: string;
      answer: string;
      scope?: DefaultAlwaysAllowScope;
    }
  | { type: "dismissCard"; botId: string; threadId?: string; messageId: string }
  | { type: "toggleApps"; open: boolean; appId?: string }
  | { type: string; [key: string]: unknown };

export interface DemoState {
  bots: Bot[];
  groups: Group[];
  permissions: { defaults: { defaultMode: "ask" | "trusted"; defaultAlwaysAllowScope: DefaultAlwaysAllowScope } };
  goalsByScope: Record<string, GoalRecord[]>;
  goalsLoadedScopes: Record<string, boolean>;
}

interface StoreValue {
  state: DemoState;
  dispatch: (action: Action) => void;
}

export const EMPTY_DEMO_STATE: DemoState = {
  bots: [],
  groups: [],
  permissions: { defaults: { defaultMode: "ask", defaultAlwaysAllowScope: "chat" } },
  goalsByScope: {},
  goalsLoadedScopes: {},
};

const EMPTY: StoreValue = { state: EMPTY_DEMO_STATE, dispatch: () => {} };

const StoreContext = createContext<StoreValue>(EMPTY);

export function DemoStoreProvider({ value, children }: { value: StoreValue; children: ReactNode }) {
  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

function patchCard(state: DemoState, botId: string, threadId: string | undefined, messageId: string, patch: Partial<OptionCardData>): DemoState {
  const patchMessages = (messages: Message[]) =>
    messages.map((message) => (message.id === messageId && message.card ? { ...message, card: { ...message.card, ...patch } } : message));
  if (threadId) {
    return { ...state, groups: state.groups.map((group) => (group.threadId === threadId ? { ...group, messages: patchMessages(group.messages) } : group)) };
  }
  return { ...state, bots: state.bots.map((bot) => (bot.id === botId ? { ...bot, messages: patchMessages(bot.messages) } : bot)) };
}

/** The app reducer's cases the vendored components dispatch (src/state/store.tsx). */
export function demoReducer(state: DemoState, action: Action): DemoState {
  switch (action.type) {
    case "goalsSet": {
      const { scopeKey, goals } = action as unknown as { scopeKey: string; goals: GoalRecord[] };
      return {
        ...state,
        goalsByScope: { ...state.goalsByScope, [scopeKey]: goals },
        goalsLoadedScopes: { ...state.goalsLoadedScopes, [scopeKey]: true },
      };
    }
    case "answerCard": {
      const a = action as Extract<Action, { type: "answerCard" }>;
      // The app's server answers an "Always allow" with the grant it saved; the demo names one in memory.
      return patchCard(state, a.botId, a.threadId, a.messageId, {
        answered: a.answer,
        ...(a.answer === "Always allow" ? { grantId: `demo-grant-${a.messageId}` } : {}),
      });
    }
    case "dismissCard": {
      const a = action as Extract<Action, { type: "dismissCard" }>;
      return patchCard(state, a.botId, a.threadId, a.messageId, { dismissed: true });
    }
    case "groupPatched": {
      const { group } = action as unknown as { group: Partial<Group> & { id: string } };
      return { ...state, groups: state.groups.map((g) => (g.id === group.id ? { ...g, ...group, messages: group.messages ?? g.messages } : g)) };
    }
    default:
      return state;
  }
}

/** A showcase-local store: the real components read and dispatch against it. */
export function useDemoStore(initial: () => DemoState): StoreValue & { reset: () => void } {
  const [state, dispatch] = useReducer(
    (s: DemoState, a: Action) => (a.type === "__reset" ? initial() : demoReducer(s, a)),
    undefined,
    initial,
  );
  return useMemo(() => ({ state, dispatch, reset: () => dispatch({ type: "__reset" }) }), [state]);
}

export function useStore(): StoreValue {
  return useContext(StoreContext);
}

export function useOptionalStore(): StoreValue | null {
  return useContext(StoreContext);
}

/** No auto-approve countdowns in the demo. */
export function usePermissionAutoApprove(): {
  countdown: Record<string, { remaining?: number; cancelled?: boolean; firing?: boolean } | undefined>;
  cancel: (key: string) => void;
} {
  return { countdown: {}, cancel: () => {} };
}

/** Same shape as src/state/api.ts ApiError. */
export class ApiError extends Error {
  status: number;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  body: any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  constructor(status: number, body: any, fallback: string) {
    super(body?.error ?? fallback);
    this.name = "ApiError";
    this.status = status;
    this.body = body;
  }
}

/** A scripted endpoint: returns a response body, or undefined to pass. */
export type DemoApiHandler = (path: string, init: { method: string; body: unknown }) => unknown | undefined;
const handlers = new Set<DemoApiHandler>();

/** Showcases register their scripted endpoints (e.g. the goals API) while mounted. */
export function registerDemoApi(handler: DemoApiHandler): () => void {
  handlers.add(handler);
  return () => handlers.delete(handler);
}

/** Demo api(): answered by scripted handlers in memory; never makes a request. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- same signature as src/state/api.ts:13
export async function api(path: string, init?: RequestInit): Promise<any> {
  const method = (init?.method ?? "GET").toUpperCase();
  const body = typeof init?.body === "string" ? JSON.parse(init.body) : undefined;
  for (const handler of handlers) {
    const result = handler(path, { method, body });
    if (result !== undefined) return result;
  }
  return {};
}

export function formatTime(at: number) {
  return new Date(at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

export function visibleMessages(bot: Bot): Message[] {
  return bot.messages;
}

const StreamContext = createContext<{ streaming: Record<string, string>; reasoning: Record<string, string> }>({
  streaming: {},
  reasoning: {},
});
export const DemoStreamProvider = StreamContext.Provider;
export function useStreaming() {
  return useContext(StreamContext);
}

const RoomActivityContext = createContext<RoomActivityState>({});
export const DemoRoomActivityProvider = RoomActivityContext.Provider;
export function useRoomActivity(threadId: string) {
  return useContext(RoomActivityContext)[threadId] ?? {};
}

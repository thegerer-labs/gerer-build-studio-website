export type PromptQuestionType = "choice" | "multi" | "short" | "long" | "yesno" | "scale" | "file";

export interface PromptQuestion {
  id: string;
  type: PromptQuestionType;
  label: string;
  options?: string[];
  required?: boolean;
  placeholder?: string;
}

export type PromptMediaKind = "audio" | "video" | "image" | "text" | "other";

export interface PromptOptionFileResolved {
  projectId: string;
  projectName: string;
  path: string;
  name: string;
  mediaKind: PromptMediaKind;
  previewUrl: string;
  excerpt?: string;
}

export interface PromptOption {
  id: string;
  label: string;
  description?: string;
  file?: PromptOptionFileResolved;
}

export interface PromptDraft {
  answers?: Record<string, unknown>;
  notes?: string;
  selectedIds?: string[];
  feedback?: string;
  updatedAt: number;
}

export type PromptSubmission =
  | {
      kind: "ask_user";
      answers: Record<string, unknown>;
      notes?: string;
      skipped?: boolean;
      submittedAt: number;
    }
  | {
      kind: "present_options";
      selectedIds: string[];
      feedback?: string;
      askForChanges?: boolean;
      skipped?: boolean;
      submittedAt: number;
    };

export interface PromptCardData {
  promptId: string;
  kind: "ask_user" | "present_options";
  title: string;
  intro?: string;
  questions?: PromptQuestion[];
  notes?: boolean;
  options?: PromptOption[];
  multi?: boolean;
  allowFeedback?: boolean;
  status: "pending" | "answered" | "skipped" | "cancelled";
  timedOut?: boolean;
  draft?: PromptDraft;
  submission?: PromptSubmission;
}

export const PROMPT_QUESTION_TYPES: ReadonlyArray<PromptQuestionType> = [
  "choice",
  "multi",
  "short",
  "long",
  "yesno",
  "scale",
  "file",
];

export function isPromptQuestionType(value: unknown): value is PromptQuestionType {
  return typeof value === "string" && (PROMPT_QUESTION_TYPES as readonly string[]).includes(value);
}

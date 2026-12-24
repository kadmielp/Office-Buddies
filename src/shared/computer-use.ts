import type { SettingsState } from "./shared-state";

export const TOOL_CAPABLE_PROVIDERS = [
  "local",
  "openai",
  "maritaca",
  "openclaw",
  "hermes",
] as const;

export function isToolCapableProvider(provider: string): boolean {
  return (TOOL_CAPABLE_PROVIDERS as readonly string[]).includes(provider);
}

// When the buddy asks before it acts on the PC. Password and card fields are
// off limits whatever this says.
export type HandsAsk = "risky" | "always" | "never";

// Whether the next chat message may use the PC.
export function isHandsActive(settings: SettingsState): boolean {
  return (
    !!settings.handsEnabled &&
    settings.useHandsInChat !== false &&
    isToolCapableProvider(settings.aiProvider || "local")
  );
}

// Local models under about 4B parameters call tools badly. The size is in the
// model's name, such as "Gemma 3 (1B)".
export function isModelTooSmallForHands(settings: SettingsState): boolean {
  const size = settings.selectedModel?.match(/(\d+(?:\.\d+)?)\s*B\b/i);
  return (
    (settings.aiProvider || "local") === "local" &&
    !!size &&
    Number(size[1]) < 4
  );
}

// Works from any app while a task runs.
export const HANDS_STOP_SHORTCUT = "Ctrl+Alt+Escape";

// The question card's way out when no option fits.
export const NONE_OF_THESE = "None of these";

// What the buddy is doing on the PC right now.
export interface HandsTask {
  step: string;
  app: string;
  // The stop shortcut is registered (another app may own it).
  stopKey: boolean;
  chatVisible: boolean;
}

export interface HandsTaskUpdate {
  // null once the task is over.
  task: HandsTask | null;
  // The whole reply of a finished task, animation cues included.
  reply?: string;
}

// ---------- Steps in a reply ----------

// A task streams each step as "*▸ step" when it starts and closes the line when
// it ends, with a mark if it did not work. A task that did not finish adds an
// outcome line before the answer. Plain Markdown, so saved chats stay readable.

export type StepStatus = "running" | "done" | "failed" | "denied" | "stopped";
export type TaskOutcome = "stopped" | "unfinished";

const STEP_MARKS: Partial<Record<StepStatus, string>> = {
  failed: " ✗",
  denied: " ⊘",
  stopped: " ■",
};
const OUTCOME_LINES: Record<TaskOutcome, string> = {
  stopped: "*▪ Stopped*",
  unfinished: "*▪ Not finished*",
};
const STEP_LINE = /^\*▸ (.*?)(?: ([✗⊘■]))?(\*)?$/;

export function startStep(text: string): string {
  return `*▸ ${text.replace(/\s+/g, " ").replace(/([*_`[\]])/g, "\\$1")}`;
}

export function endStep(status: Exclude<StepStatus, "running">): string {
  return `${STEP_MARKS[status] ?? ""}*\n\n`;
}

export function outcomeLine(outcome: TaskOutcome): string {
  return `${OUTCOME_LINES[outcome]}\n\n`;
}

export interface ReplySteps {
  steps: { text: string; status: StepStatus }[];
  outcome?: TaskOutcome;
  answer: string;
}

export function splitSteps(content: string): ReplySteps {
  const steps: ReplySteps["steps"] = [];
  let outcome: TaskOutcome | undefined;
  const lines = content.split("\n");
  let index = 0;

  for (; index < lines.length; index++) {
    // Cues for animations this buddy doesn't have are still in the text.
    const line = lines[index].trim().replace(/^\[\w+\] (?=\*[▸▪] )/, "");
    if (!line) continue;

    const ended = (Object.keys(OUTCOME_LINES) as TaskOutcome[]).find(
      (key) => OUTCOME_LINES[key] === line,
    );
    if (ended) {
      outcome = ended;
      continue;
    }

    const match = line.match(STEP_LINE);
    if (!match) break;
    const status = (Object.keys(STEP_MARKS) as StepStatus[]).find(
      (key) => STEP_MARKS[key] === ` ${match[2]}`,
    );
    steps.push({
      text: match[1].replace(/\\([*_`[\]])/g, "$1"),
      status: status ?? (match[3] ? "done" : "running"),
    });
  }

  return { steps, outcome, answer: lines.slice(index).join("\n").trim() };
}

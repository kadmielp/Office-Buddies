import { AgentQueueItem } from "../../shared/agent-events";
import { HandsAsk, NONE_OF_THESE, StepStatus } from "../../shared/computer-use";
import { requestInAppDecision } from "../agent-events";
import { ToolDefinition } from "../remote-ai";
import { AllowRequest, callHands, HandsResult } from "./hands-client";
import { stopPointing } from "./point";

// What the model can do on the PC. Every action goes through buddy-hands,
// which acts by label, reports the changed state and refuses risky actions
// until the user allows them in the balloon.

const appParam = {
  type: "string",
  description:
    "Process name or window title words (e.g. notepad, chrome, Settings), or a window number from list_windows. Omit for the window last looked at.",
};
// The model can only make the check stricter: the helper keeps its own list.
const riskyParam = {
  type: "boolean",
  description:
    "Set true if this sends, posts, pays, deletes, or changes something that is hard to undo, in any language. The user is asked first.",
};

export const HANDS_TOOLS: ToolDefinition[] = [
  tool("list_windows", "List the open windows (number, process, title).", {}),
  tool(
    "open",
    "Open an app by name (notepad, calc, explorer), a folder, a document, a web address, or a Settings page (ms-settings:nightlight, ms-settings:display, ms-settings:bluetooth...). Waits for its window.",
    { target: { type: "string" } },
    ["target"],
  ),
  tool(
    "see",
    'Read a window: visible text, plus its labelled controls as [id] Role "Label" = value. Use it before acting and whenever unsure.',
    { app: appParam },
  ),
  tool(
    "read",
    "Read the full text of a window (documents, fields, labels), page by page.",
    { app: appParam, offset: { type: "number" } },
  ),
  tool(
    "scroll",
    "Scroll a page or list to reach controls that see does not show. Returns the new window state.",
    {
      direction: { type: "string", enum: ["down", "up", "top", "bottom"] },
      at: {
        type: "string",
        description:
          "Label or [id] of something inside the list to scroll. Omit for the main area.",
      },
      app: appParam,
    },
    ["direction"],
  ),
  tool(
    "click",
    "Click a control by its exact label from see, or by [id]. Returns the changed window state.",
    {
      target: {
        type: "string",
        description: 'Label like "Save" or id like "[12]"',
      },
      app: appParam,
      near: {
        type: "string",
        description: "Another label, to pick between duplicates",
      },
      double: { type: "boolean" },
      right: { type: "boolean" },
      risky: riskyParam,
    },
    ["target"],
  ),
  tool(
    "type",
    "Put text into a field (by label or [id]). Replaces its text unless append is true; submit presses Enter after.",
    {
      field: { type: "string" },
      text: { type: "string" },
      app: appParam,
      submit: { type: "boolean" },
      append: { type: "boolean" },
      risky: riskyParam,
    },
    ["field", "text"],
  ),
  tool(
    "press",
    'Press a key or shortcut in a window, like "ctrl+s", "enter", "esc", "alt+left".',
    { keys: { type: "string" }, app: appParam, risky: riskyParam },
    ["keys"],
  ),
  tool(
    "show_window",
    "Restore a minimized window without taking focus.",
    { app: { type: "string" } },
    ["app"],
  ),
  tool(
    "ask_user",
    "Ask the user to choose when the request is ambiguous (which file, which window, which meaning). Never guess instead.",
    {
      question: { type: "string" },
      options: {
        type: "array",
        items: { type: "string" },
        minItems: 2,
        maxItems: 6,
      },
    },
    ["question", "options"],
  ),
];

function tool(
  name: string,
  description: string,
  properties: Record<string, unknown>,
  required: string[] = [],
): ToolDefinition {
  return {
    type: "function",
    function: {
      name,
      description,
      parameters: { type: "object", properties, required },
    },
  };
}

export interface ToolContext {
  taskId: string;
  buddyName: string;
  signal?: AbortSignal;
  ask: HandsAsk;
  // The request itself, to tell the sites the user named from ones they did not.
  userText: string;
  // Labels by [id] from the last window the model saw, so that steps can say
  // "Save" instead of "[12]".
  labels: Map<string, string>;
  // Actions the user allowed for the rest of this task.
  allowed: Set<string>;
}

export interface ToolOutcome {
  // What the model reads back.
  result: string;
  status: Exclude<StepStatus, "running" | "stopped">;
}

export type ToolArgs = Record<string, any>;

const MAX_RESULT_CHARS = 6000;

export function parseToolArgs(raw: string): ToolArgs | null {
  try {
    const args = raw ? JSON.parse(raw) : {};
    return args && typeof args === "object" ? args : null;
  } catch {
    return null;
  }
}

// One line for the user, such as Clicking "Save", and the animation for it.
export function describeStep(
  name: string,
  args: ToolArgs,
  labels: Map<string, string>,
): { text: string; animation: string } {
  const named = (target: unknown) => {
    const label = labels.get(String(target ?? "").trim()) ?? String(target);
    return label.length > 80 ? `${label.slice(0, 80)}…` : label;
  };

  switch (name) {
    case "list_windows":
      return { text: "Looking at open windows", animation: "Searching" };
    case "open":
      return { text: `Opening ${named(args.target)}`, animation: "Processing" };
    case "see":
      return {
        text: `Looking at ${args.app ? named(args.app) : "the window"}`,
        animation: "Searching",
      };
    case "read":
      return {
        text: `Reading ${args.app ? named(args.app) : "the window"}`,
        animation: "Searching",
      };
    case "scroll":
      return {
        text:
          args.direction === "top" || args.direction === "bottom"
            ? `Scrolling to the ${args.direction}`
            : `Scrolling ${args.direction}`,
        animation: "Searching",
      };
    case "show_window":
      return {
        text: `Bringing back ${named(args.app)}`,
        animation: "Processing",
      };
    case "click":
      return {
        text: `Clicking "${named(args.target)}"`,
        animation: "Processing",
      };
    case "type":
      return {
        text: `Typing into "${named(args.field)}"`,
        animation: "Writing",
      };
    case "press":
      return { text: `Pressing ${args.keys}`, animation: "Processing" };
    case "ask_user":
      return {
        text: `Asking: ${args.question ?? "Which one?"}`,
        animation: "Thinking",
      };
    default:
      return { text: `Trying ${name}`, animation: "Processing" };
  }
}

export async function runTool(
  name: string,
  args: ToolArgs,
  context: ToolContext,
): Promise<ToolOutcome> {
  const inApp = args.app ? ["in", String(args.app)] : [];
  const flag = (key: string) => (args[key] === true ? [key] : []);

  switch (name) {
    case "list_windows":
      return read(await callHands(["windows"]), context);
    case "open":
      return act(["open", String(args.target ?? "")], args, context);
    case "see":
      return read(
        await callHands(["see", ...(args.app ? [String(args.app)] : [])]),
        context,
      );
    case "read":
      return read(
        await callHands([
          "read",
          ...(args.app ? [String(args.app)] : []),
          ...(args.offset
            ? ["--offset", String(Math.floor(Number(args.offset) || 0))]
            : []),
        ]),
        context,
      );
    case "show_window":
      return read(await callHands(["show", String(args.app ?? "")]), context);
    case "scroll":
      return act(
        [
          "scroll",
          String(args.direction ?? "down"),
          ...(args.at ? ["at", String(args.at)] : []),
          ...inApp,
        ],
        args,
        context,
      );
    case "click":
      return act(
        [
          "click",
          String(args.target ?? ""),
          ...(args.near ? ["near", String(args.near)] : []),
          ...flag("double"),
          ...flag("right"),
          ...inApp,
        ],
        args,
        context,
      );
    case "type":
      return act(
        [
          "type",
          String(args.field ?? ""),
          String(args.text ?? ""),
          ...flag("submit"),
          ...flag("append"),
          ...inApp,
        ],
        args,
        context,
      );
    case "press":
      return act(["press", String(args.keys ?? ""), ...inApp], args, context);
    case "ask_user":
      return askUser(args, context);
    default:
      return { result: `Error: unknown tool ${name}.`, status: "failed" };
  }
}

function read(r: HandsResult, context: ToolContext): ToolOutcome {
  return r.ok ? done(r.text || "", context) : failed(r.error, context);
}

function done(text: string, context: ToolContext): ToolOutcome {
  if (/^\[\d+\] /m.test(text)) context.labels.clear();
  rememberLabels(text, context);
  return { result: clip(text), status: "done" };
}

function failed(error: string | undefined, context: ToolContext): ToolOutcome {
  // "Matches several controls" hands out new numbers beside the known ones.
  rememberLabels(error ?? "", context);
  return { result: clip(`Error: ${error}`), status: "failed" };
}

function rememberLabels(text: string, context: ToolContext) {
  for (const [, id, label] of text.matchAll(
    /(?<=^|: |, )(\[\d+\]) \w+ "((?:[^"\\]|\\.)*)"/gm,
  )) {
    if (label) context.labels.set(id, label.replace(/\\"/g, '"'));
  }
}

// Actions run once without permission. One that needs it comes back refused
// with the exact target; the user decides in the balloon, and only that target
// may then run.
async function act(
  handsArgs: string[],
  args: ToolArgs,
  context: ToolContext,
): Promise<ToolOutcome> {
  const never = context.ask === "never";
  let r = await callHands(handsArgs, {
    allowRisky: never,
    ask:
      !never &&
      handsArgs[0] !== "scroll" &&
      (args.risky === true || context.ask === "always"),
  });

  if (!r.ok && r.allow) {
    const allow = r.allow;
    // The same control with the same text. Another row's Delete, or other words
    // into the same field, are a new question.
    const grant = JSON.stringify([allow.key, describePermission(allow)]);
    const named =
      !!allow.address &&
      context.ask !== "always" &&
      args.risky !== true &&
      isSiteNamedBy(context.userText, allow.address);

    if (!named && !context.allowed.has(grant)) {
      const decision = await askPermission(allow, context);

      if (decision === "deny" || decision === "no answer") {
        return {
          result:
            decision === "deny"
              ? "DENIED: the user said no to this action. It was not done."
              : "NO ANSWER: the user did not answer the Allow card in time. It was not done.",
          status: "denied",
        };
      }
      if (decision === "allow for task") context.allowed.add(grant);
    }

    r = await callHands(handsArgs, { approved: allow.key });
  }

  if (!r.ok) return failed(r.error, context);
  if (r.text !== undefined) return done(r.text, context);

  const changed = r.changed
    ? "The window changed."
    : "Nothing visible changed: check before assuming it worked.";
  return done(`${r.did}. ${changed}\n${r.map ?? ""}`, context);
}

// "open youtube" is consent to go to youtube.com. Any other address was the
// model's idea, or something on the screen's, and could carry data away. So
// could a query on a site that forwards it, unless the user wrote it.
export function isSiteNamedBy(userText: string, address: string): boolean {
  const text = userText.replace(/\bwww\./gi, "");
  let host: string;
  try {
    const url = new URL(
      /^https?:/i.test(address) ? address : `https://${address}`,
    );
    if ((url.search || url.hash) && !userText.includes(address)) return false;
    host = url.hostname.replace(/^www\./, "");
  } catch {
    return false;
  }

  const says = (words: string) =>
    new RegExp(
      `(?<![\\p{L}\\p{N}.-])${words.replace(/[.[\]]/g, "\\$&")}(?![\\p{L}\\p{N}-]|\\.[\\p{L}\\p{N}])`,
      "iu",
    ).test(text);
  // The site itself, or the one it is a part of (en.wikipedia.org).
  const parts = host.split(".");
  for (let i = 0; i === 0 || i < parts.length - 1; i++) {
    if (says(parts.slice(i).join("."))) return true;
  }

  // The bare name only counts for endings where everyday words are long taken:
  // anyone can buy "report.xyz" or "report.com.de".
  const site = host.match(
    /(?:^|\.)([a-z0-9-]{3,})\.(?:com|org|net|gov|edu)(?:\.br)?$/,
  );
  return !!site && says(site[1]);
}

// "Untitled - Notepad" is Notepad; the process name is the fallback.
export function appName(window: string, process: string): string {
  const last = window
    .split(/ [-–—] /)
    .pop()!
    .trim();
  return last && last.length <= 40 ? last : process || "this window";
}

export function describePermission(allow: AllowRequest): {
  message: string;
  detail: string;
} {
  const place = allow.app
    ? ` in ${appName(allow.window ?? "", allow.app)}`
    : "";
  const label = allow.label ? `"${allow.label}"` : "a control without a name";

  if (allow.address) {
    return { message: "Open this web address?", detail: allow.address };
  }
  switch (allow.verb) {
    case "open":
      return { message: `Open ${allow.label}?`, detail: "" };
    case "press":
      return typeof allow.field === "string"
        ? {
            message: `Press ${allow.label} in ${allow.field ? `"${allow.field}"` : "a field without a name"}${place}?`,
            detail: allow.text || "I can't read what is in the field.",
          }
        : { message: `Press ${allow.label}${place}?`, detail: "" };
    case "type into":
      return {
        message: `Type this into ${label}${place}?`,
        detail: allow.text ?? "",
      };
    case "type and press Enter in":
      return {
        message: `Type this into ${label}${place} and press Enter?`,
        detail: allow.text ?? "",
      };
    default:
      return {
        message: `${allow.verb.charAt(0).toUpperCase()}${allow.verb.slice(1)} ${label}${place}?`,
        detail: "",
      };
  }
}

async function askPermission(
  allow: AllowRequest,
  context: ToolContext,
): Promise<"allow" | "allow for task" | "deny" | "no answer"> {
  const { message, detail } = describePermission(allow);
  const item: AgentQueueItem = {
    id: `buddy:${context.taskId}`,
    source: "buddy",
    agentLabel: context.buddyName,
    kind: "permission",
    sessionId: context.taskId,
    canOpen: false,
    host: "unknown",
    message,
    permission: {
      toolName: allow.verb,
      detail,
      // Which document or page, unless the question already says it all.
      description:
        allow.window && allow.window !== appName(allow.window, allow.app ?? "")
          ? allow.window
          : undefined,
      target: allow.rect ?? undefined,
    },
    receivedAt: Date.now(),
  };

  try {
    const response = await requestInAppDecision(item, context.signal);
    if (!response) return "no answer";
    if (response.allow !== true) return "deny";
    return response.forTask === true ? "allow for task" : "allow";
  } finally {
    // The buddy and its ring must be out of the way before the click.
    stopPointing();
  }
}

async function askUser(
  args: ToolArgs,
  context: ToolContext,
): Promise<ToolOutcome> {
  const question = String(args.question ?? "Which one?");
  const options = (Array.isArray(args.options) ? args.options : [])
    .map(String)
    .filter(Boolean)
    .slice(0, 6);

  if (options.length < 2) {
    return failed("ask_user needs 2-6 options.", context);
  }

  const response = await requestInAppDecision(
    {
      id: `buddy:${context.taskId}`,
      source: "buddy",
      agentLabel: context.buddyName,
      kind: "question",
      sessionId: context.taskId,
      canOpen: false,
      host: "unknown",
      message: question,
      questions: [
        {
          question,
          multiSelect: false,
          options: options.map((label: string) => ({ label })),
        },
      ],
      receivedAt: Date.now(),
    },
    context.signal,
  );
  const answer = (response?.answers as Record<string, string> | undefined)?.[
    question
  ];

  if (!answer) {
    return {
      result: "The user did not answer. Stop and say what you need.",
      status: "denied",
    };
  }
  return {
    result:
      answer === NONE_OF_THESE
        ? "The user wants none of these. Do nothing more; ask them in your answer what they meant."
        : `The user chose: ${answer}`,
    status: answer === NONE_OF_THESE ? "denied" : "done",
  };
}

function clip(text: string): string {
  return text.length > MAX_RESULT_CHARS
    ? `${text.slice(0, MAX_RESULT_CHARS)}\n(cut: there are more controls. Labels you know still work without being listed.)`
    : text;
}

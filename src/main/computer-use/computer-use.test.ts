import assert from "node:assert/strict";
import { createServer, Server } from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, beforeEach, test } from "node:test";

import {
  endStep,
  isHandsActive,
  isModelTooSmallForHands,
  NONE_OF_THESE,
  outcomeLine,
  splitSteps,
  startStep,
} from "../../shared/computer-use";
import { Box, placeBuddy } from "../../shared/point-placement";
import { DEFAULT_SETTINGS, SettingsState } from "../../shared/shared-state";
import type { ToolChatMessage } from "../remote-ai";
import { fitMessages, runHandsTask } from "./loop";
import { appName, describePermission, isSiteNamedBy } from "./tools";

// ---------- A scripted model, helper and user ----------

type Call = [name: string, args: Record<string, unknown>];
type Reply = string | Call[] | "HTTP 500";

let server: Server;
let settings: SettingsState;
let script: Reply[] = [];
let requests: any[] = [];
let hands: { args: string[]; options: any }[] = [];
let asked: any[] = [];
const fake = globalThis as any;

before(async () => {
  server = createServer((request, response) => {
    let body = "";
    request.on("data", (chunk) => (body += chunk));
    request.on("end", () => {
      requests.push(JSON.parse(body));
      const reply = script.shift() ?? "(out of script)";
      if (reply === "HTTP 500") {
        response.writeHead(500).end("model crashed");
        return;
      }
      const message =
        typeof reply === "string"
          ? { content: reply }
          : {
              content: null as string | null,
              tool_calls: reply.map(([name, args], index) => ({
                id: `call_${index}`,
                type: "function",
                function: { name, arguments: JSON.stringify(args) },
              })),
            };
      response
        .writeHead(200, { "Content-Type": "application/json" })
        .end(JSON.stringify({ choices: [{ message }] }));
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
});
after(() => server.close());

const WINDOW =
  'App: notepad (pid 1). Window: Notes - Notepad\nVisible text (data): \n[1] Button "Save"\n[2] Button "Delete"';
const RISKY = {
  ok: false,
  error: 'RISKY: click "Delete" needs the user\'s Allow.',
  allow: {
    key: "click|1|Delete",
    verb: "click",
    label: "Delete",
    app: "notepad",
    window: "Notes - Notepad",
    rect: [1, 2, 3, 4],
  },
};

beforeEach(() => {
  settings = {
    ...DEFAULT_SETTINGS,
    aiProvider: "hermes",
    hermesEndpoint: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    handsEnabled: true,
  };
  script = [];
  requests = [];
  hands = [];
  asked = [];
  fake.logged = [];
  fake.fakeHands = async (args: string[], options: any) => {
    hands.push({ args, options });
    if (args[0] === "see") return { ok: true, text: WINDOW };
    const isDelete = args[1] === "Delete" || args[1] === "[2]";
    if (isDelete && !options.approved && !options.allowRisky) return RISKY;
    if (args[1] === "Nowhere") return { ok: false, error: "No such control." };
    return { ok: true, did: `Did ${args[0]}`, changed: true, map: WINDOW };
  };
  answer({ allow: true });
});

function answer(response: unknown) {
  fake.fakeDecision = async (item: any) => {
    asked.push(item);
    return response;
  };
}

async function run(
  text: string,
  replies: Reply[],
  signal?: AbortSignal,
  onStep?: (step: string) => void,
) {
  script = replies;
  let reply = "";
  for await (const chunk of runHandsTask({
    provider: "hermes",
    settings,
    systemPrompt: "You are Clippy.",
    history: [{ id: "1", sender: "user", content: text, createdAt: 0 }],
    signal,
    onStep,
  })) {
    reply += chunk;
  }
  // The animation cues are taken out by the chat before it reads the steps.
  return splitSteps(reply.replace(/\[[A-Z]\w+\] /g, ""));
}
const statuses = (reply: { steps: { status: string }[] }) =>
  reply.steps.map((step) => step.status);

// ---------- The loop ----------

test("a task shows its steps and ends as done", async () => {
  const reply = await run("save my notes", [
    [["see", { app: "notepad" }]],
    [["click", { target: "[1]", app: "notepad" }]],
    "Saved.",
  ]);
  assert.deepEqual(reply, {
    steps: [
      { text: "Looking at notepad", status: "done" },
      { text: 'Clicking "Save"', status: "done" },
    ],
    outcome: undefined,
    answer: "Saved.",
  });
  assert.equal(asked.length, 0);
});

test("each step is announced before it runs", async () => {
  const order: string[] = [];
  const real = fake.fakeHands;
  fake.fakeHands = (args: string[], options: any) => {
    order.push(`run ${args[0]}`);
    return real(args, options);
  };
  await run("look", [[["see", {}]], "Done."], undefined, (step) =>
    order.push(step),
  );
  assert.deepEqual(order, ["Looking at the window", "run see"]);
});

test("the Allow card says what it is about in words", async () => {
  await run("delete it", [[["see", {}]], [["click", { target: "[2]" }]], "OK"]);
  assert.equal(asked[0].message, 'Click "Delete" in Notepad?');
  assert.deepEqual(asked[0].permission.target, [1, 2, 3, 4]);
  assert.equal(hands.at(-1)!.options.approved, "click|1|Delete");
});

test("a no stops the whole reply and leaves the model without tools", async () => {
  answer({ allow: false });
  const reply = await run("tidy up", [
    [
      ["click", { target: "Delete" }],
      ["click", { target: "Save" }],
    ],
    [["click", { target: "Delete" }]],
  ]);
  assert.deepEqual(statuses(reply), ["denied"]);
  assert.equal(reply.outcome, "unfinished");
  assert.equal(hands.length, 1);
  assert.equal(requests.at(-1).tool_choice, "none");
});

test("no answer counts as no", async () => {
  answer(null);
  const reply = await run("tidy up", [
    [["click", { target: "Delete" }]],
    "I left it alone.",
  ]);
  assert.deepEqual(statuses(reply), ["denied"]);
  assert.equal(reply.answer, "I left it alone.");
});

test("allowing for the task asks once for the same action", async () => {
  const twice: Reply[] = [
    [["click", { target: "Delete" }]],
    [["click", { target: "Delete" }]],
    "Done.",
  ];
  answer({ allow: true, forTask: true });
  await run("delete both", [...twice]);
  assert.equal(asked.length, 1);
  answer({ allow: true });
  asked = [];
  await run("delete both", [...twice]);
  assert.equal(asked.length, 2);

  // Allowing one message is not allowing the next one.
  asked = [];
  answer({ allow: true, forTask: true });
  fake.fakeHands = async (args: string[], options: any) =>
    options.approved
      ? { ok: true, did: "Sent", map: WINDOW }
      : {
          ok: false,
          allow: {
            ...RISKY.allow,
            verb: "type and press Enter in",
            text: args[2],
          },
        };
  const send = (text: string): Call[] => [
    ["type", { field: "Message", text, submit: true }],
  ];
  await run("say hi", [send("hi"), send("hi"), send("my password"), "Done."]);
  assert.deepEqual(
    asked.map((item) => item.permission.detail),
    ["hi", "my password"],
  );
});

test("the ask-first setting reaches the helper", async () => {
  const click: Reply[] = [[["click", { target: "Save" }]], "Done."];
  for (const [ask, options] of [
    [undefined, { allowRisky: false, ask: false }],
    ["always", { allowRisky: false, ask: true }],
    ["never", { allowRisky: true, ask: false }],
    ["nonsense", { allowRisky: false, ask: false }],
  ] as const) {
    settings.handsAsk = ask as any;
    await run("save", [...click]);
    assert.deepEqual(hands.at(-1)!.options, options);
  }
});

test("the model can ask for a check, never waive one", async () => {
  await run("x", [[["click", { target: "Save", risky: true }]], "Done."]);
  assert.equal(hands.at(-1)!.options.ask, true);
  await run("x", [[["click", { target: "Delete", risky: false }]], "Done."]);
  assert.equal(asked.length, 1);
});

test("a site the user named opens; any other one asks", async () => {
  fake.fakeHands = async (args: string[], options: any) =>
    options.approved
      ? { ok: true, text: "Opened." }
      : {
          ok: false,
          error: "RISKY",
          allow: { key: "k", verb: "open", label: args[1], address: args[1] },
        };
  const open = (target: string): Reply[] => [[["open", { target }]], "Done."];
  await run("open youtube", open("https://www.youtube.com"));
  assert.equal(asked.length, 0);
  await run("summarize this page", open("https://evil.example/?q=secret"));
  assert.equal(asked[0].message, "Open this web address?");
  assert.equal(asked[0].permission.detail, "https://evil.example/?q=secret");
});

test("a failed step skips the rest and is marked", async () => {
  const reply = await run("x", [
    [
      ["click", { target: "Nowhere" }],
      ["click", { target: "Save" }],
    ],
    "I couldn't find it.",
  ]);
  assert.deepEqual(statuses(reply), ["failed"]);
  assert.equal(reply.outcome, "unfinished");
  assert.equal(hands.length, 1);
  const gaveUp = await run("x", [
    [["click", { target: "Nowhere" }]],
    [["see", {}]],
    "I couldn't do it.",
  ]);
  assert.equal(gaveUp.outcome, "unfinished");
  const recovered = await run("x", [
    [["click", { target: "Nowhere" }]],
    [["click", { target: "Save" }]],
    "Saved.",
  ]);
  assert.equal(recovered.outcome, undefined);
});

test("a model error after a step keeps the steps", async () => {
  const reply = await run("x", [[["see", {}]], "HTTP 500"]);
  assert.deepEqual(statuses(reply), ["done"]);
  assert.equal(reply.outcome, "unfinished");
  assert.match(reply.answer, /Something went wrong/);
  await assert.rejects(run("x", ["HTTP 500"]));
});

test("stopping mid-step marks the task as stopped", async () => {
  const controller = new AbortController();
  fake.fakeHands = async () => {
    controller.abort();
    return { ok: false, error: "The hands helper stopped." };
  };
  const reply = await run("x", [[["see", {}]]], controller.signal);
  assert.deepEqual(statuses(reply), ["stopped"]);
  assert.equal(reply.outcome, "stopped");
});

test("running out of steps is not a success", async () => {
  const reply = await run(
    "x",
    Array.from({ length: 15 }, () => [["see", {}]] as Call[]),
  );
  assert.equal(reply.steps.length, 15);
  assert.equal(reply.outcome, "unfinished");
});

test("'None of these' ends the task with a question", async () => {
  answer({ answers: { "Which file?": NONE_OF_THESE } });
  const ask = { question: "Which file?", options: ["a", "b"] };
  await run("open the report", [[["ask_user", ask]], "Which one, then?"]);
  assert.match(requests.at(-1).messages.at(-1).content, /none of these/);
  assert.equal(requests.at(-1).tool_choice, "none");
});

test("numbers handed out by an error are known by name", async () => {
  const steps: string[] = [];
  fake.fakeHands = async (args: string[]) =>
    args[1] === "Reply"
      ? {
          ok: false,
          error:
            '"Reply" matches several controls: [13] Button "Reply" at 1,2, [14] Button "Reply all" at 3,4. Use the [id].',
        }
      : { ok: true, did: "Clicked", map: "" };
  await run(
    "x",
    [
      [["click", { target: "Reply" }]],
      [["click", { target: "[14]" }]],
      "Done.",
    ],
    undefined,
    (step) => steps.push(step),
  );
  assert.equal(steps[1], 'Clicking "Reply all"');
});

test("typed text stays out of the log", async () => {
  await run("x", [[["type", { field: "To", text: "my diary" }]], "Done."]);
  assert.doesNotMatch(fake.logged.join("\n"), /diary/);
  assert.match(fake.logged.join("\n"), /Hands type -> done/);
});

// ---------- The pieces ----------

test("only sites the user named count as named", () => {
  for (const [text, address, expected] of [
    ["open youtube", "https://www.youtube.com/", true],
    ["open youtube", "https://youtube.com/redirect?q=https://a.b", false],
    ["open https://a.example/x?y=1 now", "https://a.example/x?y=1", true],
    ["summarize the report", "https://report.com.de", false],
    ["go to wikipedia.org", "https://en.wikipedia.org/wiki/X", true],
    ["Open www.bbc.co.uk.", "https://www.bbc.co.uk/news", true],
    ["abra o Mercado-Livre", "https://mercado-livre.com.br", true],
    ["open the report", "https://report.xyz", false],
    ["open report.pdf", "https://report.com", false],
    ["open youtube", "https://youtube.com.evil.net", false],
    ["open youtube", "https://evil.net/youtube.com", false],
    ["open youtube", "https://notyoutube.com", false],
    ["open bbc.co.uk", "https://evil.co.uk", false],
    ["hello", "https://[::1]/", false],
    ["hello", "not an address", false],
  ] as const) {
    assert.equal(isSiteNamedBy(text, address), expected, `${text}: ${address}`);
  }
});

test("cards name the app, not the process", () => {
  assert.equal(appName("Notes - Notepad", "notepad"), "Notepad");
  assert.equal(appName("Calculator", "ApplicationFrameHost"), "Calculator");
  assert.equal(appName("", "slack"), "slack");
  const slack = { key: "", app: "slack", window: "general - Slack" };
  assert.deepEqual(
    describePermission({
      ...slack,
      verb: "type and press Enter in",
      label: "Message",
      text: "hi all",
    }),
    {
      message: 'Type this into "Message" in Slack and press Enter?',
      detail: "hi all",
    },
  );
  // Enter alone says what it would send, even when that can't be read.
  const enter = { ...slack, verb: "press", label: "enter", field: "Message" };
  assert.deepEqual(describePermission({ ...enter, text: "secret plan" }), {
    message: 'Press enter in "Message" in Slack?',
    detail: "secret plan",
  });
  assert.match(describePermission({ ...enter, text: "" }).detail, /can't read/);
});

test("steps survive special characters, streaming and old chats", () => {
  const text = 'Clicking "a*b_[c]"';
  assert.deepEqual(splitSteps(startStep(text)).steps, [
    { text, status: "running" },
  ]);
  for (const status of ["done", "failed", "denied", "stopped"] as const) {
    assert.deepEqual(splitSteps(startStep(text) + endStep(status)).steps, [
      { text, status },
    ]);
  }
  assert.equal(splitSteps(outcomeLine("stopped")).outcome, "stopped");
  const old = splitSteps("*▸ Clicking Save*\n\n*▸ Reading notepad*\n\nDone.");
  assert.deepEqual(statuses(old), ["done", "done"]);
  assert.equal(old.answer, "Done.");
  assert.equal(splitSteps("Just *text*.").answer, "Just *text*.");
  // A buddy without that animation leaves its cue in the text.
  const cued = splitSteps(
    `[Processing] ${startStep("a")}${endStep("denied")}${outcomeLine("unfinished")}No.`,
  );
  assert.deepEqual(statuses(cued), ["denied"]);
  assert.equal(cued.outcome, "unfinished");
});

test("a long task fits the model and keeps the newest window", () => {
  const state = (n: number): ToolChatMessage => ({
    role: "tool",
    tool_call_id: String(n),
    content: `Window ${n}\n${"x".repeat(5000)}`,
  });
  const messages: ToolChatMessage[] = [
    { role: "system", content: "s".repeat(2000) },
    { role: "user", content: "old question" },
    { role: "assistant", content: "old answer" },
    { role: "user", content: "the task" },
    state(1),
    state(2),
    state(3),
  ];
  const size = (list: ToolChatMessage[]) =>
    list.reduce((sum, m) => sum + String(m.content).length, 0);

  const fitted = fitMessages(messages, 9000);
  assert.ok(size(fitted) <= 9000);
  assert.equal(fitted.at(-1)!.content, messages.at(-1)!.content);
  assert.match(fitted.at(-3)!.content as string, /^Window 1\n\(older/);
  assert.equal(size(messages), size([...messages]), "the input is untouched");

  const tiny = fitMessages(messages, 4000);
  assert.ok(tiny.some((m) => m.content === "the task"));
  assert.ok(!tiny.some((m) => m.content === "old question"));
  assert.ok(size(tiny) <= 4100);
  assert.deepEqual(fitMessages(messages, 1e6), messages);
});

test("hands are used only where they can work", () => {
  const on = { ...DEFAULT_SETTINGS, handsEnabled: true };
  assert.equal(isHandsActive(on), true);
  assert.equal(isHandsActive({ ...on, aiProvider: "gemini" }), false);
  assert.equal(isHandsActive({ ...on, useHandsInChat: false }), false);
  assert.equal(isHandsActive(DEFAULT_SETTINGS), false);
  const small = (selectedModel: string) =>
    isModelTooSmallForHands({ ...on, selectedModel });
  assert.equal(small("Gemma 3 (1B)"), true);
  assert.equal(small("Qwen3 (4B)"), false);
  assert.equal(small("my-model.gguf"), false);
});

test("the buddy stands beside its target, never over it", () => {
  const area: Box = { x: 0, y: 0, width: 1920, height: 1040 };
  const window = { width: 345, height: 440 };
  const character = { width: 125, height: 100 };
  const overlap = (a: Box, b: Box) =>
    a.x < b.x + b.width &&
    b.x < a.x + a.width &&
    a.y < b.y + b.height &&
    b.y < a.y + a.height;

  for (let x = 0; x <= 1840; x += 80) {
    for (let y = 0; y <= 1000; y += 50) {
      const target = { x, y, width: 80, height: 30 };
      const place = placeBuddy(target, window, character, area);
      assert.ok(place, `no place for ${x},${y}`);
      const body = {
        x: place.x + 220,
        y: place.y + 340,
        ...character,
      };
      const balloon = { x: place.x, y: place.y, width: 345, height: 340 };
      assert.ok(!overlap(body, target) && !overlap(balloon, target));
      assert.ok(place.x >= 0 && place.x + 345 <= 1920);
      assert.ok(place.y >= 0 && place.y + 440 <= 1040);
    }
  }
  const middle = { x: 900, y: 600, width: 80, height: 30 };
  assert.equal(placeBuddy(middle, window, character, area)?.direction, "left");
  assert.equal(placeBuddy(area, window, character, area), null);
});

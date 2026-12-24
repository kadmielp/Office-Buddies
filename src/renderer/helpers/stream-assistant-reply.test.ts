import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";

import { toggleHands, toggleKnowledge } from "../../shared/knowledge";
import { DEFAULT_SETTINGS, SettingsState } from "../../shared/shared-state";

// What the app has saved, and what was sent to the model.
let saved: SettingsState;
let sent: any[] = [];
let aborted = false;
(globalThis as any).fakeClippyApi = {
  // A round trip to the main process, not an instant answer.
  getFullState: async () => {
    const settings = { ...saved };
    await new Promise((resolve) => setTimeout(resolve, 5));
    return { models: {}, settings };
  },
  getDynamicKnowledgeContext: async () => ({
    promptContext: "PAGE-SECRET",
    references: [] as unknown[],
  }),
  abortRemoteProvider: () => {
    aborted = true;
  },
  promptRemoteProvider: (payload: any) => {
    sent.push(payload);
    payload.onChunk("Sure.");
    payload.onDone();
  },
};

const { streamAssistantReply } =
  require("./stream-assistant-reply") as typeof import("./stream-assistant-reply");
const { abortProviderRequest } =
  require("../ai-provider-client") as typeof import("../ai-provider-client");

const history = [
  { id: "1", sender: "user", content: "what is it?", createdAt: 0 },
  {
    id: "2",
    sender: "clippy",
    content: "ANSWER-SECRET",
    createdAt: 0,
    usedKnowledge: true,
  },
  { id: "3", sender: "user", content: "say that again", createdAt: 0 },
] as any;

const ask = (chat: "chat" | "mini", requestUUID = "r") =>
  streamAssistantReply({
    chat,
    selectedAgent: "Clippy",
    history,
    input: "say that again",
    requestUUID,
    onChunk: () => {},
  });

beforeEach(() => {
  sent = [];
  aborted = false;
  saved = {
    ...DEFAULT_SETTINGS,
    aiProvider: "openai",
    handsEnabled: true,
    useHandsInChat: false,
    useKnowledgeInChat: true,
    knowledgeFiles: [
      { id: "f", name: "a.txt", previewText: "FILE-SECRET" } as any,
    ],
  };
});

for (const chat of ["chat", "mini"] as const) {
  test(`${chat}: Knowledge goes out while it is on, without the PC`, async () => {
    const reply = await ask(chat);
    assert.match(sent[0].systemPrompt, /FILE-SECRET[\s\S]*PAGE-SECRET/);
    assert.match(JSON.stringify(sent[0].history), /ANSWER-SECRET/);
    assert.equal(sent[0].hands, false);
    assert.equal(reply.usedKnowledge, true);
  });

  test(`${chat}: a switch clicked just before sending counts`, async () => {
    // Nothing is drawn in between: the request must go by what is saved.
    saved = { ...saved, ...toggleKnowledge(saved, chat) };
    const reply = await ask(chat);
    assert.doesNotMatch(JSON.stringify(sent[0]), /SECRET/);
    assert.equal(sent[0].hands, false);
    assert.equal(reply.usedKnowledge, false);

    saved = { ...saved, ...toggleHands(saved) };
    await ask(chat);
    assert.doesNotMatch(JSON.stringify(sent[1]), /SECRET/);
    assert.equal(sent[1].hands, true);
  });
}

test("stopping while the switches are read sends nothing", async () => {
  const reply = ask("chat", "stop-me");
  abortProviderRequest(saved, "stop-me");
  assert.equal((await reply).content, "");
  assert.equal(sent.length, 0);
  assert.equal(aborted, true);
});

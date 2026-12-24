import assert from "node:assert/strict";
import { test } from "node:test";

import { isHandsActive } from "./computer-use";
import {
  getKnowledgeNotice,
  isKnowledgeActive,
  setHandsEnabled,
  toggleHands,
  toggleKnowledge,
  withoutKnowledgeAnswers,
} from "./knowledge";
import { DEFAULT_SETTINGS, SettingsState } from "./shared-state";

const file = { id: "1", name: "a.txt" } as any;
const withFile: SettingsState = { ...DEFAULT_SETTINGS, knowledgeFiles: [file] };
const both: SettingsState = { ...withFile, handsEnabled: true };

test("Knowledge starts off in the main chat and on in the mini chat", () => {
  assert.equal(isKnowledgeActive(withFile, "chat"), false);
  assert.equal(isKnowledgeActive(withFile, "mini"), true);
  const empty = { ...DEFAULT_SETTINGS, useKnowledgeInChat: true };
  assert.equal(isKnowledgeActive(empty, "chat"), false);
});

test("Knowledge and the PC are never on together, whatever is saved", () => {
  const options = [undefined, true, false];
  for (const aiProvider of ["local", "openai", "gemini"] as const)
    for (const handsEnabled of options)
      for (const useHandsInChat of options)
        for (const useKnowledgeInChat of options)
          for (const useKnowledgeInMiniChat of options) {
            const saved: SettingsState = {
              ...withFile,
              aiProvider,
              handsEnabled,
              useHandsInChat,
              useKnowledgeInChat,
              useKnowledgeInMiniChat,
            };
            for (const chat of ["chat", "mini"] as const) {
              const states = [
                saved,
                { ...saved, ...toggleHands(saved) },
                { ...saved, ...toggleKnowledge(saved, chat) },
              ];
              for (const state of states) {
                assert.ok(
                  !(isHandsActive(state) && isKnowledgeActive(state, chat)),
                  JSON.stringify(state),
                );
              }
              // A click always does what the switch says.
              assert.equal(
                isKnowledgeActive(states[2], chat),
                !isKnowledgeActive(saved, chat),
              );
              if (isHandsActive({ ...saved, useHandsInChat: true })) {
                assert.equal(isHandsActive(states[1]), !isHandsActive(saved));
              }
            }
          }
});

test("turning the PC off does not turn Knowledge on by itself", () => {
  const off = { ...both, ...toggleHands(both) };
  assert.equal(isHandsActive(off), false);
  assert.equal(isKnowledgeActive(off, "mini"), false);
  assert.equal(isKnowledgeActive(off, "chat"), false);
});

test("one switch never turns on another one", () => {
  // Both Knowledge switches look off here, only because the PC is on.
  const main = { ...both, ...toggleKnowledge(both, "chat") };
  assert.equal(isKnowledgeActive(main, "chat"), true);
  assert.equal(isKnowledgeActive(main, "mini"), false);
  const without = { ...both, ...setHandsEnabled(both, false) };
  assert.equal(isKnowledgeActive(without, "mini"), false);
  // With the PC off, each chat keeps its own choice.
  const kept = { ...withFile, ...toggleKnowledge(withFile, "chat") };
  assert.equal(isKnowledgeActive(kept, "mini"), true);
});

test("using the PC before adding files keeps the mini chat's default", () => {
  let settings: SettingsState = { ...DEFAULT_SETTINGS, handsEnabled: true };
  settings = { ...settings, ...toggleHands(settings) };
  settings = { ...settings, knowledgeFiles: [file] };
  assert.equal(isKnowledgeActive(settings, "mini"), true);
});

test("changing to a provider without app support doesn't either", () => {
  assert.equal(
    isKnowledgeActive({ ...both, aiProvider: "gemini" }, "mini"),
    false,
  );
});

test("using Knowledge first doesn't keep the PC off for later", () => {
  const changes = toggleKnowledge(withFile, "chat");
  assert.ok(!("useHandsInChat" in changes));
});

test("earlier answers from Knowledge are left out while it is off", () => {
  const history = [
    { sender: "user", content: "what is the code name?" },
    { sender: "clippy", content: "BLUE-HERON", usedKnowledge: true },
    { sender: "clippy", content: "HERON (old)", references: [{} as any] },
    { sender: "clippy", content: "Hello", references: [] },
  ] as const;
  const seen = withoutKnowledgeAnswers(history as any);
  assert.doesNotMatch(JSON.stringify(seen), /HERON/);
  assert.equal(seen.length, 4);
  assert.equal(seen[3].content, "Hello");
});

test("the notice names who gets the content, only when someone does", () => {
  const on = { ...withFile, useKnowledgeInChat: true };
  const notice = (aiProvider: SettingsState["aiProvider"]) =>
    getKnowledgeNotice({ ...on, aiProvider }, "chat");
  assert.equal(notice("local"), null);
  assert.match(notice("openai")!, /sent to OpenAI/);
  assert.match(notice("gemini")!, /sent to Google/);
  assert.match(notice("hermes")!, /sent to Hermes/);
  assert.equal(
    getKnowledgeNotice({ ...withFile, aiProvider: "openai" }, "chat"),
    null,
  );
});

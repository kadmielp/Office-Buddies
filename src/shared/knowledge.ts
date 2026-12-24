import { getProviderLabel } from "./agent-harness";
import type { MessageRecord } from "../types/interfaces";
import type { SettingsState } from "./shared-state";
import { isHandsActive } from "./computer-use";

// Knowledge (the user's files, Notion, Confluence) and "Use this PC" never work
// on the same message: a web page the buddy reads could talk it into typing
// private notes somewhere.

export type KnowledgeChat = "chat" | "mini";

const SETTING = {
  chat: "useKnowledgeInChat",
  mini: "useKnowledgeInMiniChat",
} as const;

export function hasKnowledge(settings: SettingsState): boolean {
  return (
    (settings.knowledgeFiles?.length || 0) > 0 ||
    (settings.knowledgeSources?.length || 0) > 0
  );
}

function isHandsOn(settings: SettingsState): boolean {
  return !!settings.handsEnabled && settings.useHandsInChat !== false;
}

// Off in the main chat and on in the mini chat unless the user says otherwise.
// "Use this PC" wins if both are on. That goes by its switch, not by whether the
// provider can do it, so changing provider never turns Knowledge on by itself.
export function isKnowledgeActive(
  settings: SettingsState,
  chat: KnowledgeChat,
): boolean {
  const isOn = settings[SETTING[chat]] ?? chat === "mini";
  return hasKnowledge(settings) && isOn && !isHandsOn(settings);
}

// The switches, saved together so that no message is sent halfway.
export type ChatSwitchChanges = Pick<
  SettingsState,
  | "handsEnabled"
  | "useHandsInChat"
  | "useKnowledgeInChat"
  | "useKnowledgeInMiniChat"
>;

// Knowledge that is off only because the PC is on must stay off when the PC goes
// off. Without any Knowledge there is no switch, so nothing was chosen yet.
function keepKnowledgeOff(settings: SettingsState): ChatSwitchChanges {
  return hasKnowledge(settings)
    ? { useKnowledgeInChat: false, useKnowledgeInMiniChat: false }
    : {};
}

export function toggleKnowledge(
  settings: SettingsState,
  chat: KnowledgeChat,
): ChatSwitchChanges {
  const turnOn = !isKnowledgeActive(settings, chat);
  return {
    ...(turnOn && isHandsOn(settings)
      ? { ...keepKnowledgeOff(settings), useHandsInChat: false }
      : {}),
    [SETTING[chat]]: turnOn,
  };
}

export function toggleHands(settings: SettingsState): ChatSwitchChanges {
  return {
    ...keepKnowledgeOff(settings),
    useHandsInChat: !isHandsActive(settings),
  };
}

// Computer use as a whole, in Settings > Advanced.
export function setHandsEnabled(
  settings: SettingsState,
  handsEnabled: boolean,
): ChatSwitchChanges {
  return {
    ...(isHandsOn(settings) ? keepKnowledgeOff(settings) : {}),
    handsEnabled,
  };
}

// Earlier answers can quote the user's Knowledge too. While it is off they stay
// out of what is sent: the model may be another one now, or able to use the PC,
// and could repeat them. (Older chats only have the references to go by.)
export function withoutKnowledgeAnswers<
  T extends Pick<
    MessageRecord,
    "sender" | "content" | "usedKnowledge" | "references"
  >,
>(history: T[]): T[] {
  return history.map((message) =>
    message.sender === "clippy" &&
    (message.usedKnowledge || (message.references?.length ?? 0) > 0)
      ? {
          ...message,
          content: "(An answer from the user's Knowledge, which is off now.)",
        }
      : message,
  );
}

// Says where the user's content goes, unless it stays on this PC.
export function getKnowledgeNotice(
  settings: SettingsState,
  chat: KnowledgeChat,
): string | null {
  const provider = settings.aiProvider || "local";
  return provider !== "local" && isKnowledgeActive(settings, chat)
    ? `Parts of your Knowledge are sent to ${getProviderLabel(provider)} with each message.`
    : null;
}

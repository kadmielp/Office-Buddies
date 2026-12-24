import { getChatAnimationKeys } from "../agent-packs";
import {
  createAnimationResolver,
  parseAnimationContent,
} from "./animation-keys";
import { buildSessionSystemPrompt } from "../prompt-helpers";
import {
  prepareUnlessAborted,
  promptStreamingWithProvider,
} from "../ai-provider-client";
import { clippyApi } from "../clippyApi";
import { Message } from "../features/chat/Message";
import { isHandsActive } from "../../shared/computer-use";
import {
  isKnowledgeActive,
  KnowledgeChat,
  withoutKnowledgeAnswers,
} from "../../shared/knowledge";
import {
  DynamicKnowledgeContextResult,
  MessageReference,
} from "../../types/interfaces";

type StreamAssistantReplyArgs = {
  // Which chat asks: each has its own Knowledge switch.
  chat: KnowledgeChat;
  selectedAgent: string;
  history: Message[];
  input: string;
  requestUUID: string;
  onResponding?: () => void;
  onChunk: (content: string) => void;
  onAnimationKey?: (animationKey: string) => void;
};

export async function streamAssistantReply({
  chat,
  selectedAgent,
  history,
  input,
  requestUUID,
  onResponding,
  onChunk,
  onAnimationKey,
}: StreamAssistantReplyArgs): Promise<{
  content: string;
  references: MessageReference[];
  usedKnowledge?: boolean;
}> {
  // Asked for here rather than taken from the screen: a switch clicked just before
  // sending is saved by now, but may not have been drawn yet.
  const state = await prepareUnlessAborted(
    requestUUID,
    clippyApi.getFullState(),
  );
  if (!state) return { content: "", references: [] };

  const knowledgeEnabled = isKnowledgeActive(state.settings, chat);
  const settings = {
    ...state.settings,
    useKnowledgeAtStart: knowledgeEnabled,
  };

  let knowledgeContextResult: DynamicKnowledgeContextResult = {
    promptContext: "",
    references: [],
  };
  if (knowledgeEnabled) {
    try {
      const result = await prepareUnlessAborted(
        requestUUID,
        clippyApi.getDynamicKnowledgeContext(input, { enabled: true }),
      );
      if (!result) {
        return { content: "", references: [] };
      }
      knowledgeContextResult = result;
    } catch (error) {
      console.error("Unable to load dynamic knowledge context", error);
    }
  }
  const systemPrompt = buildSessionSystemPrompt(
    settings,
    selectedAgent || "Clippy",
    knowledgeContextResult.promptContext,
  );
  const response = promptStreamingWithProvider({
    settings,
    systemPrompt,
    // Leave out failed or stopped requests the user moved on from: the
    // provider would join them to the new one and carry them out.
    history: (knowledgeEnabled
      ? history
      : withoutKnowledgeAnswers(history)
    ).filter(
      (message, index) =>
        message.sender !== "user" || history[index + 1]?.sender !== "user",
    ),
    input,
    requestUUID,
    hands: isHandsActive(settings),
  });

  const resolve = createAnimationResolver(getChatAnimationKeys(selectedAgent));
  let fullContent = "";
  let filteredContent = "";
  let emittedKeys = 0;

  const refresh = (final: boolean) => {
    const parsed = parseAnimationContent(fullContent, resolve, { final });
    filteredContent = parsed.text;
    for (; emittedKeys < parsed.keys.length; emittedKeys++) {
      onAnimationKey?.(parsed.keys[emittedKeys]);
    }
  };

  for await (const chunk of response) {
    if (fullContent === "") {
      onResponding?.();
    }

    fullContent += chunk;
    refresh(false);
    onChunk(filteredContent);
  }

  refresh(true);
  onChunk(filteredContent);

  return {
    content: filteredContent,
    references: knowledgeContextResult.references,
    usedKnowledge: knowledgeEnabled,
  };
}

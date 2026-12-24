import { useEffect, useRef, useState } from "react";

import { Message } from "./Message";
import { ChatInput } from "./ChatInput";
import { ModelStatusField } from "./ModelStatusField";
import { CONTINUE_PROMPT } from "./ReplyContent";
import { isHandsActive, splitSteps } from "../../../shared/computer-use";
import { useHandsTask } from "../../helpers/hands-task";
import { useChat } from "../../contexts/ChatContext";
import { useSharedState } from "../../contexts/SharedStateContext";
import { useBubbleView } from "../../contexts/BubbleViewContext";
import { abortProviderRequest } from "../../ai-provider-client";
import { streamAssistantReply } from "../../helpers/stream-assistant-reply";
import { useBuddyRequest } from "../../helpers/buddy-request";
import { AgentQueueCard } from "../agents/AgentQueueCard";

export function Chat() {
  const { settings } = useSharedState();
  const {
    setAnimationKey,
    setStatus,
    status,
    messages,
    addMessage,
    isModelLoaded,
    reply,
    setReply,
  } = useChat();
  const { setCurrentView } = useBubbleView();
  const transcriptRef = useRef<HTMLDivElement>(null);
  const buddyRequest = useBuddyRequest();
  const handsTask = useHandsTask();
  const [streamingMessageContent, setStreamingMessageContent] =
    useState<string>("");

  // Keep the newest message in view, like a messenger transcript.
  useEffect(() => {
    const transcript = transcriptRef.current;

    if (transcript) {
      transcript.scrollTop = transcript.scrollHeight;
    }
  }, [messages, streamingMessageContent, status]);

  const agentName = settings.selectedAgent || "Clippy";
  const statusText = !isModelLoaded
    ? "Waiting for a model to load..."
    : buddyRequest
      ? `${agentName} is waiting for your answer`
      : handsTask
        ? `${agentName} is using ${handsTask.app || "this PC"}...`
        : status === "thinking"
          ? `${agentName} is thinking...`
          : status === "responding"
            ? `${agentName} is typing a message...`
            : "Ready";

  const lastUserIndex = messages
    .map(({ sender }) => sender)
    .lastIndexOf("user");
  // Set until the last user message is answered.
  const lastReply =
    reply && reply.userMessageId === messages[lastUserIndex]?.id ? reply : null;
  const isBusy = status === "thinking" || status === "responding";
  // Model loading can add its own notice after the unanswered message.
  const showNoReply =
    status === "idle" &&
    lastUserIndex >= 0 &&
    (lastReply ? !lastReply.pending : lastUserIndex === messages.length - 1);

  const handleAbortMessage = () => {
    if (reply?.pending) {
      abortProviderRequest(settings, reply.requestUUID);
      setReply({ ...reply, stopped: true });
    }
  };

  const handleSendMessage = async (message: string) => {
    if (status !== "idle") {
      return;
    }

    const userMessage: Message = {
      id: crypto.randomUUID(),
      content: message,
      sender: "user",
      createdAt: Date.now(),
    };

    await requestReply([...messages, userMessage], userMessage);
  };

  const handleRetry = () => requestReply(messages.slice(0, lastUserIndex + 1));

  // Sends and retries. A new message is passed to be added here, so that the
  // status is already busy when it first renders.
  const requestReply = async (history: Message[], newMessage?: Message) => {
    const userMessage = history[history.length - 1];
    const requestUUID = crypto.randomUUID();
    const finishReply = (error: string) =>
      setReply(
        (current) =>
          current &&
          (current.requestUUID === requestUUID
            ? { ...current, pending: false, error }
            : current),
      );

    setStreamingMessageContent("");
    setStatus("thinking");
    setReply({ userMessageId: userMessage.id, requestUUID, pending: true });
    if (newMessage) {
      addMessage(newMessage);
    }

    try {
      const reply = await streamAssistantReply({
        chat: "chat",
        selectedAgent: settings.selectedAgent || "Clippy",
        history,
        input: userMessage.content || "",
        requestUUID,
        onResponding: () => setStatus("responding"),
        onChunk: (content) => setStreamingMessageContent(content),
        onAnimationKey: (animationKey) => setAnimationKey(animationKey),
      });

      // An abort also ends up here, possibly with no text at all.
      if (!reply.content.trim()) {
        finishReply("The model returned an empty reply.");
        return;
      }

      const { steps, outcome } = splitSteps(reply.content);
      if (outcome === "stopped" && steps.length === 0) {
        // Stopped from the balloon or the shortcut before it did anything.
        setReply(
          (current) => current && { ...current, pending: false, stopped: true },
        );
        return;
      }

      // Once streaming is complete, add the full message to the messages array
      // and clear the streaming message.
      const assistantMessage: Message = {
        id: crypto.randomUUID(),
        content: reply.content,
        sender: "clippy",
        createdAt: Date.now(),
        references: reply.references,
        usedKnowledge: reply.usedKnowledge,
      };

      addMessage(assistantMessage);
      setReply(null);
    } catch (error) {
      console.error(error);

      finishReply(
        error instanceof Error
          ? error.message
          : "Unknown error while contacting remote provider.",
      );
    } finally {
      setStreamingMessageContent("");
      setStatus("idle");
    }
  };

  return (
    <div className="chat-container">
      <div className="chat-transcript" ref={transcriptRef}>
        {messages.map((message, index) => (
          <Message
            key={message.id}
            message={message}
            onContinue={
              index === messages.length - 1 && status === "idle"
                ? () => handleSendMessage(CONTINUE_PROMPT)
                : undefined
            }
          />
        ))}
        {messages.length === 0 && !isBusy && (
          <BuddyChoices
            text="What would you like to do?"
            choices={[
              ...(isHandsActive(settings)
                ? [
                    {
                      label: "Turn on night light",
                      onClick: () => handleSendMessage("Turn on night light."),
                      disabled: !isModelLoaded || status !== "idle",
                    },
                  ]
                : []),
              {
                label: "Write a letter",
                onClick: () => handleSendMessage("Help me write a letter."),
                disabled: !isModelLoaded || status !== "idle",
              },
              {
                label: "Plan my day",
                onClick: () => handleSendMessage("Help me plan my day."),
                disabled: !isModelLoaded || status !== "idle",
              },
              {
                label: "Connect my coding agents",
                onClick: () => setCurrentView("settings-agents"),
              },
              {
                label: "Choose a model",
                onClick: () => setCurrentView("settings-model"),
              },
            ]}
          />
        )}
        {showNoReply && (
          <BuddyChoices
            text={lastReply?.stopped ? "Stopped." : "I couldn't get a reply."}
            detail={lastReply?.stopped ? undefined : lastReply?.error}
            choices={[
              {
                label: "Try again",
                onClick: handleRetry,
                disabled: !isModelLoaded,
              },
              {
                label: "Model settings",
                onClick: () => setCurrentView("settings-model"),
              },
            ]}
          />
        )}
        {status === "responding" && (
          <Message
            message={{
              id: "streaming",
              content: streamingMessageContent,
              sender: "clippy",
              createdAt: Date.now(),
            }}
          />
        )}
      </div>
      {buddyRequest && (
        <div className="chat-buddy-request">
          <AgentQueueCard
            item={buddyRequest}
            position={1}
            total={1}
            onPrevious={() => {}}
            onNext={() => {}}
          />
        </div>
      )}
      <ChatInput onSend={handleSendMessage} onAbort={handleAbortMessage} />
      <div className="status-bar chat-status-bar">
        <p className="status-bar-field">{statusText}</p>
        <ModelStatusField />
      </div>
    </div>
  );
}

// A buddy balloon with bullet options. Rendered only, never saved to the chat.
function BuddyChoices({
  text,
  detail,
  choices,
}: {
  text: string;
  detail?: string;
  choices: { label: string; onClick: () => void; disabled?: boolean }[];
}) {
  return (
    <Message
      message={{
        id: "buddy-choices",
        sender: "clippy",
        createdAt: 0,
        children: (
          <>
            <p>{text}</p>
            {detail && <p>{detail}</p>}
            <div className="chat-message-actions">
              {choices.map(({ label, onClick, disabled }) => (
                <button
                  key={label}
                  type="button"
                  className="chat-message-action"
                  onClick={onClick}
                  disabled={disabled}
                >
                  <span className="chat-message-action-dot" />
                  {label}
                </button>
              ))}
            </div>
          </>
        ),
      }}
    />
  );
}

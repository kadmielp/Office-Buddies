import { useCallback, useState } from "react";

import { clippyApi } from "../../clippyApi";
import { Chat } from "../chat/Chat";
import { Settings } from "../settings/Settings";
import { useBubbleView } from "../../contexts/BubbleViewContext";
import { Chats } from "../chat/Chats";
import { useChat } from "../../contexts/ChatContext";
import { useSharedState } from "../../contexts/SharedStateContext";
import loadingGif from "../../../../assets/loading.gif";

export function Bubble() {
  const { currentView, setCurrentView } = useBubbleView();
  const {
    setIsChatWindowOpen,
    isStartingNewChat,
    startNewChat,
    messages,
    status,
    reply,
  } = useChat();
  const { settings } = useSharedState();
  const [isMaximized, setIsMaximized] = useState(false);

  let content = null;

  if (currentView === "chat") {
    content = <Chat />;
  } else if (
    currentView.startsWith("settings") ||
    currentView === "assistant-gallery"
  ) {
    content = <Settings onClose={() => setCurrentView("chat")} />;
  } else if (currentView === "chats") {
    content = <Chats onClose={() => setCurrentView("chat")} />;
  }

  const isSettingsView =
    currentView.startsWith("settings") || currentView === "assistant-gallery";
  const showAssistantHeaderShortcuts = true;
  const isOptionsSelected = isSettingsView;
  const isChatsSelected = currentView === "chats";

  // A reply still running would be appended to the new chat, and an empty chat
  // is already new. Loading a model resets status, so check the reply as well.
  const isNewChatDisabled =
    isStartingNewChat ||
    !!reply?.pending ||
    status === "thinking" ||
    status === "responding" ||
    messages.length === 0;

  const handleChatsClick = useCallback(() => {
    if (currentView !== "chats") {
      setCurrentView("chats");
    }
  }, [setCurrentView, currentView]);

  const handleOptionsClick = useCallback(() => {
    if (!isSettingsView) {
      setCurrentView("settings-general");
    }
  }, [isSettingsView, setCurrentView]);

  return (
    <div
      className="bubble-container window bubble-window"
      aria-busy={isStartingNewChat}
    >
      <div className="app-drag title-bar">
        <div className="title-bar-text">
          Chat with {settings.selectedAgent || "Clippy"}
        </div>
        <div className="title-bar-controls app-no-drag">
          <div className="bubble-title-shortcuts">
            {showAssistantHeaderShortcuts && (
              <>
                {currentView === "chat" ? (
                  <button
                    key="new-chat"
                    disabled={isNewChatDisabled}
                    onClick={() => startNewChat()}
                  >
                    New chat
                  </button>
                ) : (
                  <button key="back" onClick={() => setCurrentView("chat")}>
                    Back
                  </button>
                )}
                <button
                  className={isChatsSelected ? "header-tab-active" : undefined}
                  aria-pressed={isChatsSelected}
                  onClick={handleChatsClick}
                >
                  Chats
                </button>
                <button
                  className={
                    isOptionsSelected ? "header-tab-active" : undefined
                  }
                  aria-pressed={isOptionsSelected}
                  onClick={handleOptionsClick}
                >
                  Options
                </button>
              </>
            )}
          </div>
          <button
            aria-label="Minimize"
            onClick={() => clippyApi.minimizeChatWindow()}
          ></button>
          <button
            aria-label={isMaximized ? "Restore" : "Maximize"}
            onClick={() => {
              clippyApi.maximizeChatWindow();
              setIsMaximized(!isMaximized);
            }}
          ></button>
          <button
            aria-label="Close"
            onClick={() => setIsChatWindowOpen(false)}
          ></button>
        </div>
      </div>
      <div
        className={`window-content bubble-window-content${
          currentView === "chat" ? " is-chat" : ""
        }`}
      >
        {content}
      </div>
      {isStartingNewChat && (
        <div className="bubble-loading-overlay">
          <div className="bubble-loading-card">
            <img
              className="bubble-loading-image"
              src={loadingGif}
              alt="Loading model"
            />
            <span>Preparing new chat...</span>
          </div>
        </div>
      )}
    </div>
  );
}


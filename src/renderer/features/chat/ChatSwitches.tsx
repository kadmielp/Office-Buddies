import {
  isHandsActive,
  isToolCapableProvider,
} from "../../../shared/computer-use";
import {
  getKnowledgeNotice,
  hasKnowledge,
  isKnowledgeActive,
  KnowledgeChat,
  toggleHands,
  toggleKnowledge,
} from "../../../shared/knowledge";
import { clippyApi } from "../../clippyApi";
import { useSharedState } from "../../contexts/SharedStateContext";

// What the next message may use: apps on this PC, or the user's Knowledge.
// Only one at a time. Each shows once it is set up in the settings, which also
// say when the chosen provider can't use apps.
export function ChatSwitches({
  chat,
  disabled = false,
  className = "",
}: {
  chat: KnowledgeChat;
  disabled?: boolean;
  className?: string;
}) {
  const { settings } = useSharedState();
  const showHands =
    !!settings.handsEnabled &&
    isToolCapableProvider(settings.aiProvider || "local");
  const showKnowledge = hasKnowledge(settings);
  if (!showHands && !showKnowledge) return null;

  const buddy = settings.selectedAgent || "Clippy";
  const hands = isHandsActive(settings);
  const knowledge = isKnowledgeActive(settings, chat);
  const notice = getKnowledgeNotice(settings, chat);

  return (
    <div className={className}>
      <div className="buddy-mini-chat-options">
        {showHands && (
          <Switch
            label="Use this PC"
            active={hands}
            disabled={disabled}
            title={
              hands
                ? `${buddy} can use apps on this PC when you ask`
                : `${buddy} doesn't touch your apps.${knowledge ? " Turning this on turns Knowledge off." : ""}`
            }
            onClick={() => clippyApi.setChatSwitches(toggleHands(settings))}
          />
        )}
        {showKnowledge && (
          <Switch
            label="Knowledge"
            active={knowledge}
            disabled={disabled}
            title={
              knowledge
                ? `${buddy} answers from your files and connected sources`
                : `${buddy} doesn't look at your files and connected sources.${hands ? " Turning this on turns Use this PC off." : ""}`
            }
            onClick={() =>
              clippyApi.setChatSwitches(toggleKnowledge(settings, chat))
            }
          />
        )}
      </div>
      {notice && (
        <p className="chat-switches-notice" role="status">
          {notice}
        </p>
      )}
    </div>
  );
}

function Switch({
  label,
  active,
  disabled,
  title,
  onClick,
}: {
  label: string;
  active: boolean;
  disabled: boolean;
  title: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className={`buddy-mini-chat-option-pill${active ? " is-active" : ""}`}
      aria-pressed={active}
      disabled={disabled}
      title={title}
      onClick={onClick}
    >
      <span
        className={`buddy-mini-chat-option-indicator${active ? " is-active" : ""}`}
        aria-hidden="true"
      />
      <span>{label}</span>
    </button>
  );
}

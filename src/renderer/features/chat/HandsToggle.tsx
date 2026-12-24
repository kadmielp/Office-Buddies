import {
  isHandsActive,
  isToolCapableProvider,
} from "../../../shared/computer-use";
import { clippyApi } from "../../clippyApi";
import { useSharedState } from "../../contexts/SharedStateContext";

// Says whether the next message may use the PC, and switches it. Shown only
// once computer use is on in Settings > Advanced, which also says when the chosen
// provider can't do it.
export function HandsToggle({ disabled = false }: { disabled?: boolean }) {
  const { settings } = useSharedState();
  if (
    !settings.handsEnabled ||
    !isToolCapableProvider(settings.aiProvider || "local")
  ) {
    return null;
  }

  const active = isHandsActive(settings);
  const buddy = settings.selectedAgent || "Clippy";

  return (
    <button
      type="button"
      className={`buddy-mini-chat-option-pill${active ? " is-active" : ""}`}
      aria-pressed={active}
      disabled={disabled}
      title={
        active
          ? `${buddy} can use apps on this PC when you ask`
          : `${buddy} only chats and doesn't touch your apps`
      }
      onClick={() => clippyApi.setState("settings.useHandsInChat", !active)}
    >
      <span
        className={`buddy-mini-chat-option-indicator${active ? " is-active" : ""}`}
        aria-hidden="true"
      />
      <span>Use this PC</span>
    </button>
  );
}

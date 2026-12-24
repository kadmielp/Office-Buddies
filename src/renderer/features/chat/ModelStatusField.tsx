import { useBubbleView } from "../../contexts/BubbleViewContext";
import { useSharedState } from "../../contexts/SharedStateContext";
import { formatModelName } from "../../helpers/format-model-name";
import { getProviderLabel } from "../../../shared/agent-harness";

export function ModelStatusField() {
  const { settings } = useSharedState();
  const { setCurrentView } = useBubbleView();
  const provider = settings.aiProvider || "local";
  const model =
    provider === "local" ? settings.selectedModel : settings.remoteModel;
  let label: string;

  if (provider === "local") {
    label = model ? `${formatModelName(model)} · Local` : "No model selected";
  } else {
    const providerLabel = getProviderLabel(provider);
    label = model ? `${model} · ${providerLabel}` : providerLabel;
  }

  return (
    <button
      type="button"
      className="status-bar-field chat-status-bar-provider"
      title={model ? `${model} - Change model` : "Change model"}
      onClick={() => setCurrentView("settings-model")}
    >
      {label}
    </button>
  );
}

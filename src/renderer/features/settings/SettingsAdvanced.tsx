import { useEffect, useState } from "react";

import { clippyApi } from "../../clippyApi";
import { useSharedState } from "../../contexts/SharedStateContext";
import { useChat } from "../../contexts/ChatContext";
import { Checkbox } from "../../ui/Checkbox";
import { SettingsVoice } from "./SettingsVoice";
import {
  HANDS_STOP_SHORTCUT,
  isModelTooSmallForHands,
  isToolCapableProvider,
} from "../../../shared/computer-use";
import { setHandsEnabled } from "../../../shared/knowledge";
import { getThemeIcons } from "../../theme/theme";

export const SettingsAdvanced: React.FC = () => {
  const { settings, models } = useSharedState();
  const { setAnimationKey } = useChat();
  const themeIcons = getThemeIcons(settings.uiDesign);
  const isWindows = navigator.userAgent.toLowerCase().includes("windows");
  const isStartupSupported = isWindows && window.location.protocol === "file:";
  const soundEnabled = !settings.disableSound;
  const downloadedLocalModelCount = Object.values(models).filter(
    (model) => model.downloaded,
  ).length;
  const hasDownloadedLocalModels = downloadedLocalModelCount > 0;
  const [handsAvailable, setHandsAvailable] = useState(false);
  const handsProblem = !settings.handsEnabled
    ? null
    : !isToolCapableProvider(settings.aiProvider || "local")
      ? "The selected AI provider can't use apps, so your buddy will only chat. Choose another in Options > Model."
      : isModelTooSmallForHands(settings)
        ? `${settings.selectedModel} is too small to use apps reliably. Choose a model of 4B or more, such as Qwen3 (4B), or OpenAI.`
        : null;

  useEffect(() => {
    if (isWindows) {
      void clippyApi.isHandsAvailable().then(setHandsAvailable);
    }
  }, [isWindows]);

  const handleDeleteAllModels = async () => {
    if (!hasDownloadedLocalModels) {
      return;
    }

    if (
      !confirm(
        "Are you sure you want to delete all downloaded local models? This cannot be undone.",
      )
    ) {
      return;
    }

    await clippyApi.deleteAllModels();
    setAnimationKey("");
    window.setTimeout(() => {
      setAnimationKey("EmptyTrash");
    }, 0);
  };

  return (
    <div>
      {isWindows && (
        <fieldset>
          <legend>Computer use (preview)</legend>
          <Checkbox
            id="handsEnabled"
            label={`Let ${settings.selectedAgent || "Clippy"} use apps on this PC`}
            checked={!!settings.handsEnabled}
            disabled={!handsAvailable}
            onChange={(checked) => {
              clippyApi.setChatSwitches(setHandsEnabled(settings, checked));
            }}
          />
          {handsAvailable ? (
            <>
              <p>
                In chat, your buddy can open apps and settings, read windows,
                click and type. It never types into password or card fields.
                Press {HANDS_STOP_SHORTCUT} in any app to stop it.
              </p>
              {handsProblem && (
                <p role="status">
                  <strong>{handsProblem}</strong>
                </p>
              )}
              <div className="field-row">
                <label htmlFor="handsAsk">Ask me first:</label>
                <select
                  id="handsAsk"
                  value={settings.handsAsk ?? "risky"}
                  disabled={!settings.handsEnabled}
                  onChange={(event) =>
                    clippyApi.setState("settings.handsAsk", event.target.value)
                  }
                >
                  <option value="risky">
                    Before risky actions (recommended)
                  </option>
                  <option value="always">Before every action</option>
                  <option value="never">Never</option>
                </select>
              </div>
              <p style={{ marginBottom: 0 }}>
                {settings.handsAsk === "never"
                  ? "Your buddy will delete, send, buy and open web pages without asking. Text in a window or web page could trick it into doing that."
                  : settings.handsAsk === "always"
                    ? "You approve every click, every text it types and everything it opens."
                    : "Risky actions are things like deleting, sending, buying, pressing Enter in a message, and opening websites you didn't name. It recognizes them by their names in English and Portuguese, so it can miss some."}
              </p>
            </>
          ) : (
            <p style={{ marginBottom: 0 }}>
              This copy of Office Buddies is missing the part that uses apps.
              Reinstalling it should bring it back.
            </p>
          )}
        </fieldset>
      )}
      {isWindows && <SettingsVoice />}
      <fieldset>
        <legend>Startup</legend>
        <Checkbox
          id="startWithWindows"
          label="Start Office Buddies automatically when Windows starts"
          checked={!!settings.startWithWindows}
          disabled={!isStartupSupported}
          onChange={(checked) => {
            clippyApi.setState("settings.startWithWindows", checked);
          }}
        />
        <p style={{ marginBottom: 0 }}>
          {isStartupSupported
            ? "Office Buddies will launch at sign-in using the Windows startup entry."
            : "This option is available in installed Windows builds."}
        </p>
      </fieldset>
      <fieldset>
        <legend>Automatic Updates</legend>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "12px",
          }}
        >
          <div style={{ flex: 1 }}>
            <Checkbox
              id="autoUpdates"
              label="Automatically keep Office Buddies up to date"
              checked={!settings.disableAutoUpdate}
              onChange={(checked) => {
                clippyApi.setState("settings.disableAutoUpdate", !checked);
              }}
            />

            <button
              style={{ marginTop: "10px" }}
              onClick={() => clippyApi.checkForUpdates()}
            >
              Check for Updates
            </button>
          </div>
          <img
            src={
              settings.disableAutoUpdate
                ? themeIcons.satelliteUpdatesOff
                : themeIcons.satelliteUpdatesOn
            }
            alt=""
            aria-hidden="true"
            style={{ width: "32px", height: "32px", flexShrink: 0 }}
          />
        </div>
      </fieldset>
      <fieldset>
        <legend>Sound</legend>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "12px",
          }}
        >
          <div style={{ flex: 1 }}>
            <p style={{ marginTop: 0 }}>
              Mute or unmute assistant sounds throughout the app.
            </p>
            <button
              onClick={() => {
                clippyApi.setState("settings.disableSound", soundEnabled);
                if (soundEnabled) {
                  // Muting: Clippy "hears" it once.
                  setAnimationKey("");
                  window.setTimeout(() => setAnimationKey("Hearing"), 0);
                }
              }}
            >
              {soundEnabled ? "Mute Sound" : "Unmute Sound"}
            </button>
          </div>
          <img
            src={soundEnabled ? themeIcons.speakerOn : themeIcons.speakerOff}
            alt=""
            aria-hidden="true"
            style={{ width: "32px", height: "32px", flexShrink: 0 }}
          />
        </div>
      </fieldset>
      <fieldset>
        <legend>Configuration</legend>
        <p>
          Office Buddies keeps its configuration in JSON files. Click these
          buttons to open them in your default JSON editor. Restart Office
          Buddies to apply the changes.
        </p>
        <button onClick={clippyApi.openStateInEditor}>
          Open Configuration File
        </button>
        <button onClick={clippyApi.openDebugStateInEditor}>
          Open Debug File
        </button>
      </fieldset>
      <fieldset>
        <legend>Delete All Models</legend>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "12px",
          }}
        >
          <div style={{ flex: 1 }}>
            <p>This will delete all models. This action is not reversible.</p>
            <button
              onClick={() => void handleDeleteAllModels()}
              disabled={!hasDownloadedLocalModels}
            >
              Delete All Models
            </button>
          </div>
          <img
            src={
              hasDownloadedLocalModels
                ? themeIcons.recycleBinFull
                : themeIcons.recycleBinEmpty
            }
            alt=""
            aria-hidden="true"
            style={{ width: "32px", height: "32px", flexShrink: 0 }}
          />
        </div>
      </fieldset>
    </div>
  );
};

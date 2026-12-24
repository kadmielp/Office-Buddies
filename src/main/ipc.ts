import { runHandsTask } from "./computer-use/loop";
import { getLogger } from "./logger";
import {
  downloadVoiceModel,
  getVoiceStatus,
  transcribe,
  warmVoice,
} from "./voice/stt";
import { isHandsAvailable } from "./computer-use/hands-client";
import { pointAt } from "./computer-use/point";
import { stopHandsTasks, trackHandsTask } from "./computer-use/task";
import { errorText } from "./helpers/error-text";
import { isHandsActive } from "../shared/computer-use";
import type { ChatSwitchChanges } from "../shared/knowledge";
import {
  app,
  clipboard,
  Data,
  desktopCapturer,
  ipcMain,
  screen,
  shell,
} from "electron";
import {
  getMainWindow,
  toggleChatWindow,
  maximizeChatWindow,
  minimizeChatWindow,
  setMainWindowSize,
} from "./windows";
import { IpcMessages } from "../shared/ipc-messages";
import { getModelManager } from "./model-manager";
import { OPENCLAW_DEFAULT_MODEL } from "./remote-ai";
import { getStateManager } from "./state";
import { getChatManager } from "./chats";
import { ChatWithMessages, MessageReference } from "../types/interfaces";
import { popupAppMenu, setContextMenuAnimations } from "./menu";
import { checkForUpdates } from "./update";
import { getVersions } from "./helpers/getVersions";
import { getClippyDebugInfo } from "./debug-clippy";
import { getDebugManager } from "./debug";
import {
  fetchRemoteProviderModels,
  loadLocalModel,
  promptRemoteProvider,
  promptStreamingRemoteProvider,
} from "./remote-ai";
import { runBuddyAction } from "./buddy-actions";
import { getLocalLlmStatus, stopLocalLlm } from "./local-llm";
import { BuddyAction } from "../types/interfaces";
import {
  getAvailableKnowledgeSources,
  pickKnowledgeFiles,
  refreshKnowledgeFiles,
} from "./knowledge";
import { buildDynamicKnowledgeContext } from "./knowledge-runtime";
import { getListenerStatus, startProactiveServer } from "./proactive-server";
import { isInstallableAgent } from "./agents";
import {
  areClaudePopupsHidden,
  isClaudeDesktopInstalled,
  setClaudePopupsHidden,
} from "./claude-desktop-prefs";
import {
  answerAgentQuestion,
  decideAgentPermission,
  dismissAgentQueueItem,
  handOffAgentQueueItem,
  getAgentQueue,
  openAgentQueueItem,
} from "./agent-events";
import {
  getAgentHookInfo,
  installAgentHooks,
  previewAgentHooks,
  uninstallAgentHooks,
} from "./agent-hooks";
import type { AgentQuestionAnswers, AgentSource } from "../shared/agent-events";
import { KnowledgeFileSource } from "../shared/shared-state";
import { getIntegrationManager } from "./integrations";

export function setupIpcListeners() {
  // Window
  ipcMain.handle(IpcMessages.TOGGLE_CHAT_WINDOW, () => toggleChatWindow());
  ipcMain.handle(IpcMessages.MINIMIZE_CHAT_WINDOW, () => minimizeChatWindow());
  ipcMain.handle(IpcMessages.MAXIMIZE_CHAT_WINDOW, () => maximizeChatWindow());
  ipcMain.handle(IpcMessages.SET_MAIN_WINDOW_SIZE, (_, width, height) =>
    setMainWindowSize(width, height),
  );
  ipcMain.handle(IpcMessages.POPUP_APP_MENU, () => popupAppMenu());
  ipcMain.handle(
    IpcMessages.SET_CONTEXT_MENU_ANIMATIONS,
    (_, animationKeys: string[]) => setContextMenuAnimations(animationKeys),
  );
  ipcMain.handle(
    IpcMessages.BUDDY_RUN_ACTION,
    (_, action: BuddyAction, selectionText: string) =>
      runBuddyAction(action, selectionText),
  );
  ipcMain.handle(IpcMessages.CAPTURE_ASSISTANT_SCREENSHOT, async () => {
    const mainWindow = getMainWindow();

    if (!mainWindow) {
      return null;
    }

    const display = screen.getDisplayMatching(mainWindow.getBounds());
    const sources = await desktopCapturer.getSources({
      types: ["screen"],
      thumbnailSize: {
        width: Math.max(display.size.width, 1),
        height: Math.max(display.size.height, 1),
      },
    });
    const matchingSource =
      sources.find((source) => source.display_id === String(display.id)) ||
      sources[0];

    if (!matchingSource || matchingSource.thumbnail.isEmpty()) {
      return null;
    }

    const { width, height } = matchingSource.thumbnail.getSize();

    return {
      dataUrl: matchingSource.thumbnail.toDataURL(),
      width,
      height,
    };
  });

  // App
  ipcMain.handle(IpcMessages.APP_CHECK_FOR_UPDATES, () => checkForUpdates());
  ipcMain.handle(IpcMessages.APP_GET_VERSIONS, () => getVersions());
  ipcMain.handle(IpcMessages.APP_RESTART, () => {
    app.relaunch();
    app.exit(0);
  });
  ipcMain.handle(
    IpcMessages.APP_OPEN_REFERENCE,
    async (_, reference: MessageReference) => {
      if ("url" in reference && reference.url) {
        await shell.openExternal(reference.url);
        return;
      }

      if ("path" in reference && reference.path) {
        await shell.openPath(reference.path);
        return;
      }
    },
  );

  // Model
  ipcMain.handle(IpcMessages.DOWNLOAD_MODEL_BY_NAME, (_, name: string) =>
    getModelManager().downloadModelByName(name),
  );
  ipcMain.handle(IpcMessages.REMOVE_MODEL_BY_NAME, (_, name: string) =>
    getModelManager().removeModelByName(name),
  );
  ipcMain.handle(IpcMessages.DELETE_MODEL_BY_NAME, (_, name: string) =>
    getModelManager().deleteModelByName(name),
  );
  ipcMain.handle(IpcMessages.DELETE_ALL_MODELS, () =>
    getModelManager().deleteAllModels(),
  );
  ipcMain.handle(IpcMessages.ADD_MODEL_FROM_FILE, () =>
    getModelManager().addModelFromFile(),
  );
  ipcMain.handle(
    IpcMessages.KNOWLEDGE_PICK_FILES,
    (_, existingFiles: KnowledgeFileSource[] = []) =>
      pickKnowledgeFiles(existingFiles),
  );
  ipcMain.handle(
    IpcMessages.KNOWLEDGE_REFRESH_FILES,
    (_, existingFiles: KnowledgeFileSource[] = []) =>
      refreshKnowledgeFiles(existingFiles),
  );
  ipcMain.handle(IpcMessages.KNOWLEDGE_GET_AVAILABLE_SOURCES, () =>
    getAvailableKnowledgeSources(),
  );
  ipcMain.handle(
    IpcMessages.KNOWLEDGE_GET_DYNAMIC_CONTEXT,
    (_, query: string, options?: { enabled?: boolean }) =>
      buildDynamicKnowledgeContext(query, options),
  );
  ipcMain.handle(IpcMessages.INTEGRATIONS_SAVE, (_, integration) =>
    getIntegrationManager().saveIntegration(integration),
  );
  ipcMain.handle(IpcMessages.INTEGRATIONS_DELETE, (_, integrationId: string) =>
    getIntegrationManager().deleteIntegration(integrationId),
  );
  ipcMain.handle(IpcMessages.INTEGRATIONS_TEST, (_, integration) =>
    getIntegrationManager().testIntegration(integration),
  );

  // State
  ipcMain.handle(IpcMessages.STATE_UPDATE_MODEL_STATE, () =>
    getStateManager().updateModelState(),
  );
  ipcMain.handle(IpcMessages.STATE_GET_FULL, () =>
    getStateManager().getSharedStateForRenderer(),
  );
  ipcMain.handle(IpcMessages.STATE_SET, (_, key: string, value: any) =>
    getStateManager().setStateValue(key, value),
  );
  ipcMain.handle(
    IpcMessages.CHAT_SWITCHES_SET,
    (_, changes: ChatSwitchChanges) =>
      getStateManager().setChatSwitches(changes),
  );
  ipcMain.handle(IpcMessages.STATE_GET, (_, key: string) =>
    getStateManager().getStateValueForRenderer(key),
  );
  ipcMain.handle(IpcMessages.STATE_OPEN_IN_EDITOR, () =>
    getStateManager().store.openInEditor(),
  );

  // Debug
  ipcMain.handle(
    IpcMessages.DEBUG_STATE_GET_FULL,
    () => getDebugManager().store.store,
  );
  ipcMain.handle(IpcMessages.DEBUG_STATE_SET, (_, key: string, value: any) =>
    getDebugManager().store.set(key, value),
  );
  ipcMain.handle(IpcMessages.DEBUG_STATE_GET, (_, key: string) =>
    getDebugManager().store.get(key),
  );
  ipcMain.handle(IpcMessages.DEBUG_STATE_OPEN_IN_EDITOR, () =>
    getDebugManager().store.openInEditor(),
  );
  ipcMain.handle(IpcMessages.DEBUG_GET_DEBUG_INFO, () => getClippyDebugInfo());

  // Chat
  ipcMain.handle(IpcMessages.CHAT_GET_CHAT_RECORDS, () =>
    getChatManager().getChats(),
  );
  ipcMain.handle(IpcMessages.CHAT_GET_CHAT_WITH_MESSAGES, (_, chatId: string) =>
    getChatManager().getChatWithMessages(chatId),
  );
  ipcMain.handle(
    IpcMessages.CHAT_WRITE_CHAT_WITH_MESSAGES,
    (_, chatWithMessages: ChatWithMessages) =>
      getChatManager().writeChatWithMessages(chatWithMessages),
  );
  ipcMain.handle(IpcMessages.CHAT_DELETE_CHAT, (_, chatId: string) =>
    getChatManager().deleteChat(chatId),
  );
  ipcMain.handle(IpcMessages.CHAT_DELETE_ALL_CHATS, () =>
    getChatManager().deleteAllChats(),
  );
  ipcMain.handle(IpcMessages.AI_FETCH_MODELS, (_, provider: string) =>
    fetchRemoteProviderModels(provider as any, getStateManager().getSettings()),
  );

  ipcMain.handle(
    IpcMessages.AI_PROMPT,
    async (
      _,
      payload: {
        provider:
          | "local"
          | "openai"
          | "gemini"
          | "maritaca"
          | "openclaw"
          | "hermes";
        systemPrompt: string;
        history: ChatWithMessages["messages"];
      },
    ) =>
      promptRemoteProvider({
        provider: payload.provider as any,
        settings: getStateManager().getSettings(),
        systemPrompt: payload.systemPrompt,
        history: payload.history,
      }),
  );

  ipcMain.handle(IpcMessages.HANDS_AVAILABLE, () => isHandsAvailable());
  ipcMain.handle(IpcMessages.HANDS_STOP, () => stopHandsTasks());
  ipcMain.handle(
    IpcMessages.HANDS_POINT,
    (_, requestId: string, character: { width: number; height: number }) =>
      pointAt(requestId, character),
  );
  ipcMain.handle(IpcMessages.VOICE_STATUS_GET, () => getVoiceStatus());
  ipcMain.handle(IpcMessages.VOICE_DOWNLOAD_MODEL, () => downloadVoiceModel());
  ipcMain.handle(IpcMessages.VOICE_WARM, () => warmVoice());
  ipcMain.handle(IpcMessages.VOICE_TRANSCRIBE, (_, pcm: ArrayBuffer) =>
    transcribe(pcm),
  );

  ipcMain.handle(IpcMessages.LOCAL_LLM_START, () =>
    loadLocalModel(getStateManager().getSettings()),
  );
  ipcMain.handle(IpcMessages.LOCAL_LLM_STOP, () => stopLocalLlm());
  ipcMain.handle(IpcMessages.LOCAL_LLM_STATUS, () => getLocalLlmStatus());

  const promptAbortControllers = new Map<string, AbortController>();
  ipcMain.on(IpcMessages.AI_ABORT, (_, requestUUID: string) => {
    promptAbortControllers.get(requestUUID)?.abort();
    promptAbortControllers.delete(requestUUID);
  });

  ipcMain.on(
    "clippy_ai_prompt_streaming",
    async (
      event,
      payload: {
        provider:
          | "local"
          | "openai"
          | "gemini"
          | "maritaca"
          | "openclaw"
          | "hermes";
        systemPrompt: string;
        history: ChatWithMessages["messages"];
        requestUUID: string;
        // Let the buddy use the PC for this message, when that is turned on.
        hands?: boolean;
      },
    ) => {
      const controller = new AbortController();
      promptAbortControllers.set(payload.requestUUID, controller);
      let task: ReturnType<typeof trackHandsTask> | undefined;
      let reply = "";

      try {
        const settings = getStateManager().getSettings();
        if (payload.hands && isHandsActive(settings) && isHandsAvailable()) {
          task = trackHandsTask(controller);
        }
        const stream = task
          ? runHandsTask({
              provider: payload.provider as any,
              settings,
              systemPrompt: payload.systemPrompt,
              history: payload.history,
              signal: controller.signal,
              onStep: task.onStep,
            })
          : promptStreamingRemoteProvider({
              provider: payload.provider as any,
              settings,
              systemPrompt: payload.systemPrompt,
              history: payload.history,
              signal: controller.signal,
            });

        for await (const chunk of stream) {
          reply += chunk;
          event.reply(`clippy_ai_prompt_chunk_${payload.requestUUID}`, {
            chunk,
          });
        }

        event.reply(`clippy_ai_prompt_done_${payload.requestUUID}`);
      } catch (error) {
        if (controller.signal.aborted) {
          // Aborted by the user: end the stream cleanly with what we have.
          event.reply(`clippy_ai_prompt_done_${payload.requestUUID}`);
        } else {
          getLogger().error("Prompt failed", error);
          event.reply(`clippy_ai_prompt_error_${payload.requestUUID}`, {
            error: errorText(error),
          });
        }
      } finally {
        task?.finish(reply);
        promptAbortControllers.delete(payload.requestUUID);
      }
    },
  );

  // Clipboard
  ipcMain.handle(IpcMessages.CLIPBOARD_WRITE, (_, data: Data) =>
    clipboard.write(data, "clipboard"),
  );

  // Coding agent notifications
  ipcMain.handle(IpcMessages.AGENT_QUEUE_GET, () => getAgentQueue());
  ipcMain.handle(IpcMessages.AGENT_LISTENER_STATUS, () => getListenerStatus());
  ipcMain.handle(IpcMessages.AGENT_CLAUDE_POPUPS_GET, () => ({
    available: isClaudeDesktopInstalled(),
    hidden: areClaudePopupsHidden(),
  }));
  ipcMain.handle(IpcMessages.AGENT_CLAUDE_POPUPS_SET, (_, hidden: boolean) => {
    getStateManager().setStateValue(
      "settings.agentHideClaudePopups",
      hidden === true,
    );
    setClaudePopupsHidden(hidden === true);
    return areClaudePopupsHidden();
  });
  ipcMain.handle(IpcMessages.AGENT_QUEUE_DISMISS, (_, id: string) =>
    dismissAgentQueueItem(id),
  );
  ipcMain.handle(IpcMessages.AGENT_QUEUE_OPEN, (_, id: string) =>
    openAgentQueueItem(id),
  );
  ipcMain.handle(
    IpcMessages.AGENT_QUEUE_ANSWER,
    (_, id: string, answers: AgentQuestionAnswers) =>
      answerAgentQuestion(id, answers),
  );
  ipcMain.handle(
    IpcMessages.AGENT_QUEUE_DECIDE,
    (_, id: string, allow: boolean, forTask?: boolean) =>
      decideAgentPermission(id, allow === true, forTask === true),
  );
  ipcMain.handle(IpcMessages.AGENT_QUEUE_HANDOFF, (_, id: string) =>
    handOffAgentQueueItem(id),
  );
  ipcMain.handle(IpcMessages.AGENT_HOOKS_STATUS, (_, source: AgentSource) =>
    getAgentHookInfo(assertAgentSource(source)),
  );
  ipcMain.handle(
    IpcMessages.AGENT_HOOKS_PREVIEW,
    (_, source: AgentSource, mode: "install" | "uninstall") =>
      previewAgentHooks(assertAgentSource(source), mode),
  );
  // The listener runs whenever hooks are installed, so refresh it afterwards.
  ipcMain.handle(IpcMessages.AGENT_HOOKS_INSTALL, (_, source: AgentSource) => {
    const info = installAgentHooks(assertAgentSource(source));
    startProactiveServer();
    return info;
  });
  ipcMain.handle(
    IpcMessages.AGENT_HOOKS_UNINSTALL,
    (_, source: AgentSource) => {
      const info = uninstallAgentHooks(assertAgentSource(source));
      startProactiveServer();
      return info;
    },
  );

  // Proactive
  ipcMain.handle(
    IpcMessages.PROACTIVE_ACTION_CLICK,
    async (event, messageId: string, action: string) => {
      console.log(`Proactive action clicked: ${messageId} -> ${action}`);

      const settings = getStateManager().getSettings();
      if (settings.aiProvider === "openclaw" && settings.openclawEndpoint) {
        try {
          const endpoint = settings.openclawEndpoint.replace(/\/$/, "");
          const response = await fetch(`${endpoint}/v1/chat/completions`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${settings.openclawApiKey || ""}`,
            },
            body: JSON.stringify({
              model: settings.remoteModel || OPENCLAW_DEFAULT_MODEL,
              messages: [
                {
                  role: "user",
                  content: `[Office Buddies Action]: ${action}`,
                },
              ],
            }),
          });

          if (response.ok) {
            const data = await response.json();
            const reply = data.choices?.[0]?.message?.content;
            if (reply) {
              // Send the agent's response back to the balloon
              getMainWindow()?.webContents.send(IpcMessages.PROACTIVE_MESSAGE, {
                message: reply,
                // We keep the balloon open with the new message
              });
            }
          } else {
            console.error(`OpenClaw feedback failed: ${response.status}`);
          }
        } catch (error) {
          console.error(
            "Failed to send proactive action feedback to OpenClaw:",
            error,
          );
        }
      }
    },
  );
}

function assertAgentSource(source: unknown): AgentSource {
  if (!isInstallableAgent(source)) {
    throw new Error(`Unknown agent source: ${String(source)}`);
  }

  return source;
}

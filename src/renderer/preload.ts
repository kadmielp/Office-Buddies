// See the Electron documentation for details on how to use preload scripts:
// https://www.electronjs.org/docs/latest/tutorial/process-model#preload-scripts

import type { HandsTaskUpdate } from "../shared/computer-use";
import type { ChatSwitchChanges } from "../shared/knowledge";
import type { VoiceStatus } from "../shared/voice";
import { contextBridge, Data, ipcRenderer } from "electron";
import { IpcMessages } from "../shared/ipc-messages";
import type { KnowledgeFileSource, SharedState } from "../shared/shared-state";

import type { ClippyApi } from "./clippyApi";
import {
  BuddyAction,
  BuddySpeechPayload,
  ChatWithMessages,
  DynamicKnowledgeContextResult,
  MessageReference,
} from "../types/interfaces";
import { DebugState } from "../shared/debug-state";
import type {
  AgentQuestionAnswers,
  AgentQueueUpdate,
  AgentSource,
} from "../shared/agent-events";
import { BubbleView } from "./contexts/BubbleViewContext";

const clippyApi: ClippyApi = {
  captureAssistantScreenshot: () =>
    ipcRenderer.invoke(IpcMessages.CAPTURE_ASSISTANT_SCREENSHOT),
  // Window
  toggleChatWindow: () => ipcRenderer.invoke(IpcMessages.TOGGLE_CHAT_WINDOW),
  minimizeChatWindow: () =>
    ipcRenderer.invoke(IpcMessages.MINIMIZE_CHAT_WINDOW),
  maximizeChatWindow: () =>
    ipcRenderer.invoke(IpcMessages.MAXIMIZE_CHAT_WINDOW),
  setMainWindowSize: (width: number, height: number) =>
    ipcRenderer.invoke(IpcMessages.SET_MAIN_WINDOW_SIZE, width, height),
  onSetBubbleView(callback: (bubbleView: BubbleView) => void) {
    ipcRenderer.on(IpcMessages.SET_BUBBLE_VIEW, (_event, bubbleView) =>
      callback(bubbleView),
    );
  },
  offSetBubbleView() {
    ipcRenderer.removeAllListeners(IpcMessages.SET_BUBBLE_VIEW);
  },
  popupAppMenu: () => ipcRenderer.invoke(IpcMessages.POPUP_APP_MENU),
  setContextMenuAnimations: (animationKeys: string[]) =>
    ipcRenderer.invoke(IpcMessages.SET_CONTEXT_MENU_ANIMATIONS, animationKeys),
  onContextMenuSelectAnimation: (
    callback: (animationKey: string | null) => void,
  ) => {
    ipcRenderer.on(
      IpcMessages.CONTEXT_MENU_SELECT_ANIMATION,
      (_event, animationKey: string | null) => callback(animationKey),
    );
  },
  offContextMenuSelectAnimation: () => {
    ipcRenderer.removeAllListeners(IpcMessages.CONTEXT_MENU_SELECT_ANIMATION);
  },
  onBuddySpeech: (callback: (payload: BuddySpeechPayload) => void) => {
    ipcRenderer.on(
      IpcMessages.CONTEXT_MENU_BUDDY_SPEECH,
      (_event, payload: BuddySpeechPayload) => callback(payload),
    );
  },
  offBuddySpeech: () => {
    ipcRenderer.removeAllListeners(IpcMessages.CONTEXT_MENU_BUDDY_SPEECH);
  },
  runBuddyAction: (action: BuddyAction, selectionText: string) =>
    ipcRenderer.invoke(IpcMessages.BUDDY_RUN_ACTION, action, selectionText),

  // Models
  updateModelState: () =>
    ipcRenderer.invoke(IpcMessages.STATE_UPDATE_MODEL_STATE),
  downloadModelByName: (name: string) =>
    ipcRenderer.invoke(IpcMessages.DOWNLOAD_MODEL_BY_NAME, name),
  deleteModelByName: (name: string) =>
    ipcRenderer.invoke(IpcMessages.DELETE_MODEL_BY_NAME, name),
  removeModelByName: (name: string) =>
    ipcRenderer.invoke(IpcMessages.REMOVE_MODEL_BY_NAME, name),
  deleteAllModels: () => ipcRenderer.invoke(IpcMessages.DELETE_ALL_MODELS),
  addModelFromFile: () => ipcRenderer.invoke(IpcMessages.ADD_MODEL_FROM_FILE),
  pickKnowledgeFiles: (existingFiles: KnowledgeFileSource[]) =>
    ipcRenderer.invoke(IpcMessages.KNOWLEDGE_PICK_FILES, existingFiles),
  refreshKnowledgeFiles: (existingFiles: KnowledgeFileSource[]) =>
    ipcRenderer.invoke(IpcMessages.KNOWLEDGE_REFRESH_FILES, existingFiles),
  getAvailableKnowledgeSources: () =>
    ipcRenderer.invoke(IpcMessages.KNOWLEDGE_GET_AVAILABLE_SOURCES),
  getDynamicKnowledgeContext: (
    query: string,
    options?: { enabled?: boolean },
  ): Promise<DynamicKnowledgeContextResult> =>
    ipcRenderer.invoke(
      IpcMessages.KNOWLEDGE_GET_DYNAMIC_CONTEXT,
      query,
      options,
    ),
  openReference: (reference: MessageReference) =>
    ipcRenderer.invoke(IpcMessages.APP_OPEN_REFERENCE, reference),
  saveIntegration: (integration) =>
    ipcRenderer.invoke(IpcMessages.INTEGRATIONS_SAVE, integration),
  deleteIntegration: (integrationId: string) =>
    ipcRenderer.invoke(IpcMessages.INTEGRATIONS_DELETE, integrationId),
  testIntegration: (integration) =>
    ipcRenderer.invoke(IpcMessages.INTEGRATIONS_TEST, integration),

  // State
  getFullState: () => ipcRenderer.invoke(IpcMessages.STATE_GET_FULL),
  getState: (key: string) => ipcRenderer.invoke(IpcMessages.STATE_GET, key),
  setChatSwitches: (changes: ChatSwitchChanges) =>
    ipcRenderer.invoke(IpcMessages.CHAT_SWITCHES_SET, changes),
  setState: (key: string, value: any) =>
    ipcRenderer.invoke(IpcMessages.STATE_SET, key, value),
  openStateInEditor: () => ipcRenderer.invoke(IpcMessages.STATE_OPEN_IN_EDITOR),
  onStateChanged: (callback: (state: SharedState) => void) => {
    ipcRenderer.on(IpcMessages.STATE_CHANGED, (_event, state: SharedState) =>
      callback(state),
    );
  },
  offStateChanged: () => {
    ipcRenderer.removeAllListeners(IpcMessages.STATE_CHANGED);
  },

  // Debug
  getFullDebugState: () => ipcRenderer.invoke(IpcMessages.DEBUG_STATE_GET_FULL),
  getDebugState: (key: string) =>
    ipcRenderer.invoke(IpcMessages.DEBUG_STATE_GET, key),
  setDebugState: (key: string, value: any) =>
    ipcRenderer.invoke(IpcMessages.DEBUG_STATE_SET, key, value),
  openDebugStateInEditor: () =>
    ipcRenderer.invoke(IpcMessages.DEBUG_STATE_OPEN_IN_EDITOR),
  onDebugStateChanged: (callback: (state: DebugState) => void) => {
    ipcRenderer.on(
      IpcMessages.DEBUG_STATE_CHANGED,
      (_event, state: DebugState) => callback(state),
    );
  },
  offDebugStateChanged: () => {
    ipcRenderer.removeAllListeners(IpcMessages.DEBUG_STATE_CHANGED);
  },
  getDebugInfo: () => ipcRenderer.invoke(IpcMessages.DEBUG_GET_DEBUG_INFO),

  // Chats
  getChatRecords: () => ipcRenderer.invoke(IpcMessages.CHAT_GET_CHAT_RECORDS),
  getChatWithMessages: (chatId: string) =>
    ipcRenderer.invoke(IpcMessages.CHAT_GET_CHAT_WITH_MESSAGES, chatId),
  writeChatWithMessages: (chatWithMessages: ChatWithMessages) =>
    ipcRenderer.invoke(
      IpcMessages.CHAT_WRITE_CHAT_WITH_MESSAGES,
      chatWithMessages,
    ),
  deleteChat: (chatId: string) =>
    ipcRenderer.invoke(IpcMessages.CHAT_DELETE_CHAT, chatId),
  deleteAllChats: () => ipcRenderer.invoke(IpcMessages.CHAT_DELETE_ALL_CHATS),
  onNewChat: (callback: () => void) => {
    ipcRenderer.on(IpcMessages.CHAT_NEW_CHAT, callback);
  },
  offNewChat: () => {
    ipcRenderer.removeAllListeners(IpcMessages.CHAT_NEW_CHAT);
  },
  onProactiveSpeech: (callback: (payload: any) => void) => {
    ipcRenderer.on(IpcMessages.PROACTIVE_MESSAGE, (_event, payload: any) =>
      callback(payload),
    );
  },
  offProactiveSpeech: () => {
    ipcRenderer.removeAllListeners(IpcMessages.PROACTIVE_MESSAGE);
  },
  fetchRemoteProviderModels: (
    provider: "openai" | "gemini" | "maritaca" | "openclaw" | "hermes",
  ) => ipcRenderer.invoke(IpcMessages.AI_FETCH_MODELS, provider),
  promptRemoteProvider: (payload: {
    provider:
      | "local"
      | "openai"
      | "gemini"
      | "maritaca"
      | "openclaw"
      | "hermes";
    systemPrompt: string;
    history: ChatWithMessages["messages"];
    requestUUID?: string;
    hands?: boolean;
    onChunk?: (chunk: string) => void;
    onDone?: () => void;
    onError?: (error: string) => void;
  }) => {
    if (payload.requestUUID && payload.onChunk) {
      // Streaming mode
      const { requestUUID } = payload;
      const chunkListener = (_event: any, data: { chunk: string }) =>
        payload.onChunk!(data.chunk);
      const doneListener = () => {
        cleanup();
        payload.onDone?.();
      };
      const errorListener = (_event: any, data: { error: string }) => {
        cleanup();
        payload.onError?.(data.error);
      };

      const cleanup = () => {
        ipcRenderer.removeListener(
          `clippy_ai_prompt_chunk_${requestUUID}`,
          chunkListener,
        );
        ipcRenderer.removeListener(
          `clippy_ai_prompt_done_${requestUUID}`,
          doneListener,
        );
        ipcRenderer.removeListener(
          `clippy_ai_prompt_error_${requestUUID}`,
          errorListener,
        );
      };

      ipcRenderer.on(`clippy_ai_prompt_chunk_${requestUUID}`, chunkListener);
      ipcRenderer.on(`clippy_ai_prompt_done_${requestUUID}`, doneListener);
      ipcRenderer.on(`clippy_ai_prompt_error_${requestUUID}`, errorListener);

      ipcRenderer.send("clippy_ai_prompt_streaming", {
        provider: payload.provider,
        systemPrompt: payload.systemPrompt,
        history: payload.history,
        requestUUID: payload.requestUUID,
        hands: payload.hands,
      });
    } else {
      return ipcRenderer.invoke(IpcMessages.AI_PROMPT, payload);
    }
  },

  abortRemoteProvider: (requestUUID: string) =>
    ipcRenderer.send(IpcMessages.AI_ABORT, requestUUID),
  isHandsAvailable: (): Promise<boolean> =>
    ipcRenderer.invoke(IpcMessages.HANDS_AVAILABLE),
  stopHandsTasks: () => ipcRenderer.invoke(IpcMessages.HANDS_STOP),
  pointAt: (requestId: string, character: { width: number; height: number }) =>
    ipcRenderer.invoke(IpcMessages.HANDS_POINT, requestId, character),
  onHandsTask: (callback: (update: HandsTaskUpdate) => void) => {
    const listener = (_event: unknown, update: HandsTaskUpdate) =>
      callback(update);
    ipcRenderer.on(IpcMessages.HANDS_TASK, listener);
    return () => ipcRenderer.removeListener(IpcMessages.HANDS_TASK, listener);
  },
  getVoiceStatus: () => ipcRenderer.invoke(IpcMessages.VOICE_STATUS_GET),
  downloadVoiceModel: () =>
    ipcRenderer.invoke(IpcMessages.VOICE_DOWNLOAD_MODEL),
  warmVoice: () => ipcRenderer.invoke(IpcMessages.VOICE_WARM),
  transcribeVoice: (pcm: ArrayBuffer) =>
    ipcRenderer.invoke(IpcMessages.VOICE_TRANSCRIBE, pcm),
  // Several components follow the status, so listeners are added and removed
  // one by one rather than all at once.
  onVoiceShortcut: (callback: () => void) => {
    const listener = () => callback();
    ipcRenderer.on(IpcMessages.VOICE_SHORTCUT, listener);
    return () =>
      ipcRenderer.removeListener(IpcMessages.VOICE_SHORTCUT, listener);
  },
  onVoiceStatus: (callback: (status: VoiceStatus) => void) => {
    const listener = (_event: unknown, status: VoiceStatus) => callback(status);
    ipcRenderer.on(IpcMessages.VOICE_STATUS_UPDATED, listener);
    return () =>
      ipcRenderer.removeListener(IpcMessages.VOICE_STATUS_UPDATED, listener);
  },
  startLocalModel: () => ipcRenderer.invoke(IpcMessages.LOCAL_LLM_START),
  stopLocalModel: () => ipcRenderer.invoke(IpcMessages.LOCAL_LLM_STOP),
  getLocalModelStatus: () => ipcRenderer.invoke(IpcMessages.LOCAL_LLM_STATUS),

  // App
  getVersions: () => ipcRenderer.invoke(IpcMessages.APP_GET_VERSIONS),
  checkForUpdates: () => ipcRenderer.invoke(IpcMessages.APP_CHECK_FOR_UPDATES),
  restartApp: () => ipcRenderer.invoke(IpcMessages.APP_RESTART),

  // Clipboard
  clipboardWrite: (data: Data) =>
    ipcRenderer.invoke(IpcMessages.CLIPBOARD_WRITE, data),

  // Proactive
  sendProactiveAction: (messageId: string, action: string) =>
    ipcRenderer.invoke(IpcMessages.PROACTIVE_ACTION_CLICK, messageId, action),
  onProactiveMessage: (callback: (payload: any) => void) => {
    ipcRenderer.on(IpcMessages.PROACTIVE_MESSAGE, (_event, payload: any) =>
      callback(payload),
    );
  },
  offProactiveMessage: () => {
    ipcRenderer.removeAllListeners(IpcMessages.PROACTIVE_MESSAGE);
  },

  // Coding agent notifications
  getAgentQueue: () => ipcRenderer.invoke(IpcMessages.AGENT_QUEUE_GET),
  getAgentListenerStatus: () =>
    ipcRenderer.invoke(IpcMessages.AGENT_LISTENER_STATUS),
  getClaudePopups: () =>
    ipcRenderer.invoke(IpcMessages.AGENT_CLAUDE_POPUPS_GET),
  setClaudePopupsHidden: (hidden: boolean) =>
    ipcRenderer.invoke(IpcMessages.AGENT_CLAUDE_POPUPS_SET, hidden),
  dismissAgentQueueItem: (id: string) =>
    ipcRenderer.invoke(IpcMessages.AGENT_QUEUE_DISMISS, id),
  openAgentQueueItem: (id: string) =>
    ipcRenderer.invoke(IpcMessages.AGENT_QUEUE_OPEN, id),
  answerAgentQuestion: (id: string, answers: AgentQuestionAnswers) =>
    ipcRenderer.invoke(IpcMessages.AGENT_QUEUE_ANSWER, id, answers),
  decideAgentPermission: (id: string, allow: boolean, forTask?: boolean) =>
    ipcRenderer.invoke(IpcMessages.AGENT_QUEUE_DECIDE, id, allow, forTask),
  handOffAgentQueueItem: (id: string) =>
    ipcRenderer.invoke(IpcMessages.AGENT_QUEUE_HANDOFF, id),
  onAgentQueueUpdated: (callback: (update: AgentQueueUpdate) => void) => {
    ipcRenderer.on(IpcMessages.AGENT_QUEUE_UPDATED, (_event, update) =>
      callback(update),
    );
  },
  offAgentQueueUpdated: () => {
    ipcRenderer.removeAllListeners(IpcMessages.AGENT_QUEUE_UPDATED);
  },
  getAgentHookInfo: (source: AgentSource) =>
    ipcRenderer.invoke(IpcMessages.AGENT_HOOKS_STATUS, source),
  previewAgentHooks: (source: AgentSource, mode: "install" | "uninstall") =>
    ipcRenderer.invoke(IpcMessages.AGENT_HOOKS_PREVIEW, source, mode),
  installAgentHooks: (source: AgentSource) =>
    ipcRenderer.invoke(IpcMessages.AGENT_HOOKS_INSTALL, source),
  uninstallAgentHooks: (source: AgentSource) =>
    ipcRenderer.invoke(IpcMessages.AGENT_HOOKS_UNINSTALL, source),
};

contextBridge.exposeInMainWorld("clippy", clippyApi);

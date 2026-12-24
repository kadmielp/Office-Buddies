import type { HandsTaskUpdate } from "../shared/computer-use";
import type { ChatSwitchChanges } from "../shared/knowledge";
import type { PointDirection } from "../shared/point-placement";
import type { VoiceStatus, VoiceTranscription } from "../shared/voice";
import {
  IntegrationConfig,
  IntegrationTestResult,
  IntegrationType,
  KnowledgeFileSource,
  KnowledgeSource,
  McpTransportType,
  SharedState,
} from "../shared/shared-state";
import {
  ChatRecord,
  DynamicKnowledgeContextResult,
  MessageRecord,
  MessageReference,
  ChatWithMessages,
  ClippyDebugInfo,
  Versions,
  BuddySpeechPayload,
  BuddyAction,
} from "../types/interfaces";
import type { LocalLlmStatus } from "../shared/local-llm";
import { DebugState } from "../shared/debug-state";
import type {
  AgentHookInfo,
  AgentQuestionAnswers,
  AgentHookPreview,
  AgentQueueItem,
  AgentQueueUpdate,
  AgentSource,
} from "../shared/agent-events";

import type { BubbleView } from "./contexts/BubbleViewContext";
import { Data } from "electron";

export type ClippyApi = {
  captureAssistantScreenshot: () => Promise<{
    dataUrl: string;
    width: number;
    height: number;
  } | null>;
  // Window
  toggleChatWindow: () => Promise<void>;
  minimizeChatWindow: () => Promise<void>;
  maximizeChatWindow: () => Promise<void>;
  setMainWindowSize: (width: number, height: number) => Promise<void>;
  onSetBubbleView: (callback: (bubbleView: BubbleView) => void) => void;
  offSetBubbleView: () => void;
  popupAppMenu: () => void;
  setContextMenuAnimations: (animationKeys: string[]) => Promise<void>;
  onContextMenuSelectAnimation: (
    callback: (animationKey: string | null) => void,
  ) => void;
  offContextMenuSelectAnimation: () => void;
  onBuddySpeech: (callback: (payload: BuddySpeechPayload) => void) => void;
  offBuddySpeech: () => void;
  runBuddyAction: (action: BuddyAction, selectionText: string) => Promise<void>;
  // Models
  updateModelState: () => Promise<void>;
  downloadModelByName: (name: string) => Promise<void>;
  removeModelByName: (name: string) => Promise<void>;
  deleteModelByName: (name: string) => Promise<boolean>;
  deleteAllModels: () => Promise<boolean>;
  addModelFromFile: () => Promise<void>;
  pickKnowledgeFiles: (
    existingFiles: KnowledgeFileSource[],
  ) => Promise<KnowledgeFileSource[]>;
  refreshKnowledgeFiles: (
    existingFiles: KnowledgeFileSource[],
  ) => Promise<KnowledgeFileSource[]>;
  getAvailableKnowledgeSources: () => Promise<KnowledgeSource[]>;
  getDynamicKnowledgeContext: (
    query: string,
    options?: { enabled?: boolean },
  ) => Promise<DynamicKnowledgeContextResult>;
  openReference: (reference: MessageReference) => Promise<void>;
  saveIntegration: (integration: {
    id?: string;
    name: string;
    type: IntegrationType;
    transport?: McpTransportType;
    endpoint?: string;
    command?: string;
    baseUrl?: string;
    accountEmail?: string;
    credential?: string;
  }) => Promise<IntegrationConfig>;
  deleteIntegration: (integrationId: string) => Promise<void>;
  testIntegration: (integration: {
    id?: string;
    name: string;
    type: IntegrationType;
    transport?: McpTransportType;
    endpoint?: string;
    command?: string;
    baseUrl?: string;
    accountEmail?: string;
    credential?: string;
  }) => Promise<IntegrationTestResult>;
  // State
  offStateChanged: () => void;
  onStateChanged: (callback: (state: SharedState) => void) => void;
  getFullState: () => Promise<SharedState>;
  getState: (key: string) => Promise<any>;
  setState: (key: string, value: any) => Promise<void>;
  setChatSwitches: (changes: ChatSwitchChanges) => Promise<void>;
  openStateInEditor: () => Promise<void>;
  // Debug
  offDebugStateChanged: () => void;
  onDebugStateChanged: (callback: (state: DebugState) => void) => void;
  getFullDebugState: () => Promise<DebugState>;
  getDebugState: (key: string) => Promise<any>;
  setDebugState: (key: string, value: any) => Promise<void>;
  openDebugStateInEditor: () => Promise<void>;
  getDebugInfo(): Promise<ClippyDebugInfo>;
  // App
  getVersions: () => Promise<Versions>;
  checkForUpdates: () => Promise<void>;
  restartApp: () => Promise<void>;
  // Chats
  getChatRecords: () => Promise<Record<string, ChatRecord>>;
  getChatWithMessages: (chatId: string) => Promise<ChatWithMessages | null>;
  writeChatWithMessages: (chatWithMessages: ChatWithMessages) => Promise<void>;
  deleteChat: (chatId: string) => Promise<void>;
  deleteAllChats: () => Promise<void>;
  onNewChat: (callback: () => void) => void;
  offNewChat: () => void;
  // Proactive
  onProactiveSpeech: (
    callback: (payload: {
      message: string;
      animation?: string;
      actions?: Array<{ label: string; action: string }>;
      loop?: boolean;
    }) => void,
  ) => void;
  offProactiveSpeech: () => void;
  // Remote AI Providers
  fetchRemoteProviderModels: (
    provider: "openai" | "gemini" | "maritaca" | "openclaw" | "hermes",
  ) => Promise<string[]>;
  promptRemoteProvider: (payload: {
    provider:
      | "local"
      | "openai"
      | "gemini"
      | "maritaca"
      | "openclaw"
      | "hermes";
    systemPrompt: string;
    history: MessageRecord[];
    requestUUID?: string;
    hands?: boolean;
    onChunk?: (chunk: string) => void;
    onDone?: () => void;
    onError?: (error: string) => void;
  }) => Promise<string> | void;
  abortRemoteProvider: (requestUUID: string) => void;
  // Computer use: whether the native hands helper is present (Windows)
  isHandsAvailable: () => Promise<boolean>;
  stopHandsTasks: () => Promise<void>;
  // Moves the buddy next to the control its pending request is about
  pointAt: (
    requestId: string,
    character: { width: number; height: number },
  ) => Promise<PointDirection | null>;
  onHandsTask: (callback: (update: HandsTaskUpdate) => void) => () => void;
  // Voice input: local speech-to-text (whisper.cpp)
  getVoiceStatus: () => Promise<VoiceStatus>;
  downloadVoiceModel: () => Promise<void>;
  warmVoice: () => Promise<void>;
  transcribeVoice: (pcm: ArrayBuffer) => Promise<VoiceTranscription>;
  onVoiceStatus: (callback: (status: VoiceStatus) => void) => () => void;
  // The global voice shortcut was pressed.
  onVoiceShortcut: (callback: () => void) => () => void;
  // Local model (bundled llama.cpp)
  startLocalModel: () => Promise<LocalLlmStatus>;
  stopLocalModel: () => Promise<void>;
  getLocalModelStatus: () => Promise<LocalLlmStatus>;
  // Clipboard
  clipboardWrite: (data: Data) => Promise<void>;
  // Proactive
  sendProactiveAction: (messageId: string, action: string) => Promise<void>;
  onProactiveMessage: (
    callback: (payload: {
      message: string;
      animation?: string;
      actions?: Array<{ label: string; action: string }>;
    }) => void,
  ) => void;
  offProactiveMessage: () => void;
  // Coding agent notifications
  getAgentQueue: () => Promise<AgentQueueItem[]>;
  getAgentListenerStatus: () => Promise<{
    running: boolean;
    port: number | null;
    error: string | null;
  }>;
  getClaudePopups: () => Promise<{ available: boolean; hidden: boolean }>;
  setClaudePopupsHidden: (hidden: boolean) => Promise<boolean>;
  dismissAgentQueueItem: (id: string) => Promise<void>;
  openAgentQueueItem: (id: string) => Promise<void>;
  answerAgentQuestion: (
    id: string,
    answers: AgentQuestionAnswers,
  ) => Promise<void>;
  decideAgentPermission: (
    id: string,
    allow: boolean,
    forTask?: boolean,
  ) => Promise<void>;
  handOffAgentQueueItem: (id: string) => Promise<void>;
  onAgentQueueUpdated: (callback: (update: AgentQueueUpdate) => void) => void;
  offAgentQueueUpdated: () => void;
  getAgentHookInfo: (source: AgentSource) => Promise<AgentHookInfo>;
  previewAgentHooks: (
    source: AgentSource,
    mode: "install" | "uninstall",
  ) => Promise<AgentHookPreview>;
  installAgentHooks: (source: AgentSource) => Promise<AgentHookInfo>;
  uninstallAgentHooks: (source: AgentSource) => Promise<AgentHookInfo>;
};

declare global {
  interface Window {
    clippy: ClippyApi;
  }
}

export const clippyApi = window["clippy"];

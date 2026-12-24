export const IpcMessages = {
  // Window messages
  TOGGLE_CHAT_WINDOW: "clippy_toggle_chat_window",
  MINIMIZE_CHAT_WINDOW: "clippy_minimize_chat_window",
  MAXIMIZE_CHAT_WINDOW: "clippy_maximize_chat_window",
  SET_MAIN_WINDOW_SIZE: "clippy_set_main_window_size",
  SET_BUBBLE_VIEW: "clippy_set_bubble_view",
  POPUP_APP_MENU: "clippy_popup_app_menu",
  SET_CONTEXT_MENU_ANIMATIONS: "clippy_set_context_menu_animations",
  CONTEXT_MENU_SELECT_ANIMATION: "clippy_context_menu_select_animation",
  CONTEXT_MENU_BUDDY_SPEECH: "clippy_context_menu_buddy_speech",
  BUDDY_RUN_ACTION: "clippy_buddy_run_action",
  CAPTURE_ASSISTANT_SCREENSHOT: "clippy_capture_assistant_screenshot",

  // Model messages
  DOWNLOAD_MODEL_BY_NAME: "clippy_download_model_by_name",
  REMOVE_MODEL_BY_NAME: "clippy_remove_model_by_name",
  DELETE_MODEL_BY_NAME: "clippy_delete_model_by_name",
  DELETE_ALL_MODELS: "clippy_delete_all_models",
  ADD_MODEL_FROM_FILE: "clippy_add_model_from_file",

  // Knowledge messages
  KNOWLEDGE_PICK_FILES: "clippy_knowledge_pick_files",
  KNOWLEDGE_REFRESH_FILES: "clippy_knowledge_refresh_files",
  KNOWLEDGE_GET_AVAILABLE_SOURCES: "clippy_knowledge_get_available_sources",
  KNOWLEDGE_GET_DYNAMIC_CONTEXT: "clippy_knowledge_get_dynamic_context",
  INTEGRATIONS_SAVE: "clippy_integrations_save",
  INTEGRATIONS_DELETE: "clippy_integrations_delete",
  INTEGRATIONS_TEST: "clippy_integrations_test",

  // State messages
  STATE_UPDATE_MODEL_STATE: "clippy_state_update_model_state",
  STATE_CHANGED: "clippy_state_changed",
  STATE_GET_FULL: "clippy_state_get_full",
  STATE_GET: "clippy_state_get",
  STATE_SET: "clippy_state_set",
  CHAT_SWITCHES_SET: "clippy_chat_switches_set",
  STATE_OPEN_IN_EDITOR: "clippy_state_open_in_editor",

  // Debug messages
  DEBUG_STATE_GET_FULL: "clippy_debug_state_get_full",
  DEBUG_STATE_GET: "clippy_debug_state_get",
  DEBUG_STATE_SET: "clippy_debug_state_set",
  DEBUG_STATE_CHANGED: "clippy_debug_state_changed",
  DEBUG_STATE_OPEN_IN_EDITOR: "clippy_debug_state_open_in_editor",
  DEBUG_GET_DEBUG_INFO: "clippy_debug_get_debug_info",

  // App messages
  APP_CHECK_FOR_UPDATES: "clippy_app_check_for_updates",
  APP_GET_VERSIONS: "clippy_app__get_versions",
  APP_RESTART: "clippy_app_restart",
  APP_OPEN_REFERENCE: "clippy_app_open_reference",

  // Chat messages
  CHAT_GET_CHAT_RECORDS: "clippy_chat_get_chat_records",
  CHAT_GET_CHAT_WITH_MESSAGES: "clippy_chat_get_chat_with_messages",
  CHAT_WRITE_CHAT_WITH_MESSAGES: "clippy_chat_write_chat_with_messages",
  CHAT_DELETE_CHAT: "clippy_chat_delete_chat",
  CHAT_DELETE_ALL_CHATS: "clippy_chat_delete_all_chats",
  CHAT_NEW_CHAT: "clippy_chat_new_chat",
  AI_FETCH_MODELS: "clippy_ai_fetch_models",
  AI_PROMPT: "clippy_ai_prompt",
  HANDS_AVAILABLE: "clippy_hands_available",
  HANDS_TASK: "clippy_hands_task",
  HANDS_STOP: "clippy_hands_stop",
  HANDS_POINT: "clippy_hands_point",
  VOICE_STATUS_GET: "clippy_voice_status_get",
  VOICE_STATUS_UPDATED: "clippy_voice_status_updated",
  VOICE_DOWNLOAD_MODEL: "clippy_voice_download_model",
  VOICE_WARM: "clippy_voice_warm",
  VOICE_TRANSCRIBE: "clippy_voice_transcribe",
  VOICE_SHORTCUT: "clippy_voice_shortcut",
  AI_ABORT: "clippy_ai_abort",
  LOCAL_LLM_START: "clippy_local_llm_start",
  LOCAL_LLM_STOP: "clippy_local_llm_stop",
  LOCAL_LLM_STATUS: "clippy_local_llm_status",

  // Clipboard
  CLIPBOARD_WRITE: "clippy_clipboard_write",

  // Proactive messages
  PROACTIVE_MESSAGE: "clippy_proactive_message",
  PROACTIVE_ACTION_CLICK: "clippy_proactive_action_click",

  // Coding agent notifications
  AGENT_QUEUE_UPDATED: "clippy_agent_queue_updated",
  AGENT_QUEUE_GET: "clippy_agent_queue_get",
  AGENT_QUEUE_DISMISS: "clippy_agent_queue_dismiss",
  AGENT_QUEUE_OPEN: "clippy_agent_queue_open",
  AGENT_QUEUE_ANSWER: "clippy_agent_queue_answer",
  AGENT_QUEUE_DECIDE: "clippy_agent_queue_decide",
  AGENT_QUEUE_HANDOFF: "clippy_agent_queue_handoff",
  AGENT_HOOKS_STATUS: "clippy_agent_hooks_status",
  AGENT_LISTENER_STATUS: "clippy_agent_listener_status",
  AGENT_CLAUDE_POPUPS_GET: "clippy_agent_claude_popups_get",
  AGENT_CLAUDE_POPUPS_SET: "clippy_agent_claude_popups_set",
  AGENT_HOOKS_PREVIEW: "clippy_agent_hooks_preview",
  AGENT_HOOKS_INSTALL: "clippy_agent_hooks_install",
  AGENT_HOOKS_UNINSTALL: "clippy_agent_hooks_uninstall",
};

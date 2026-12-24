# Changelog

All notable changes to this project will be documented in this file.

## [0.10.1] - 2026-12-25

### Changed

- Updated Electron to version 42, along with the build tools.

### Fixed

- PDF files added to Knowledge can be read in the installed app. Before, each one ended with "Error".

## [0.10.0] - 2026-12-24

### Added

- Empty chats open with the buddy asking what you would like to do, with a few options to click.
- `New chat` in the chat window's title bar, and `Back` to return to the chat from Chats and Options.
- `Try again` when a reply fails or is stopped before any text arrives.
- A `Knowledge` switch in the main chat, off until you turn it on, to answer from your files, Notion and Confluence. It shows once you have added something in Options > Knowledge.
- Both chats say so when parts of your Knowledge are sent to an online model.
- Computer use: choose when the buddy asks first in Settings > Advanced: before risky actions (the default), before every action, or never.
- Computer use: when the buddy needs your permission, it walks over to the button, points at it and puts a ring around it. The card asks in plain words ("Click "Delete" in Notepad?"), shows the time left, and can allow the same action for the rest of the task.
- Computer use: a `Use this PC` switch beside the message box in both chats, to talk without the buddy touching your apps.
- Computer use: `Ctrl+Alt+Esc` stops the buddy from any app, and a balloon shows the current step and `Stop` when the chat window is closed.
- Computer use: `Continue` after a task that was stopped or failed, and `None of these` when the buddy asks you to choose.
- Computer use: the buddy can scroll to reach things that are not on screen, and use right-click menus.

### Changed

- Your messages are on the right side of the chat and the buddy's on the left.
- The message box, microphone and Send button are one field that grows as you write. Unsent text is kept while you visit Chats or Options.
- The status bar shows a readable model name that opens the model settings.
- The chat's title names the selected buddy, and `Abort` is now `Stop`.
- Computer use: these now ask first as well: pressing Enter in a message or form, risky buttons in Portuguese, websites you didn't name, address bars, and opening terminals or unknown programs and files.
- Computer use: each step shows while it happens instead of after it, and steps that failed or were not allowed say so.
- Images in replies are shown as links instead of loading by themselves.
- `Knowledge` and `Use this PC` can't be on together, so that a web page can't talk the buddy into typing your notes somewhere. Turning one on turns the other off; if both were on, `Use this PC` stays on.
- While `Knowledge` is off, earlier answers that came from it are not sent to the model again.
- Updated build dependencies with security and bug fixes.

### Fixed

- Stop works at once with Gemini and Maritaca, and in the mini chat while Knowledge is still loading.
- The microphone icon was invisible in the Windows 98 theme.
- Computer use: an approval now applies only to the exact button or field on the card. Before, a window that changed in the meantime could put something else in its place.
- Computer use: when several buttons have the same name, the buddy no longer clicks the first one, and it no longer types if another window is in front.
- Computer use: saying no stops the whole task, and a stopped, refused or failed task no longer shows a check mark.
- Computer use: an error in the middle of a task no longer hides the steps already done.
- Computer use: Gemini chats failed on every message while it was turned on.
- Computer use: long tasks no longer overflow a local model's memory, and what the buddy types is no longer written to the log.
- Errors in the mini chat are in English.
- `Stop` no longer turns back into `Send` when a setting is saved, or a Knowledge source is looked up, while a reply is on its way.
- Errors from a model provider are no longer sent along with the next mini chat message.

## [0.9.0] - 2026-11-11

### Added

- Computer use (preview, Windows): turn on Settings > Advanced > Computer use and your buddy can open apps and Settings pages, read windows, click, type and press keys from the chat. It acts by the names of buttons and fields, and most actions run without taking over your mouse or keyboard. Deleting, sending, buying and similar actions (including their keyboard shortcuts) always ask you first with an Allow / Deny balloon, and the buddy asks you to choose when a request is ambiguous. Works with Local, OpenAI, Maritaca, OpenClaw and Hermes models; a local model of 4B or more (such as Qwen3 4B) is recommended.
- Voice input (preview, Windows): a microphone button in the chat window and the mini chat, and Ctrl+Alt+B from any app to start and stop listening. Speech is recognized on your PC with whisper.cpp (Portuguese, English and many other languages; the voice model downloads once, about 148 MB) and lands in the message box for you to review. The buddy puts on its headphones while it listens and stays silent so its sounds don't get recorded. Turn it on, pick a microphone or change the shortcut in Settings > Advanced > Voice input.
- While the buddy works on the PC, its reply shows the current step, then a "N steps" summary you can click to see every step.

### Changed

- Abort is available as soon as a reply starts, not only once text arrives. The mini chat has a Stop button while the buddy works, and Esc stops the task instead of only closing the balloon.
- When a request to a model fails, the error now says why instead of only "fetch failed".

### Fixed

- Settings > Model no longer scrolls down by itself or takes focus away from the Provider dropdown.

## [0.8.4] - 2026-11-08

### Fixed

- Maritaca and other OpenAI-compatible providers: models that only accept the default temperature no longer fail with a 400 error. The request is retried without the temperature setting.

## [0.8.3] - 2026-10-09

### Changed

- Win11 theme: the speech balloon close button now uses the Windows 11 dismiss icon with the title-bar hover and pressed states.
- Win11 theme: mini chat messages render markdown with proper paragraph, list and heading spacing.
- The mini chat balloon can grow taller and scrolls to the newest message as you send or as a reply streams in.
- Updated production dependencies and GitHub Actions.

## [0.8.2] - 2026-10-03

### Added

- Animation Studio: a Toggle Divider button draws a line above the selected frames so you can separate animation groups. The marker is saved with the frame.

### Changed

- Standardized animation names across agents: `Goodbye`, `Greeting`, `Thinking`, `Hearing` and `DoMagic` replace their variants, and `RestPose` is now an `Idle` clip.
- Merged split animations into one: `GetAttention`, the `Look*` family, `Move*`, `Read` and `Write` now play their Continued, Blink and Return parts as optional branches of a single animation.

### Fixed

- About 50 animations (including idle clips) looped forever and could freeze the idle cycle. They now have a chance to exit through a wind-down.


## [0.8.1] - 2026-10-03

### Fixed

- Release builds: the Windows build now downloads the llama.cpp runtimes, and macOS/Linux builds no longer fail when they are missing (they ship without the local engine for now). 0.8.0 failed to build and was never published.

## [0.8.0] - 2026-10-03

### Added

- Local models now run on a bundled llama.cpp server (CPU, Vulkan and CUDA) instead of node-llama-cpp. New Runtime and Context window settings, automatic fallback to the CPU if a GPU runtime fails, and a working Stop for streaming replies.
- The model list and the Options page show a spinner while a local model is still loading.
- Animation Studio: branching is clearer and links stay stable when you edit animations.
- The buddy animates while chatting.
- Muting sound makes the buddy play `Hearing` once.
- Chat window opens wider by default, and About links to the repository.

### Changed

- "Finished" agent notifications dismiss themselves after 15 seconds if nobody clicks them. "Needs your input" cards stay until answered.
- Processing and proactive-message animations play once instead of looping.
- The Assistant Gallery preview is silent.

### Fixed

- The model no longer reloads (and the buddy no longer restarts) when you toggle sound or other cosmetic settings.
- Chat animation cues from small models: `Idle*` clips are no longer offered in chat, prefixed cues like `[IdleGestureUp]` resolve to the real clip, and missing clips fall back to `Default`.
- Chat history stays template-safe.

## [0.7.3] - 2026-10-03

### Added

- Download feedback for automatic updates: the buddy announces that a new version is downloading, and the tray tooltip shows the download and ready-to-restart states.

### Fixed

- The buddy's notification balloon is no longer hidden behind the chat window: the buddy is raised (without taking focus) when an agent notification, OpenClaw message or update download arrives.

## [0.7.2] - 2026-10-03

### Fixed

- Claude Code and Codex hook notifications no longer need the OpenClaw listener checkbox: the local listener now starts automatically while either agent's hooks are installed. The checkbox now only controls OpenClaw (`/notify`), which is rejected while it is off.

## [0.7.1] - 2026-10-03

### Fixed

- `Start Office Buddies automatically when Windows starts` now sticks: the startup entry is written to the Windows Run key (pointing at the updater stub) instead of relying on a read-back that reported it as not launching.
- The tray icon loads in installed builds (the icon files now ship with the app).
- The close button on the chat window hides it to the tray and it stays hidden.
- Windows auto-update: releases now include the `RELEASES` and `.nupkg` files the updater needs, so `Check for Updates` can find new versions. On Windows the updater now reads the feed directly from the latest GitHub release instead of the cached public update service.

### Changed

- Refreshed the app icon (Windows, macOS and Linux builds).
- Documentation cleanup: removed the leftover upstream Clippy landing page from `docs/`, added Install and Documentation sections to the README, refreshed the local model list, and grouped the tutorials index.

### Fixed

- The OpenClaw skill now points to `Settings > Agents` for the listener and treats the Windows `portproxy` rule as required, matching the app's loopback-only binding.

## [0.7.0] - 2026-10-02

### Added

- Answer Codex's multiple-choice questions (Plan mode) from the balloon, just like Claude Code's.
- Any tool can now post questions, permission requests and notifications to the buddy and get the answer back, using the documented custom agent protocol (`/agent-event?agent=custom`).
- `Settings > Agents` can hide the Claude desktop app's own pop-ups while the buddy handles them (taskbar badges stay), and reminds you to do the same in the Codex app.
- `Settings > Agents` shows whether the listener is running, and why not.
- Animation cues in chat replies are recognised much more reliably: `[Thinking]` and `{GestureUp}` are picked up anywhere in a reply, common loose names such as `[hello]` or `[think]` map to the agent's real animations, and a half-streamed cue is held back until it is complete so it never flashes on screen. Code blocks, inline code, links and indexing like `x[Wave]` are never touched, and at most three animations are queued per reply.

### Changed

- Agents are now plugged in through small adapters, so the queue, the balloon and the installer no longer contain agent-specific code.
- Trimmed the built-in local model list to Gemma 3 (1B), Gemma 3 (27B) and Qwen3 (4B). Gemma 3 (4B and 12B), Phi-4 Mini and Llama 3.2 (1B and 3B) are no longer offered, and the `Company` column is gone from the model table.
- Rewrote the welcome message in the chat: it now introduces the buddy as a companion for your coding agents (finished notices, questions and approvals in the balloon), mentions the offline local model as a fallback, and says to right-click the buddy's head to open or close the window.

### Fixed

- Only one Office Buddies runs at a time; starting it again brings the running buddy to the front instead of starting a copy that can't receive agent events.
- Balloon tails now show in the Windows 98 and Windows XP designs.
- Linux `.deb` and `.rpm` packages build again in the release workflow.

## [0.6.16] - 2026-10-02

### Added

- The buddy now tells you when Claude Code or Codex needs your input or has finished. Requests queue in the speech balloon one at a time: "needs input" first, then oldest first, with one card per session. They never interrupt a balloon you're using; a badge on the buddy shows how many are waiting. `Open` takes you to the exact conversation in the Claude desktop app or the Codex app. "Finished" cards show a short generic message rather than the agent's reply.
- Claude Code's multiple-choice questions can be answered right in the balloon, Office Assistant style: click a bullet, or tick boxes and click `OK`. If you don't answer in about two minutes, or choose "Answer in Claude Code instead", Claude asks in its own window. When the app the session runs in is already in front, the buddy stays quiet and Claude asks there as usual. The same goes for "Finished" cards.
- Allow or deny Claude Code and Codex permission requests from the balloon. The card shows exactly what the agent wants to run. Codex now also reports whether it runs in the Codex app, VS Code or a terminal, so it follows the same "stay quiet when it's in front" rule.
- Added `Settings > Agents`, where you install or uninstall the Claude Code and Codex hooks with one click. It previews the exact config change and keeps a backup. The listener switch and port moved here from `Settings > Model`.
- Added Hermes as a chat provider alongside OpenClaw. Both use the same OpenAI-compatible agent harness connection.
- Added a [coding agent notifications tutorial](docs/tutorials/coding-agent-notifications.md), and documented the chat window, the Hermes provider, and theme development in the README.
- Added a Windows 11 UI design (`Win11`), built on 11.css with Fluent UI System Icons. It follows the Windows light/dark setting, uses native Windows 11 rounded corners for the chat window, and is now the default for new installs (existing installs keep their current design). New installs also default to the system font.

### Changed

- Redesigned the chat window in the style of Windows Messenger: messages now sit in a sunken white transcript as "Name says:" lines with small icons, the input is a larger multi-line box with a big `Send` button, and a status bar shows what the assistant is doing and the active model. The transcript also scrolls to the newest message automatically.

### Fixed

- Corrected the OpenClaw + Tailscale guide: the listener moved to `Settings > Agents`, and because it always binds to `127.0.0.1`, the Windows `portproxy` rule is a required step rather than a fallback.
- Fixed a stray 6px strip of background showing along the right and bottom edges of the chat window in both themes.
- Fixed the Windows XP theme painting over the XP.css window frame, so the chat window now keeps its full blue border and the scrollbar stays inside it.
- Restyled the title-bar `Chats` and `Options` buttons to match each theme: blue XP caption-style buttons in Windows XP, and properly sized raised buttons with a pressed state in Windows 98.
- Restored XP.css group box styling and added the missing border to XP text areas.
- Tightened the Windows 98 settings tabs, removed the doubled border on Windows 98 chat bubbles, and reduced the spacing between settings group boxes in both themes.

## [0.6.15] - 2026-05-16

### Changed

- Refined the Animation Studio frame editor with in-session field editing, a one-click branch-clear action, clearer button layout, pressed tab states, and save/undo controls together in the toolbar.
- Added Animation Studio session redo support and disabled the `Save`, `Undo`, and `Redo` buttons whenever there is nothing to do.
- Polished the Animation Studio preview and tab layout with cleaner alignment, centered preview controls, an in-canvas frame counter, and roomier editor tabs.
- Added animation-level duplication controls in Animation Studio and reorganized the animation action block into a tighter 2x2 layout.
- Expanded Animation Studio frame multi-select editing so `Up`, `Down`, and `Delete` act on all selected frames together, matching the existing keyboard delete behavior.
- Added Animation Studio frame copy/paste shortcuts so selected frames can be copied with `Ctrl+C` and pasted into the current animation with `Ctrl+V`.
- Improved Animation Studio branch previewing with a per-path `Prob` overlay, cleaner top-corner preview badges, and preview path options that now reflect only real branch outcomes while still allowing looping playback when switching branch views.
- Improved Animation Studio branch editing so additional splits can be created from fallback paths and branch probabilities are calculated cumulatively along the selected preview path.
- Tightened the Animation Studio frame inspector layout by placing `Duration`/`Sound` and `Exit Branch`/`Branch Frame Index` side by side and shrinking the inline sound preview button.
- Separated the selected-frame preview from the main Animation Preview so clicking frames no longer changes the looping preview state or branch probability readout.
- Updated the bundled Genius assistant animation data with the latest frame, branch, and sound edits from Animation Studio.
- Updated the bundled Bonzi assistant animation data with the latest frame additions, branching changes, and animation cleanup from Animation Studio.
- Updated the bundled Merlin assistant animation data with the latest frame timing, branch, and image-sequence edits from Animation Studio.
- Updated the bundled Lifey assistant animation data with the latest Animation Studio edits.

### Fixed

- Fixed Animation Studio frame editing for numeric sprite-frame references so generated animations show their frame numbers instead of `n/a` and do not lose their image when another field is edited.

## [0.6.14] - 2026-04-05

### Changed

- Updated the GitHub release workflow to publish tag builds as visible releases instead of draft-only releases.

### Fixed

- Fixed the Ubuntu release job by installing the Linux packaging tools required for Electron Forge `.deb` and `.rpm` makers before running `npm run make`.

## [0.6.13] - 2026-04-05

### Changed

- Upgraded the packaged Electron runtime and refreshed transitive Vite bundler dependencies to clear the shipped Electron, Rollup, and Picomatch security advisories without changing the app's build flow.

### Fixed

- Fixed GitHub Actions installs by aligning the ESLint toolchain on ESLint 9 so `npm ci` succeeds again in CI and release workflows.
- Fixed production dependency auditing by overriding vulnerable transitive packages used by document parsing and local-model support, bringing production audit results back to zero known vulnerabilities.

## [0.6.12] - 2026-04-02

### Fixed

- Fixed OpenClaw remote chat setup so Office Buddies loads model IDs from the configured gateway instead of using stale hardcoded model names that newer OpenClaw servers reject as invalid.
- Fixed the OpenClaw fallback model used by chat and proactive action feedback so requests default to the generic `openclaw` model ID instead of invalid legacy values.

## [0.6.11] - 2026-03-29

### Fixed

- Hardened Windows always-on-top recovery for the assistant and chat windows by reasserting their top-most state after show, restore, focus, blur, and minimize-protection transitions so they are less likely to slip behind other apps.

## [0.6.10] - 2026-03-28

### Added

- Added a native Windows tray icon and tray menu so Office Buddies can be restored, opened to chat or settings, toggled to start with Windows, or quit from the notification area.

### Changed

- Changed Windows window behavior so the assistant overlay and chat window stay out of the taskbar and the app continues running in the background until explicitly quit from the tray.

### Fixed

- Fixed a packaged Windows startup crash where eager knowledge-parser imports pulled PDF.js into the main process and failed on missing browser-only globals such as `DOMMatrix`.
- Fixed the Windows tray icon in packaged builds by resolving it from the installed executable instead of a missing bundled asset path.

## [0.6.9] - 2026-03-28

### Added

- Added native `Notion` knowledge integrations, including secure token storage, connection testing, and support for attaching Notion as a reusable connected source.

### Changed

- Connected-source retrieval can now search shared Notion pages and fetch page markdown at question time, alongside the existing Confluence flow.
- Updated Knowledge settings and tutorial copy so the integration picker, saved integration list, and setup guidance all reflect Notion support.

### Fixed

- Fixed connected-source integration editing so saved integrations can be updated in place without detaching their attached knowledge sources.
- Improved Confluence connection diagnostics to surface clearer connection-test and retrieval feedback when credentials or permissions are wrong.
- Fixed Windows release packaging so the Squirrel installer uses the actual packaged executable name, and cleaned up the Forge config to satisfy TypeScript.

## [0.6.8] - 2026-03-28

### Changed

- Moved the assistant gallery into `Options > Appearance`, placing it after the existing appearance controls instead of exposing it as a separate top-level gallery view.
- Refined the embedded assistant gallery layout with clearer separation from the rest of Appearance settings and tighter preview/navigation spacing.
- Updated the Office Assistant title-bar navigation so `Chats` and `Options` stay visible together more consistently and no longer bounce users back to the main chat when re-clicking `Chats`.

## [0.6.7] - 2026-03-13

### Added

- Added `KNO-57`: a "Start Office Buddies automatically when Windows starts" option in Advanced settings.
- Added Windows startup registration handling that persists the preference and applies it through Electron's login-item integration for installed Windows builds.

### Changed

- Startup settings now reconcile the stored preference with the actual Windows login-item state so the UI reflects the real system registration result.
- The startup toggle is shown as available only in installed Windows builds, avoiding accidental registration during development runs.

## [0.6.6] - 2026-03-08

### Added

- Added support for sending real mini-chat screenshot attachments through the remote multimodal provider pipeline, including OpenAI-compatible `image_url` messages and Gemini `inlineData`.
- Added a rewritten `KNO-23` delivery summary documenting the mini-chat, screenshot capture flow, multimodal transport, follow-ups, and remaining vision-related gaps.

### Changed

- Continued refining the Buddy mini-chat into an assistant-first reply panel with hidden user prompts, proactive-style follow-up loading, and clearer `Thinking` versus `Writing` animation transitions.
- Reworked the pending screenshot UI to use compact attachment icons, support multiple screenshots per turn, and allow lightweight removal of the most recent pending capture.
- Tightened mini-chat spacing, paragraph rendering, top-bar control layout, and attachment presentation so the bubble feels more native to the Buddy UI.

### Fixed

- Fixed mini-chat screenshot prompts so attached images are sent as actual multimodal payloads instead of text-only placeholders.
- Fixed several mini-chat layout issues including bubble cropping, empty header artifacts, close-button overlap, oversized attachment controls, and excessive paragraph spacing in assistant replies.

## [0.6.5] - 2026-03-08

### Added

- Added a `Ctrl+Enter` mini-chat shortcut that opens a compact speech-bubble reply panel above the assistant.
- Added inline mini-chat screenshot capture with `Ctrl+E`, including support for stacking multiple screenshots before send.
- Added remote multimodal screenshot delivery for mini-chat attachments using OpenAI-compatible `image_url` payloads and Gemini `inlineData`.
- Added mini-chat follow-up loading so users can request suggested next actions and continue the exchange from button clicks.

### Changed

- Reworked the mini-chat from a two-sided chat into an assistant-focused reply panel that keeps user prompts hidden and shows assistant replies as speech text.
- Updated mini-chat animation behavior so the assistant uses `Thinking` before the first streamed token and `Writing` while streaming the reply.
- Refined mini-chat layout and spacing, including tighter paragraph/list rendering, cleaner top-bar controls, compact attachment indicators, and improved bubble sizing/positioning.

## [0.6.4] - 2026-03-08

### Fixed

- Keep Office Buddies and the chat window visible during `Win + D` when their always-on-top options are enabled.

## [0.6.3] - 2026-03-01

### Changed

- Updated chat message layout so both user and assistant messages auto-size to their content instead of stretching across the full row.
- Replaced justified chat text with left-aligned message content for cleaner wrapping and more natural readability.

## [0.6.2] - 2026-02-24

### Added

- **Feat: Proactive Integration**: Implemented an HTTP server listener (default port 5050) to receive remote notifications and commands from OpenClaw agents.
- **Feat: Interactive Buttons**: Proactive messages now support multiple-choice buttons rendered in the classic speech balloon.
- **Feat: Feedback Loop**: Integrated a bridge to send button interactions back to the OpenClaw agent for real-time responses.
- **Feat: Looping Animations**: Added support for persistent looping animations (urgent alerts) via the `loop` parameter in proactive payloads.
- **Feat: Prioritization Setting**: Added "Prioritize App Notifications" option to allow agents to bypass mobile notifications when the desktop app is active.
- **Feat: Response Routing**: Proactive replies now include `reply_to` bubble metadata so follow-up actions are routed back to the correct conversation context.
- **UI: Classic Balloon Style**: Proactive messages now appear in the nostalgic yellow speech balloon with "blue dot" selection markers.
- **UI: Vertical Button Layout**: Stacked proactive message buttons vertically for better readability and a cleaner list-style interface.
- **UX: Auto-Chat Handover**: Every proactive message now automatically includes an "Open in chat" button for seamless transition to full conversation mode.
- **UX: SendMail Animation**: Assistant now plays the classic `SendMail` animation when a proactive response is being sent back to the server.
- **Docs**: Added a comprehensive `openclaw-officebuddies-tailscale.md` integration guide, a ready-to-use OpenClaw Skill, and the required gateway configuration notes for Office Buddies chat support.

### Changed

- Proactive configuration (Enable/Port/Prioritize) is now dynamically shown in the **Model** tab only when the **OpenClaw** provider is selected.
- Proactive notifications no longer force the main chat window open, keeping the interaction focused within the classic speech balloon.

## [0.6.1] - 2026-02-22

### Added

- Added Windows global shortcut `Win+F4` for Buddy action: "Explain in a simple way" (`explain-simple`).
- Buddy shortcut executions are now persisted as new chats automatically (user prompt + assistant reply).

### Changed

- Buddy shortcut generation now follows the selected provider configuration more consistently, including OpenClaw when configured.
- Restored Buddy speech balloon auto-dismiss behavior (requires no manual close for each response).

## [0.6.0] - 2026-02-22

### Added

- Added OpenClaw as an optional remote provider in the app model settings and provider flow.
- Added OpenClaw setup documentation at `docs/openclaw-officebuddies-tailscale.md`.
- Added project branding assets used by README (`assets/logo.png` and screenshots under `assets/screenshots/`).

### Changed

- Updated README header/badges and feature list to reflect Office Buddies branding and OpenClaw support.
- Updated repository metadata references to `kadmielp/Office-Buddies`.
- Updated license attribution to include both the original author and fork maintainer.
- Rolled Electron runtime back to `35.1.4` to avoid a Windows inactive-window title regression.

## [0.5.7] - 2026-02-21

### Added

- Added Buddy selected-text actions:
  - `Define`
  - `Summarize`
  - `Explain Like I'm 5`
  - `Rewrite Friendly`
- Added Windows global shortcut support for Buddy actions:
  - `Win+F2` for define
  - `Win+F3` for summarize
  - `Win+F5` for rewrite
- Added classic speech balloon controls:
  - close (`X`) button
  - `Try again` action (reruns current Buddy action)
  - `Open in chat` action (moves context into chat view)
- Added new main-process modules for Buddy workflow:
  - `src/main/buddy-actions.ts`
  - `src/main/shortcuts.ts`

### Changed

- Buddy summarize/rewrite now use configured remote provider generation when available, with fallback behavior when not configured.
- Improved Windows selected-text capture reliability for shortcut actions by:
  - delaying key-send to avoid modifier conflicts
  - polling clipboard for capture completion
  - adding copy-method fallback
  - restoring original clipboard content after capture
- Improved speech balloon readability and compatibility with vintage styling:
  - better multiline formatting for definition output
  - refined option row visuals and spacing
  - larger scroll-safe balloon area for longer responses
- Shortcut-driven Buddy actions now prefer `Thinking`/`Processing` animation behavior and are separated from chat response-driven animation selection.

## [0.5.6] - 2026-02-20

### Added

- Added `Advanced > Sound` mute/unmute control with state icon feedback:
  - `speaker_on.png` when sound is enabled
  - `speaker_off.png` when sound is muted
- Added persisted `settings.disableSound` state to control app-wide assistant audio behavior.

### Changed

- Assistant sound playback now respects the global sound setting in both:
  - desktop assistant animations
  - assistant gallery previews
- Auto-update repository configuration now resolves from this app's `package.json` repository field instead of a hardcoded upstream repo.
- Update comparison lookup for latest GitHub release now uses the resolved repository.
- Increased idle animation wait interval from `6s` to `60s` between idle animation runs.

## [0.5.5] - 2026-02-20

### Added

- Added `Seq Add` mode in Animation Studio map toolbar to append frames by clicking map cells in sequence order.
- Added global preview path controls so branch-path selection can be changed regardless of currently selected frame.
- Added Windows launcher at repo root: `run-animation-studio.cmd`.

### Changed

- Animation Studio save flow now reloads the saved agent definition from disk after each save to keep UI and file state in sync.
- Improved frame list branch summary rendering to include all branch targets/weights for a frame.
- Updated multi-frame duplicate behavior to keep duplicated frames selected for immediate reordering.

### Fixed

- Fixed branch edit behavior when fields are cleared: clearing both `Branch Frame Index` and `Weight` now removes the branch entry.
- Fixed persistence issues where apply/save feedback could look successful while stale state remained in editor.
- Fixed Merlin animation integrity issue with an out-of-range `frameIndex` in `Announce`.

### Removed

- Removed `DoMagic1` and `DoMagic2` from Merlin and consolidated into `DoMagic`.
- Removed old Animation Studio launchers from `tools/animation-studio` (`run.cmd`, `run.sh`).

## [0.5.4] - 2026-02-20

### Added

- Animation Studio frame editor support for branch-weight editing (`Branch Frame Index` + `Weight (%)`).
- Preview path selector (`<` / `>`) under `Animation Preview` to force which available branch path is shown when multiple next-path options exist.
- Keyboard frame deletion in Animation Studio: pressing `Delete` on the frame list removes selected frame(s).
- Expanded Enter-to-apply behavior in Animation Studio typed fields:
  - `Duration`
  - `Exit Branch`
  - `Branch Frame Index`
  - `Weight`
  - `Images` via `Ctrl+Enter` / `Cmd+Enter`

### Changed

- Animation Studio preview no longer hard-resets to frame `0` every time a different animation is selected.
- Animation Studio preview path forcing now restarts playback immediately so selected endings can be verified quickly.

### Removed

- Removed `exitBranch` properties from all agent definitions under `assets/agents/*/agent.js`.

## [0.5.3] - 2026-02-20

### Added

- Added a standalone Win98-style Animation Studio at `tools/animation-studio` for visual editing of assistant animation data.
- Added Animation Studio support for:
  - loading assistant `agent.js`, `map.png`, and `sounds-mp3.js`
  - map-based frame picking with zoom controls
  - frame CRUD and reordering
  - multi-frame selection with invert-order action
  - animation create/rename/delete
  - sound-library tab with per-sound play buttons and frame assignment
  - looping animation preview with optional sound and `exitBranch` path following
  - inline edit apply via Enter key on `Duration` and `Exit Branch`
  - session undo support
- Added Animation Studio documentation in `README.md` with setup and end-to-end usage flow.

### Changed

- Animation Studio save behavior now writes directly to `assets/agents/<Agent>/agent.js` without generating `.bak` files.
- Refined Animation Studio preview/audio controls to use:
  - a single Play/Stop toggle button
  - a text-based `Sound: Off/On` toggle for preview audio.

## [0.5.2] - 2026-02-16

### Added

- Added animation-authoring workflow documentation in `README.md`, including:
  - frame-array targeting (`frameIndex`/`exitBranch`)
  - branch weight behavior
  - map/frame reference overlay usage
  - flow overlay generation and interpretation
- Added `tools/generate-animation-flow-overlay.ps1` to generate per-animation flow diagnostics with:
  - path probabilities
  - reachable vs unreachable timeline frames
  - dual output modes (`frame#` and pixel coordinates)

### Changed

- Added or refreshed inline `// #<index>` frame-array comments in agent animation timelines to make editing and branching references easier.

## [0.5.1] - 2026-02-16

### Changed

- Local model prompt wrapper now reinforces language-following behavior by instructing replies to match the user's latest message language and avoid mixed-language answers unless explicitly requested.
- Development start script now sets `NODE_LLAMA_CPP_GPU=auto` by default to avoid invalid or stale environment values and improve backend auto-selection reliability.

## [0.5.0] - 2026-02-16

### Added

- Added `address_book-0.png` next to the `Chats` page title.
- Added `info.png` next to the `About` page title.
- Added provider-status icon to the AI Provider row:
  - Local provider shows `network_drive_off.png`
  - Remote providers show `network_drive_on.png`
- Added state-based icon for `Advanced > Automatic Updates`:
  - `satellite_updates_on.png` when updates are enabled
  - `satellite_updates_off.png` when updates are disabled
- Added `tools/generate-map-reference.ps1` to generate per-agent frame-reference overlays for `assets/agents/*/map.png`.
- Generated `map-reference-overlay.png` (pixel coordinates) and `map-reference-frame-overlay.png` (frame indices) files for all agents to support manual frame-map validation.
- Added support for numeric frame references in animation frames: `images` can now use frame indices in addition to pixel coordinates.
- Added a classic assistant right-click context menu with:
  - `Hide`
  - `Options...`
  - `Choose Assistant...`
  - `Animate!`
- Added a dedicated Win98-style `Office Assistant` gallery view for `Choose Assistant...`, including Back/Next navigation and OK/Cancel selection flow.
- Added per-assistant gallery copy (speech bubble + name/description) for Clippit, F1, Merlin, Links, Rocky, Bonzi, Genie, Genius, Peedy, and Rover.
- Added live assistant preview rendering in the gallery selector box using agent sprite animations.
- Added sound playback to assistant gallery previews by honoring frame-level sound keys from each assistant's sound pack.

### Changed

- Main assistant window now defaults to the lower-right corner of the primary display work area (with margin) instead of centered startup placement.
- Restored startup chat behavior to follow `Appearance > Window Options > Always open chat when Office Buddies starts`.
- Fixed startup setting hydration race for `alwaysOpenChat` so persisted `false` no longer auto-opens chat during initialization.
- Improved always-on-top reliability for both assistant and chat windows by reapplying settings after window lifecycle events and chat show/toggle transitions.
- Improved z-order consistency when toggling `chatAlwaysOnTop` so assistant and chat top-most policies stay independent.
- Added a blocking `Preparing new chat...` loading overlay (using `assets/loading.gif`) during `New Chat` model/session reset to prevent accidental clicks.
- Chat input focus is now restored automatically after responses complete, so you can continue typing without clicking the textarea again.
- Local model session lifecycle operations are now serialized, with recovery for transient `Unexpected message type: stopped` startup/session errors.
- Updated the Google provider label in `Settings > Model` from `Google Gemini` to `Google`.
- Google provider remote model list now only shows models whose names start with `gemini` or `gemma`.
- Assistant message avatar now uses `src/renderer/images/icons/msagent.png` instead of `src/renderer/images/animations/Default.png`.
- Shifted chat avatars down by 3px for improved message alignment.
- Prompt source behavior is now stricter:
  - `settings.systemPrompt` is seeded from `DEFAULT_SYSTEM_PROMPT` only when missing.
  - Existing `settings.systemPrompt` values in `config.json` are no longer auto-overwritten by legacy-default migration logic.
- Improved `Advanced > Delete All Models` UX:
  - Shows `recycle_bin_full.png` when local models are downloaded and `recycle_bin_empty.png` otherwise.
  - Delete button is disabled when no local models are downloaded.
  - Deleting all models now always asks for confirmation.
  - Layout was adjusted for more consistent icon/text/button alignment.
- Deletion actions now trigger the `EmptyTrash` assistant animation in more places:
  - `Settings > Model > Delete Model`
  - `Settings > Advanced > Delete All Models`
  - `Chats > Delete Selected`
  - `Chats > Delete All Chats`
- Animation trigger reliability was improved by resetting the animation key after playback and before re-triggering, so repeated deletes continue to animate.
- Fixed startup auto-download behavior so deleting local models later does not unintentionally re-trigger the "download default model" startup path.
- Fixed startup failure when `config.json` is saved with a UTF-8 BOM (`EF BB BF`), which previously caused `electron-store` JSON parse errors (`Unexpected token 'ï»¿'`) during app initialization.
- `deleteAllModels` in the main process now returns a success boolean and uses `force: true` for folder removal to improve deletion robustness.
- Fixed chat-list refresh behavior so new chats appear in `Chats` immediately after sending messages, without requiring app restart.
- Frame overlay labels now show source coordinates only (for example, `0,0`) without reference-count suffixes.
- Updated renderer frame resolution to convert frame indices to source coordinates using each agent map's grid.
- `Choose Assistant...` now opens the new assistant gallery view instead of the general settings tab.
- Menu-driven view changes now force-open the chat window so `Options...` and `Choose Assistant...` reliably display their target UI.
- While the assistant gallery is open, the desktop assistant is hidden to reduce overlap with selection UI.
- Gallery preview animation now plays `GetAttention` once (with fallback to `Greeting`/`Show`/`Default`) and does not loop continuously.
- Updated assistant-gallery descriptions to remove the `Name:` prefix in the body copy.
- Moved gallery navigation buttons (`< Back`, `Next >`) inside the assistant fieldset and centered them.
- Stabilized assistant-gallery layout so navigation buttons stay in a fixed position regardless of description length (including longer text like Merlin).
- Moved `Gallery` and `Options` controls into the title bar for assistant/settings flows, matching the existing header control pattern.
- `Options` in the assistant header now opens the shared settings view (`settings-general`) instead of being disabled.
- Added persistent pressed-state visual feedback for selected header controls:
  - `Gallery` is pressed in assistant gallery view
  - `Options` is pressed in settings views
  - `Chats` is pressed in chat-history view
- Assistant left-click now toggles chat window visibility (open/close) and forces `chat` view when opening.
- Fixed chat-window visibility synchronization to avoid unintended open/close toggles and improve chooser open reliability.
- Closing the chat window while on assistant gallery now resets view state to `chat`, preventing stale hidden-assistant states.
- Assistant visibility logic now hides the desktop assistant only when assistant gallery is active and the chat window is actually open.

### Removed

- Removed the `Agent` selector section from `Settings > Appearance`; assistant selection is now handled via `Choose Assistant...` / assistant gallery.
- Removed the `Settings` button from the main chat title-bar controls.

## [0.4.7] - 2026-02-15

### Removed

- Legacy `extract-animations` workflow from `package.json`.
- Deprecated animation extraction script `tools/extract-animations.sh`.
- Legacy generated animation modules:
  - `src/renderer/clippy-animations.tsx`
  - `src/renderer/clippy-animation-helpers.tsx`
- Legacy source assets used only by the old extraction pipeline:
  - `assets/animations/clippy/animations.json`
  - `assets/animations/clippy/map.png`

## [0.4.6] - 2026-02-15

### Added

- Multi-provider chat support with selectable AI providers: Local (GGUF), OpenAI, Google Gemini, and Maritaca.
- Provider settings in `Settings > Model` for API key and remote model configuration.
- Remote model discovery based on the configured API key, with a model dropdown and manual refresh action.
- New IPC channels for remote provider operations (`AI_FETCH_MODELS`, `AI_PROMPT`).

### Changed

- Remote provider requests now run in the Electron main process (via IPC) instead of the renderer.
- Maritaca integration now follows OpenAI-compatible usage with internal base URL handling (`https://chat.maritaca.ai/api`).
- Added Maritaca model-list fallback to `sabia-3` when provider model listing is unavailable.

## [0.4.5] - 2026-02-15

### Added

- Agent personality profiles and appearance context for each selectable agent.
- Dynamic prompt token expansion support for:
  - `[AGENT_NAME]`
  - `[AGENT_PERSONALITY]`
  - `[AGENT_APPEARANCE]`
  - `[LIST OF ANIMATIONS]`
- New chat control button in `Chats` view.
- Native right-click `Animation` menu for selecting agent animations.

### Changed

- Chat prompt generation now uses the selected agent's personality/appearance and animation keys.
- Agent changes now trigger a model reload so the resolved system prompt is refreshed immediately.
- Animation-key parsing now validates against the selected agent's animation set (instead of legacy static keys).
- Animation selection from the context menu now plays once, then returns to automatic behavior.
- Animation completion now waits for actual animation end, with a watchdog fallback for branch-heavy animations.
- Agent switching now plays goodbye on the current agent, then welcome on the newly selected agent.
- Welcome animation selection now prefers `Greeting` before `Show` for better visibility on agents with very short `Show` animations.
- `Animation` context-menu entries are now sorted alphabetically.
- Starting a new chat now hard-resets the model session context.
- Selecting a chat now hard-resets the model session first, then restores that chat's saved context.
- `Chats` view action buttons moved below the table.
- Removed the `Back to Chat` button from `Settings`.
- User messages are now right-aligned with the user icon on the right.
- Parameters now show the fully resolved system prompt for the selected agent as read-only text.
- Chat input is disabled while the model is answering.

## [0.4.4] - 2026-02-15

### Added

- Agent pack support from `assets/agents/*` (including sprite maps and per-agent animation definitions).
- Frame-level sound playback from agent sound packs.
- Added more agents and sounds, with assets sourced from [pi0/clippyjs](https://github.com/pi0/clippyjs).
- New Appearance setting to choose the active agent.
- Dynamic main-window resize based on selected agent frame size.
- `Fork Notice` in `README.md` to clearly credit the original project and creators.
- Explicit acknowledgement for Felix Rieseberg in `README.md`.

### Changed

- Reworked renderer animation flow to play timeline-based agent animations from `agent.js` data.
- Updated Microsoft acknowledgement text in `README.md` to reflect the fork author's own voice.

### Notes

- Packaging can be produced unsigned by setting `IS_CODESIGNING_ENABLED=false` when signing tools are not present.

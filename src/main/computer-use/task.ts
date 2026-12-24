import { globalShortcut } from "electron";

import {
  HANDS_STOP_SHORTCUT,
  HandsTaskUpdate,
} from "../../shared/computer-use";
import { IpcMessages } from "../../shared/ipc-messages";
import { getLogger } from "../logger";
import { getMainWindow, isChatWindowShown } from "../windows";

// The tasks using the PC right now: what the balloon shows, and how to stop
// them from anywhere (the buddy's windows are often behind the app it uses).
const running = new Set<AbortController>();
let hasStopKey = false;

export function stopHandsTasks() {
  for (const controller of running) controller.abort();
}

function send(update: HandsTaskUpdate) {
  getMainWindow()?.webContents.send(IpcMessages.HANDS_TASK, update);
}

export function trackHandsTask(controller: AbortController) {
  running.add(controller);
  if (!hasStopKey) {
    hasStopKey = globalShortcut.register(HANDS_STOP_SHORTCUT, stopHandsTasks);
    if (!hasStopKey) {
      getLogger().warn(`${HANDS_STOP_SHORTCUT} is taken by another app`);
    }
  }

  return {
    onStep: (step: string, app: string) =>
      send({
        task: {
          step,
          app,
          stopKey: hasStopKey,
          chatVisible: isChatWindowShown(),
        },
      }),
    finish: (reply: string) => {
      running.delete(controller);
      if (running.size === 0 && hasStopKey) {
        globalShortcut.unregister(HANDS_STOP_SHORTCUT);
        hasStopKey = false;
      }
      send({ task: null, reply });
    },
  };
}

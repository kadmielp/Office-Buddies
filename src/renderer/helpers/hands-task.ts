import { useSyncExternalStore } from "react";

import { HandsTask } from "../../shared/computer-use";
import { clippyApi } from "../clippyApi";

// What the buddy is doing on the PC right now, for the balloon and the chat.
let current: HandsTask | null = null;
const listeners = new Set<() => void>();

clippyApi.onHandsTask(({ task }) => {
  current = task;
  listeners.forEach((listener) => listener());
});

export function useHandsTask(): HandsTask | null {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => current,
  );
}

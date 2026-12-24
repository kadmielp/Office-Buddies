import { BrowserWindow, Rectangle, screen, systemPreferences } from "electron";

import { placeBuddy, PointDirection } from "../../shared/point-placement";
import { getAgentQueue } from "../agent-events";
import { getMainWindow } from "../windows";

// Points at the control the buddy wants permission for: a ring around it, and
// the buddy standing next to it. Undone before the action runs, so neither is
// in the way.

const RING_MARGIN = 6;
const GLIDE_STEPS = 12;
const GLIDE_STEP_MS = 16;

let ring: BrowserWindow | null = null;
// Where the buddy stood (its bottom right corner, which it keeps when its
// balloon opens and closes), and where it was sent.
let home: { right: number; bottom: number } | null = null;
let sentTo: { right: number; bottom: number } | null = null;
let glide: NodeJS.Timeout | null = null;

export function pointAt(
  requestId: string,
  character: { width: number; height: number },
): PointDirection | null {
  const target = getAgentQueue().find((item) => item.id === requestId)
    ?.permission?.target;
  const window = getMainWindow();
  if (!target || !window || window.isDestroyed()) return null;

  stopPointing();
  // The helper reports physical pixels.
  const [x, y, width, height] = target;
  const rect = screen.screenToDipRect(null, { x, y, width, height });
  const { workArea } = screen.getDisplayMatching(rect);
  showRing(rect);

  const bounds = window.getBounds();
  const place = placeBuddy(rect, bounds, character, workArea);
  if (!place) return null;

  home = corner(bounds);
  sentTo = { right: place.x + bounds.width, bottom: place.y + bounds.height };
  moveTo(window, sentTo);
  return place.direction;
}

export function stopPointing() {
  if (ring && !ring.isDestroyed()) ring.destroy();
  ring = null;
  if (glide) clearInterval(glide);

  const wasGliding = glide !== null;
  glide = null;
  const window = getMainWindow();
  if (home && sentTo && window && !window.isDestroyed()) {
    const now = corner(window.getBounds());
    // Dragged somewhere else in the meantime: leave it where the user put it.
    if (
      wasGliding ||
      (Math.abs(now.right - sentTo.right) < 3 &&
        Math.abs(now.bottom - sentTo.bottom) < 3)
    ) {
      setCorner(window, home);
    }
  }
  home = null;
  sentTo = null;
}

function corner({ x, y, width, height }: Rectangle) {
  return { right: x + width, bottom: y + height };
}

// The size is read once per move: on scaled screens getBounds rounds up, so
// writing back what it says on every frame would make the window grow.
function setCorner(
  window: BrowserWindow,
  { right, bottom }: { right: number; bottom: number },
  { width, height }: { width: number; height: number } = window.getBounds(),
) {
  window.setBounds({
    x: Math.round(right - width),
    y: Math.round(bottom - height),
    width,
    height,
  });
}

function moveTo(window: BrowserWindow, to: { right: number; bottom: number }) {
  if (systemPreferences.getAnimationSettings().prefersReducedMotion) {
    setCorner(window, to);
    return;
  }

  const size = window.getBounds();
  const from = corner(size);
  let step = 0;
  glide = setInterval(() => {
    step++;
    if (window.isDestroyed() || step >= GLIDE_STEPS) {
      clearInterval(glide!);
      glide = null;
    }
    if (window.isDestroyed()) return;

    const t = step / GLIDE_STEPS;
    const eased = 1 - (1 - t) ** 3;
    setCorner(
      window,
      {
        right: from.right + (to.right - from.right) * eased,
        bottom: from.bottom + (to.bottom - from.bottom) * eased,
      },
      size,
    );
  }, GLIDE_STEP_MS);
}

function showRing(rect: Rectangle) {
  ring = new BrowserWindow({
    x: Math.round(rect.x) - RING_MARGIN,
    y: Math.round(rect.y) - RING_MARGIN,
    width: Math.round(rect.width) + RING_MARGIN * 2,
    height: Math.round(rect.height) + RING_MARGIN * 2,
    minWidth: 1,
    minHeight: 1,
    show: false,
    frame: false,
    transparent: true,
    hasShadow: false,
    thickFrame: false,
    roundedCorners: false,
    resizable: false,
    focusable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    title: "Office Buddies pointer",
  });
  ring.setIgnoreMouseEvents(true);
  ring.setAlwaysOnTop(true, "screen-saver");
  // The .clippy class is what the app's font settings look for in each window.
  void ring.loadURL(
    `data:text/html,${encodeURIComponent(
      '<body class="clippy" style="margin:0;height:100vh;box-sizing:border-box;border:3px solid #ffb900;border-radius:8px;box-shadow:inset 0 0 0 1px #000">',
    )}`,
  );
  const shown = ring;
  shown.once("ready-to-show", () => {
    if (!shown.isDestroyed()) shown.showInactive();
  });
}

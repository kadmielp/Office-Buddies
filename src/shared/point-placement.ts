// Which way the target is, seen by the user.
export type PointDirection = "left" | "right" | "up" | "down";

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

const GAP = 14;

/**
 * Where to put the buddy's window so it stands beside the target without
 * covering it. The character is in the window's bottom right corner; its
 * balloon fills the space above. Null when no spot fits on the screen.
 */
export function placeBuddy(
  target: Box,
  window: { width: number; height: number },
  character: { width: number; height: number },
  area: Box,
): { x: number; y: number; direction: PointDirection } | null {
  const { width, height } = window;
  const middleX = target.x + target.width / 2;
  const middleY = target.y + target.height / 2;
  const level = middleY + character.height / 2 - height;
  // The character's left edge is this far into the window.
  const inset = width - character.width;
  const under = target.y + target.height + GAP;
  const over = target.y - GAP - height;

  const spots = [
    // Character to the right, balloon above it.
    { x: target.x + target.width + GAP - inset, y: level },
    { x: target.x - GAP - width, y: level },
    // The whole window beside it, for targets near the top.
    { x: target.x + target.width + GAP, y: level },
    { x: middleX - inset - character.width / 2, y: under },
    { x: middleX - inset - character.width / 2, y: over },
  ];

  for (const spot of spots) {
    const x = Math.round(clamp(spot.x, area.x, area.x + area.width - width));
    const y = Math.round(clamp(spot.y, area.y, area.y + area.height - height));
    const balloon = { x, y, width, height: height - character.height };
    const body = { x: x + inset, y: y + balloon.height, ...character };
    const fits = width <= area.width && height <= area.height;
    if (fits && !overlaps(balloon, target) && !overlaps(body, target)) {
      const dx = middleX - (body.x + body.width / 2);
      const dy = middleY - (body.y + body.height / 2);
      const direction =
        Math.abs(dx) >= Math.abs(dy)
          ? dx < 0
            ? "left"
            : "right"
          : dy < 0
            ? "up"
            : "down";
      return { x, y, direction };
    }
  }

  return null;
}

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

function overlaps(a: Box, b: Box) {
  return (
    a.x < b.x + b.width &&
    b.x < a.x + a.width &&
    a.y < b.y + b.height &&
    b.y < a.y + a.height
  );
}

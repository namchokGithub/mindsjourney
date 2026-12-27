export type Box = { left: number; top: number; right: number; bottom: number };

/** Half of the arrow, with a little space around it. */
const REACH = 30;
const STEP = 6;

export const isInside = (x: number, y: number, { left, top, right, bottom }: Box, margin = 0) =>
  x > left - margin && x < right + margin && y > top - margin && y < bottom + margin;

export const centerOf = ({ left, top, right, bottom }: Box) => ({
  x: (left + right) / 2,
  y: (top + bottom) / 2,
});

/**
 * Where an arrow into the direction (dx, dy) stands: at the edge of the free area, or closer to its
 * middle when a control is there. Pixels, with y downward.
 */
export function placeArrow(dx: number, dy: number, area: Box, controls: Box[]) {
  const center = centerOf(area);
  const length = Math.hypot(dx, dy);
  const [x, y] = length > 0 ? [dx / length, dy / length] : [1, 0];
  const halfWidth = Math.max(0, (area.right - area.left) / 2 - REACH);
  const halfHeight = Math.max(0, (area.bottom - area.top) / 2 - REACH);
  let distance = Math.min(
    x === 0 ? Infinity : halfWidth / Math.abs(x),
    y === 0 ? Infinity : halfHeight / Math.abs(y),
  );
  const at = () => ({ x: center.x + x * distance, y: center.y + y * distance });
  const isTaken = () => controls.some((box) => isInside(at().x, at().y, box, REACH));
  while (distance > 0 && isTaken()) distance = Math.max(0, distance - STEP);
  return { ...at(), angle: Math.atan2(y, x) };
}

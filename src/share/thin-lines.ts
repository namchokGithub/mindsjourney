/** A line in whole steps of a grid. Only lines of one group can stand for each other. */
export type GridLine = { points: [number, number][]; times: number[]; group: string };

/** Lines closer than this look like one line on the card. */
const CELL = 3;

/** Leaves out the parts of a line that run along an earlier line, such as a daily commute. */
export function dropRepeats<Line extends GridLine>(lines: Line[]): Line[] {
  const drawn = new Map<string, Set<string>>();
  return lines.flatMap((line) => {
    const cells = drawn.get(line.group) ?? new Set<string>();
    drawn.set(line.group, cells);
    const own: [number, number][] = [];
    const parts: Line[] = [];
    let part: Line | null = null;
    const { points, times } = line;
    for (let i = 1; i < points.length; i++) {
      const [a, b] = [points[i - 1], points[i]];
      const steps = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / (CELL / 2)));
      let isNew = false;
      for (let step = 0; step <= steps; step++) {
        const x = Math.floor((a[0] + ((b[0] - a[0]) * step) / steps) / CELL);
        const y = Math.floor((a[1] + ((b[1] - a[1]) * step) / steps) / CELL);
        if (!cells.has(`${x} ${y}`)) isNew = true;
        own.push([x, y]);
      }
      if (!isNew) {
        part = null;
        continue;
      }
      if (!part) {
        part = { ...line, points: [a], times: [times[i - 1]] };
        parts.push(part);
      }
      part.points.push(b);
      part.times.push(times[i]);
    }
    // The cells around count too, because the same road never has exactly the same points.
    for (const [x, y] of own)
      for (const dx of [-1, 0, 1]) for (const dy of [-1, 0, 1]) cells.add(`${x + dx} ${y + dy}`);
    return parts;
  });
}

/** Leaves out points that are less than one step away from the line without them. */
export function simplify<Line extends GridLine>(line: Line): Line {
  const { points, times } = line;
  const isKept = new Uint8Array(points.length);
  isKept[0] = isKept[points.length - 1] = 1;
  const open: [number, number][] = [[0, points.length - 1]];
  for (let range = open.pop(); range; range = open.pop()) {
    const [first, last] = range;
    const [ax, ay] = points[first];
    const [dx, dy] = [points[last][0] - ax, points[last][1] - ay];
    const length = dx * dx + dy * dy;
    let [farthest, distance] = [-1, 0.8];
    for (let i = first + 1; i < last; i++) {
      const [x, y] = [points[i][0] - ax, points[i][1] - ay];
      const share = length ? Math.max(0, Math.min(1, (x * dx + y * dy) / length)) : 0;
      const away = Math.hypot(x - share * dx, y - share * dy);
      if (away > distance) [farthest, distance] = [i, away];
    }
    if (farthest < 0) continue;
    isKept[farthest] = 1;
    open.push([first, farthest], [farthest, last]);
  }
  return {
    ...line,
    points: points.filter((_, i) => isKept[i]),
    times: times.filter((_, i) => isKept[i]),
  };
}

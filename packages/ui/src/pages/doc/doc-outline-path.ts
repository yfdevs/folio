export const OUTLINE_ROW_HEIGHT = 32;
const INDENT = 14;
const INSET = 6;
const RADIUS = 6;

interface Point {
  x: number;
  y: number;
}
interface PathPoint extends Point {
  distance: number;
}
export interface OutlinePath {
  d: string;
  width: number;
  height: number;
  length: number;
  anchors: PathPoint[];
  samples: PathPoint[];
}

/** A single rounded rail follows the hierarchy, including skipped heading levels. */
export function buildOutlinePath(headings: readonly { level: number }[]): OutlinePath {
  const result: OutlinePath = {
    d: "",
    width: INSET * 2,
    height: headings.length * OUTLINE_ROW_HEIGHT,
    length: 0,
    anchors: [],
    samples: [],
  };
  if (!headings.length) return result;
  const base = Math.min(...headings.map((heading) => heading.level));
  const points = headings.map((heading, index) => ({
    x: INSET + (heading.level - base) * INDENT,
    y: index * OUTLINE_ROW_HEIGHT + OUTLINE_ROW_HEIGHT / 2,
  }));
  const append = (point: Point) => {
    const previous = result.samples.at(-1);
    if (previous) result.length += Math.hypot(point.x - previous.x, point.y - previous.y);
    result.samples.push({ ...point, distance: result.length });
  };
  const line = (point: Point) => {
    result.d += ` L${point.x} ${point.y}`;
    append(point);
  };
  const curve = (control: Point, end: Point) => {
    const start = result.samples.at(-1)!;
    result.d += ` Q${control.x} ${control.y} ${end.x} ${end.y}`;
    // Arc-length samples keep the marker on the curve instead of cutting the corner.
    for (let step = 1; step <= 16; step++) {
      const t = step / 16,
        u = 1 - t;
      append({
        x: u * u * start.x + 2 * u * t * control.x + t * t * end.x,
        y: u * u * start.y + 2 * u * t * control.y + t * t * end.y,
      });
    }
  };
  result.d = `M${points[0].x} ${points[0].y}`;
  append(points[0]);
  result.anchors.push({ ...points[0], distance: 0 });
  for (let index = 1; index < points.length; index++) {
    const previous = points[index - 1],
      current = points[index];
    if (previous.x !== current.x) {
      const middle = (previous.y + current.y) / 2;
      const direction = Math.sign(current.x - previous.x);
      const radius = Math.min(RADIUS, Math.abs(current.x - previous.x) / 2);
      line({ x: previous.x, y: middle - radius });
      curve({ x: previous.x, y: middle }, { x: previous.x + direction * radius, y: middle });
      line({ x: current.x - direction * radius, y: middle });
      curve({ x: current.x, y: middle }, { x: current.x, y: middle + radius });
    }
    line(current);
    result.anchors.push({ ...current, distance: result.length });
  }
  result.width = Math.max(...points.map((point) => point.x)) + INSET;
  return result;
}

/** Pure arc-length lookup also works in DOM test environments without SVG geometry APIs. */
export function pointOnOutlinePath(path: OutlinePath, distance: number): Point {
  if (!path.samples.length) return { x: INSET, y: OUTLINE_ROW_HEIGHT / 2 };
  const target = Math.max(0, Math.min(distance, path.length));
  let low = 0,
    high = path.samples.length - 1;
  while (low < high) {
    const middle = (low + high) >>> 1;
    if (path.samples[middle].distance < target) low = middle + 1;
    else high = middle;
  }
  const end = path.samples[low],
    start = path.samples[Math.max(0, low - 1)];
  const t =
    end.distance === start.distance
      ? 0
      : (target - start.distance) / (end.distance - start.distance);
  return { x: start.x + (end.x - start.x) * t, y: start.y + (end.y - start.y) * t };
}

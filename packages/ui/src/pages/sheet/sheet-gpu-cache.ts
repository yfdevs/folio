/** Last visible frame only: scrolling does not accumulate a sheet-sized cache. */
export class SheetGpuFrameCache<T> {
  private entries = new Map<string, { deps: readonly unknown[]; value: T }>();
  private visible = new Set<string>();

  beginFrame() {
    this.visible.clear();
  }

  get(key: string, deps: readonly unknown[], build: () => T): T {
    this.visible.add(key);
    const old = this.entries.get(key);
    if (
      old &&
      old.deps.length === deps.length &&
      deps.every((dep, i) => Object.is(dep, old.deps[i]))
    ) {
      return old.value;
    }
    const value = build();
    this.entries.set(key, { deps, value });
    return value;
  }

  endFrame() {
    for (const key of this.entries.keys()) {
      if (!this.visible.has(key)) this.entries.delete(key);
    }
  }
}

/** Exact existing CSS-space border geometry; deliberately no rounding here. */
export function buildSheetGpuBorderLines(
  borders: { top?: unknown; bottom?: unknown; left?: unknown; right?: unknown } | undefined,
  color: [number, number, number, number],
  x: number,
  y: number,
  w: number,
  h: number,
) {
  const lines: {
    x1: number;
    y1: number;
    x2: number;
    y2: number;
    thickness: number;
    color: [number, number, number, number];
  }[] = [];
  if (borders?.top) lines.push({ x1: x, y1: y + 0.5, x2: x + w, y2: y + 0.5, thickness: 1, color });
  if (borders?.bottom)
    lines.push({ x1: x, y1: y + h - 0.5, x2: x + w, y2: y + h - 0.5, thickness: 1, color });
  if (borders?.left)
    lines.push({ x1: x + 0.5, y1: y, x2: x + 0.5, y2: y + h, thickness: 1, color });
  if (borders?.right)
    lines.push({ x1: x + w - 0.5, y1: y, x2: x + w - 0.5, y2: y + h, thickness: 1, color });
  return lines;
}

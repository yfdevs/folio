import { describe, expect, test } from "vite-plus/test";
import {
  buildSheetGpuBorderLines,
  SheetGpuFrameCache,
} from "../packages/ui/src/pages/sheet/sheet-gpu-cache";

describe("GPU visible frame cache", () => {
  test("200 selection/presence frames reuse 1200 static cell results by identity", () => {
    const cache = new SheetGpuFrameCache<object>();
    const style = {};
    const rules: unknown[] = [];
    const protection: unknown[] = [];
    let builds = 0;
    const first: object[] = [];
    for (let frame = 0; frame < 200; frame++) {
      cache.beginFrame();
      for (let i = 0; i < 1200; i++) {
        // Fresh dependency arrays, just like the draw loop; no selection or peers.
        const value = cache.get(
          String(i),
          [1, "raw", style, 42, rules, protection, 7, "editor", false],
          () => {
            builds++;
            return {};
          },
        );
        if (frame === 0) first.push(value);
        else expect(value).toBe(first[i]);
      }
      cache.endFrame();
    }
    expect(builds).toBe(1200);
  });

  test.each([
    "sheet",
    "raw",
    "style",
    "evaluation",
    "conditional rules",
    "protection",
    "user",
    "role",
    "dark",
  ])("invalidates when %s changes", (name) => {
    const cache = new SheetGpuFrameCache<object>();
    const names = [
      "sheet",
      "raw",
      "style",
      "evaluation",
      "conditional rules",
      "protection",
      "user",
      "role",
      "dark",
    ];
    const deps: unknown[] = [1, "a", {}, 2, [], [], 3, "editor", false];
    const first = cache.get("0:0", deps, () => ({}));
    const changed = deps.slice();
    changed[names.indexOf(name)] = {};
    expect(cache.get("0:0", changed, () => ({}))).not.toBe(first);
  });

  test("scroll coordinates/size invalidate geometry but not metadata", () => {
    const cache = new SheetGpuFrameCache<object>();
    const metadata = {};
    const base = [metadata, 100, 200, 80, 24];
    const first = cache.get("cell", base, () => ({}));
    expect(cache.get("cell", [...base], () => ({}))).toBe(first);
    for (let i = 1; i < base.length; i++) {
      const next = base.slice();
      next[i] = Number(next[i]) + 0.25;
      expect(cache.get("cell", next, () => ({}))).not.toBe(first);
    }
  });

  test("evicts cells outside the last visible frame and retains overlapping cells", () => {
    const cache = new SheetGpuFrameCache<object>();
    cache.beginFrame();
    const a = cache.get("a", [], () => ({}));
    const b = cache.get("b", [], () => ({}));
    cache.endFrame();
    cache.beginFrame();
    expect(cache.get("b", [], () => ({}))).toBe(b);
    cache.endFrame();
    cache.beginFrame();
    expect(cache.get("a", [], () => ({}))).not.toBe(a);
    expect(cache.get("b", [], () => ({}))).toBe(b);
    cache.endFrame();
  });
});

test("cached border geometry preserves fractional zoom/scroll coordinates and edge ordering", () => {
  const cache = new SheetGpuFrameCache<ReturnType<typeof buildSheetGpuBorderLines>>();
  const color: [number, number, number, number] = [0.2, 0.3, 0.4, 1];
  const borders = { top: true, bottom: true, left: true, right: true };
  let builds = 0;
  const draw = (x: number) =>
    cache.get("cell", [borders, color, x, 20.25, 80.5, 24.75], () => {
      builds++;
      return buildSheetGpuBorderLines(borders, color, x, 20.25, 80.5, 24.75);
    });
  const lines = draw(-3.25);
  expect(draw(-3.25)).toBe(lines);
  expect(builds).toBe(1);
  expect(lines.map(({ x1, y1, x2, y2 }) => [x1, y1, x2, y2])).toEqual([
    [-3.25, 20.75, 77.25, 20.75],
    [-3.25, 44.5, 77.25, 44.5],
    [-2.75, 20.25, -2.75, 45],
    [76.75, 20.25, 76.75, 45],
  ]);
  expect(draw(-3.5)).not.toBe(lines);
  expect(builds).toBe(2);
  expect(buildSheetGpuBorderLines(undefined, color, 0, 0, 1, 1)).toEqual([]);
});

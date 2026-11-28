import { test } from "vite-plus/test";
import assert from "node:assert/strict";
import {
  needsVirtualWindowUpdate,
  buildGridScrollGeometry,
} from "../packages/ui/src/pages/sheet/grid-scroll";

test("scrolling reuses overscan until an edge approaches, including jumps and sheet ends", () => {
  const window = { viewportHeight: 300, totalHeight: 2700, renderedStart: 0, renderedEnd: 840 };
  assert.equal(needsVirtualWindowUpdate({ ...window, scrollTop: 100 }), false);
  assert.equal(needsVirtualWindowUpdate({ ...window, scrollTop: 450 }), false);
  assert.equal(needsVirtualWindowUpdate({ ...window, scrollTop: 480 }), true);
  assert.equal(needsVirtualWindowUpdate({ ...window, scrollTop: 1800 }), true);
  assert.equal(
    needsVirtualWindowUpdate({ ...window, renderedStart: 900, renderedEnd: 1740, scrollTop: 920 }),
    true,
  );
  assert.equal(
    needsVirtualWindowUpdate({ ...window, renderedStart: 900, renderedEnd: 1740, scrollTop: 1050 }),
    false,
  );
  assert.equal(
    needsVirtualWindowUpdate({
      ...window,
      renderedStart: 1860,
      renderedEnd: 2700,
      scrollTop: 2400,
    }),
    false,
  );
  assert.equal(
    needsVirtualWindowUpdate({
      ...window,
      renderedStart: 0,
      renderedEnd: 2700,
      scrollTop: 0,
      viewportHeight: 4000,
    }),
    false,
  );
});
test("cached grid geometry respects zoom, filtered rows, variable sizes and header offsets", () => {
  const geometry = buildGridScrollGeometry([80, 120], [44, 30, 12, 32], [0, 2, 3], 1.5, 44, 24);
  assert.deepEqual([...geometry.colX], [66, 186]);
  assert.deepEqual([...geometry.colW], [120, 180]);
  assert.deepEqual([...geometry.visRowY], [36, 102, 120]);
  assert.deepEqual([...geometry.visRowH], [66, 18, 48]);
  assert.equal(geometry.totalH, 168);
  assert.equal(geometry.totalW, 366);
});

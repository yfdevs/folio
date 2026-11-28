import assert from "node:assert/strict";
import { test } from "vite-plus/test";
import {
  createSelectionScheduler,
  sameSelectionPoint,
} from "../packages/ui/src/pages/sheet/sheet-selection-scheduler";

function harness() {
  let id = 0;
  let requests = 0;
  const frames = new Map<number, () => void>();
  const commits: { row: number; col: number }[] = [];
  const scheduler = createSelectionScheduler(
    (point) => commits.push(point),
    (callback) => {
      frames.set(++id, callback);
      requests++;
      return id;
    },
    (handle) => {
      frames.delete(handle);
    },
  );
  return {
    scheduler,
    frames,
    commits,
    requests: () => requests,
    tick() {
      const callbacks = [...frames.values()];
      frames.clear();
      callbacks.forEach((callback) => callback());
    },
  };
}

test("10,000 enter events commit only the latest point once per frame", () => {
  const h = harness();
  h.scheduler.reset({ row: 0, col: 0 });
  for (let row = 1; row <= 10_000; row++) h.scheduler.queue({ row, col: 2 });
  assert.equal(h.requests(), 1);
  assert.equal(h.commits.length, 0);
  h.tick();
  assert.deepEqual(h.commits, [{ row: 10_000, col: 2 }]);
  for (let i = 0; i < 10_000; i++) h.scheduler.queue({ row: 10_000, col: 2 });
  assert.equal(h.requests(), 1, "same-value events never schedule or call the state setter");
  assert.equal(h.commits.length, 1);
});

test("pointerup flush commits the last point immediately and cancels its frame", () => {
  const h = harness();
  h.scheduler.queue({ row: 5, col: 8 });
  h.scheduler.queue({ row: 9, col: 12 });
  assert.deepEqual(h.scheduler.flush(), { row: 9, col: 12 });
  assert.deepEqual(h.commits, [{ row: 9, col: 12 }]);
  assert.equal(h.frames.size, 0);
  h.scheduler.flush();
  h.tick();
  assert.equal(h.commits.length, 1);
});

test("returning to the committed point cancels pending work without a state update", () => {
  const h = harness();
  h.scheduler.reset({ row: 7, col: 3 });
  h.scheduler.queue({ row: 8, col: 4 });
  h.scheduler.queue({ row: 7, col: 3 });
  assert.equal(h.frames.size, 0);
  h.scheduler.flush();
  assert.equal(h.commits.length, 0);
});

test("new drag and unmount reset discard stale pending points", () => {
  const h = harness();
  h.scheduler.queue({ row: 100, col: 100 });
  h.scheduler.reset({ row: 2, col: 2 });
  h.tick();
  assert.deepEqual(h.scheduler.flush(), { row: 2, col: 2 });
  assert.equal(h.commits.length, 0);
  h.scheduler.queue({ row: 3, col: 4 });
  h.scheduler.reset();
  assert.equal(h.scheduler.flush(), null);
  assert.equal(h.frames.size, 0);
});

test("focus-only scheduling preserves shift anchor and full row/column extents", () => {
  for (const anchor of [
    { row: 4, col: 3 },
    { row: 4, col: 0 },
    { row: 0, col: 3 },
  ]) {
    let selection = { anchor, focus: anchor };
    let callback = () => {};
    const scheduler = createSelectionScheduler(
      (point) => {
        selection = { ...selection, focus: point };
      },
      (cb) => {
        callback = cb;
        return 1;
      },
      () => {},
    );
    scheduler.reset(anchor);
    scheduler.queue({ row: 50, col: 80 });
    callback();
    assert.equal(selection.anchor, anchor);
    assert.deepEqual(selection.focus, { row: 50, col: 80 });
  }
  assert.equal(sameSelectionPoint(null, null), true);
  assert.equal(sameSelectionPoint(null, { row: 0, col: 0 }), false);
});

test("fill release reads latest target before any preview render", () => {
  const h = harness();
  h.scheduler.reset({ row: 2, col: 3 });
  h.scheduler.queue({ row: 20, col: 3 });
  assert.equal(h.commits.length, 0);
  const fillEndpoint = h.scheduler.flush();
  h.scheduler.reset();
  assert.deepEqual(fillEndpoint, { row: 20, col: 3 });
  h.tick();
  assert.equal(h.commits.length, 1);
});

test("1,000 identical points across frames cause zero RAF requests and zero setter calls", () => {
  const h = harness();
  h.scheduler.reset({ row: 10, col: 20 });
  for (let i = 0; i < 1_000; i++) {
    h.scheduler.queue({ row: 10, col: 20 });
    h.tick();
  }
  assert.equal(h.requests(), 0);
  assert.equal(h.commits.length, 0);
});

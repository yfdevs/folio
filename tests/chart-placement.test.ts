import assert from "node:assert/strict";
import { test } from "vite-plus/test";
import {
  dragChartPlacement,
  reconcileChartPlacements,
  releasedChartPlacement,
  settleChartPlacement,
  shouldApplyWorksheetResponse,
  type PendingChartPlacements,
} from "../packages/ui/src/pages/sheet/sheet-chart-placement";

const original = { id: "chart", x: 10, y: 20, width: 400, height: 300 };
const moved = { ...original, x: 130, y: 80 };
function begin(placement = moved) {
  const request = {};
  const pending: PendingChartPlacements = { chart: { placement, request, saved: false } };
  return { request, pending };
}

test("release remains visible during asynchronous save and old/new snapshots before acknowledgement", async () => {
  const { request, pending } = begin();
  let current = pending;
  let resolve!: (value: typeof moved) => void;
  const response = new Promise<typeof moved>((done) => {
    resolve = done;
  });
  const completion = response.then((saved) => {
    current = settleChartPlacement(current, "chart", request, saved);
  });
  current = reconcileChartPlacements(current, [original]);
  assert.equal(current, pending);
  current = reconcileChartPlacements(current, [moved]);
  assert.equal(current, pending, "matching optimistic snapshot cannot clear an in-flight request");
  current = reconcileChartPlacements(current, [original]);
  resolve(moved);
  await completion;
  assert.deepEqual(current.chart.placement, moved);
  assert.equal(reconcileChartPlacements(current, [original]), current);
  assert.deepEqual(reconcileChartPlacements(current, [moved]), {});
});

test("stale response cannot acknowledge old coordinates or replace a newer move/resize", () => {
  const first = begin();
  assert.equal(
    settleChartPlacement(first.pending, "chart", first.request, original),
    first.pending,
  );
  const second = begin({ ...moved, width: 600 });
  assert.equal(settleChartPlacement(second.pending, "chart", first.request, moved), second.pending);
  assert.equal(settleChartPlacement(second.pending, "chart", first.request, false), second.pending);
  const saved = settleChartPlacement(
    second.pending,
    "chart",
    second.request,
    second.pending.chart.placement,
  );
  assert.equal(reconcileChartPlacements(saved, [moved]), saved);
  assert.deepEqual(reconcileChartPlacements(saved, [{ ...moved, width: 600 }]), {});
});

test("failed saves roll back; deletion and late completions do not resurrect charts", async () => {
  const { pending, request } = begin();
  assert.deepEqual(settleChartPlacement(pending, "chart", request, false), {});
  const rejected = await Promise.reject(new Error("save failed")).catch(() => false as const);
  assert.deepEqual(settleChartPlacement(pending, "chart", request, rejected), {});
  const removed = reconcileChartPlacements(pending, []);
  assert.deepEqual(removed, {});
  assert.equal(settleChartPlacement(removed, "chart", request, moved), removed);
});

test("cancel discards only the active draft, preserving a previous pending save", () => {
  const { pending } = begin();
  const draft = dragChartPlacement(moved, "move", 80, 40);
  assert.equal(releasedChartPlacement(moved, draft, true), null);
  assert.equal(reconcileChartPlacements(pending, [original]), pending);
  assert.equal(releasedChartPlacement(moved, moved, false), null);
  assert.equal(releasedChartPlacement(moved, draft, false), draft);
});

test("move and resize convert screen deltas at zoom while preserving other bounds", () => {
  for (const scale of [0.75, 1, 1.25, 1.5]) {
    assert.deepEqual(dragChartPlacement(original, "move", 120 * scale, 60 * scale, scale), moved);
    assert.deepEqual(dragChartPlacement(original, "resize", 120 * scale, 60 * scale, scale), {
      ...original,
      width: 520,
      height: 360,
    });
  }
  assert.deepEqual(dragChartPlacement(original, "move", -999, -999), { ...original, x: 0, y: 0 });
  assert.deepEqual(dragChartPlacement(original, "resize", -999, 9999), {
    ...original,
    width: 260,
    height: 800,
  });
});

test("query response guard rejects delayed old snapshots even after the latest placement was acknowledged", () => {
  assert.equal(shouldApplyWorksheetResponse(12, 11), false);
  assert.equal(shouldApplyWorksheetResponse(12, 12), true);
  assert.equal(shouldApplyWorksheetResponse(12, 13), true);
  const cache = { workbookRevision: 12, chart: moved };
  const response = { workbookRevision: 11, chart: original };
  const next = shouldApplyWorksheetResponse(cache.workbookRevision, response.workbookRevision)
    ? response
    : cache;
  assert.equal(next.chart, moved);
});

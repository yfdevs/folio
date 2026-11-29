import { afterEach, describe, expect, test, vi } from "vite-plus/test";
import {
  ApiError,
  type SheetSnapshot,
  type SheetStylePatch,
  type SheetWorksheet,
} from "../packages/ui/src/lib/api";
import type { SheetOfflineDelta } from "../packages/ui/src/lib/offline-collab";
import {
  isOfflineOrNetworkError,
  overlaySheetOfflineDelta,
} from "../packages/ui/src/pages/sheet/sheet-offline";
import { applyStylePatchLocally } from "../packages/ui/src/pages/sheet/sheet-style";
import {
  buildSheetRowFenwick,
  computeSheetVirtualWindow,
  DEFAULT_ROW_HEIGHT,
} from "../packages/ui/src/pages/sheet/sheet-virtual-window";

function worksheet(id: number): SheetWorksheet {
  return {
    id,
    nodeId: 100,
    title: `Sheet ${id}`,
    pos: id,
    frozenRows: 0,
    frozenCols: 0,
    merges: [],
    filter: {},
    revision: 9,
    rows: [
      { id: 12, pos: 0 },
      { id: 11, pos: 1 },
    ],
    columns: [
      { id: 22, pos: 0 },
      { id: 21, pos: 1 },
    ],
    cells: [
      { rowId: 11, columnId: 21, raw: "old", style: { bold: true, color: "red" }, revision: 7 },
    ],
  };
}

function snapshot(): SheetSnapshot {
  return {
    nodeId: 100,
    workspaceId: 1,
    parentId: null,
    title: "Workbook",
    role: "edit",
    creatorId: 1,
    creatorName: "User",
    driveRevision: 8,
    workbookRevision: 9,
    updatedAt: "2026-11-29",
    sheets: [worksheet(1), worksheet(2), worksheet(3)],
  };
}

function delta(edits: SheetOfflineDelta["edits"], baseRevision = 4): SheetOfflineDelta {
  return {
    key: "sheet:100",
    kind: "sheet",
    userId: 1,
    sheetId: 100,
    worksheetId: 1,
    edits,
    baseRevision,
    updatedAt: 1,
  };
}

const edit = { row: 0, col: 0, raw: "new", updatedAt: 1 };
const rows = (count: number) => Array.from({ length: count }, (_, i) => i);

describe("offline sheet models", () => {
  afterEach(() => vi.unstubAllGlobals());

  test("network failures are distinguished from API and ordinary errors while online", () => {
    vi.stubGlobal("navigator", { onLine: true });
    expect(isOfflineOrNetworkError(new TypeError("connection"))).toBe(true);
    for (const message of [
      "Failed to fetch",
      "NetworkError",
      "Load failed",
      "fetch failed",
      "ERR_INTERNET_DISCONNECTED",
    ]) {
      expect(isOfflineOrNetworkError(new Error(message))).toBe(true);
    }
    expect(isOfflineOrNetworkError(new ApiError(500, "server", "Failed to fetch"))).toBe(false);
    expect(isOfflineOrNetworkError(new Error("validation failed"))).toBe(false);
  });

  test("offline status takes precedence over the error type and absent navigator is supported", () => {
    vi.stubGlobal("navigator", { onLine: false });
    expect(isOfflineOrNetworkError(new ApiError(403, "forbidden", "denied"))).toBe(true);
    vi.stubGlobal("navigator", undefined);
    expect(isOfflineOrNetworkError(new TypeError("fetch"))).toBe(true);
    expect(isOfflineOrNetworkError(null)).toBe(false);
  });

  test("edit worksheet IDs override the delta default without changing other sheets or input", () => {
    const original = snapshot();
    const before = structuredClone(original);
    const result = overlaySheetOfflineDelta(
      original,
      delta([edit, { ...edit, worksheetId: 2, raw: "second" }]),
    );
    expect(result.sheets[0].cells.at(-1)?.raw).toBe("new");
    expect(result.sheets[1].cells.at(-1)?.raw).toBe("second");
    expect(result.sheets[2]).toBe(original.sheets[2]);
    expect(result.workbookRevision).toBe(9);
    expect(result.sheets[0].revision).toBe(9);
    expect(original).toEqual(before);
  });

  test("stable axis IDs win over reordered indices, preserving existing style and revision", () => {
    const original = snapshot();
    const result = overlaySheetOfflineDelta(
      original,
      delta([{ ...edit, rowId: 11, columnId: 21, expectedRevision: 99 }]),
    );
    expect(result.sheets[0].cells).toHaveLength(1);
    expect(result.sheets[0].cells[0]).toEqual({ ...original.sheets[0].cells[0], raw: "new" });
    expect(result.sheets[0].cells[0].style).toBe(original.sheets[0].cells[0].style);
  });

  test("explicit IDs work without positional axes, while unresolved axes are skipped", () => {
    const original = snapshot();
    original.sheets[0].rows = [];
    original.sheets[0].columns = [];
    expect(overlaySheetOfflineDelta(original, delta([edit]))).toBe(original);
    const result = overlaySheetOfflineDelta(
      original,
      delta([{ ...edit, rowId: 11, columnId: 21 }]),
    );
    expect(result.sheets[0].cells[0].raw).toBe("new");
    const normal = snapshot();
    for (const invalid of [
      { ...edit, row: 99 },
      { ...edit, col: 99 },
    ]) {
      expect(overlaySheetOfflineDelta(normal, delta([invalid]))).toBe(normal);
    }
  });

  test("empty, unknown-sheet and identical-value deltas preserve snapshot identity", () => {
    const original = snapshot();
    for (const edits of [
      [],
      [{ ...edit, worksheetId: 99 }],
      [{ ...edit, row: 1, col: 1, raw: "old", expectedRevision: 99 }],
    ]) {
      expect(overlaySheetOfflineDelta(original, delta(edits))).toBe(original);
    }
  });

  test("new cells use expected revision before base revision, including zero", () => {
    for (const expectedRevision of [undefined, 0, 6]) {
      const result = overlaySheetOfflineDelta(snapshot(), delta([{ ...edit, expectedRevision }]));
      expect(result.sheets[0].cells.at(-1)).toEqual({
        rowId: 12,
        columnId: 22,
        raw: "new",
        style: {},
        revision: expectedRevision ?? 4,
      });
    }
    expect(
      overlaySheetOfflineDelta(snapshot(), delta([edit], 0)).sheets[0].cells.at(-1)?.revision,
    ).toBe(0);
  });

  test("repeated edits to the same cell use the last value and keep its original revision", () => {
    const result = overlaySheetOfflineDelta(
      snapshot(),
      delta([edit, { ...edit, raw: "last", expectedRevision: 99 }]),
    );
    expect(result.sheets[0].cells).toHaveLength(2);
    expect(result.sheets[0].cells.at(-1)).toMatchObject({ raw: "last", revision: 4 });
  });
});

describe("local style patches", () => {
  test("runtime null removes a property, undefined retains it, and falsy values are applied", () => {
    const base = { bold: true, color: "red", italic: true, align: "left" as const };
    const patch = { color: null, bold: undefined, italic: false, align: "" as const, fontSize: 0 };
    // SheetStylePatch has no nullable fields; null exercises runtime tolerance only.
    expect(applyStylePatchLocally(base, patch as unknown as SheetStylePatch)).toEqual({
      bold: true,
      italic: false,
      align: "",
      fontSize: 0,
    });
    expect(base).toEqual({ bold: true, color: "red", italic: true, align: "left" });
    expect(patch.color).toBeNull();
  });

  test("missing base and empty patches produce independent objects without undefined keys", () => {
    expect(applyStylePatchLocally(undefined, { color: undefined, bold: undefined })).toEqual({});
    const base = { bold: true };
    const result = applyStylePatchLocally(base, {});
    expect(result).toEqual(base);
    expect(result).not.toBe(base);
  });
});

describe("virtual row windows", () => {
  test("80 scrollable rows stay unvirtualized and 81 enable virtualization", () => {
    expect(computeSheetVirtualWindow(rows(80), [], 0, 0, 300)).toEqual({
      frozen: [],
      virtual: rows(80),
      topSpacer: 0,
      bottomSpacer: 0,
      virtualized: false,
    });
    const result = computeSheetVirtualWindow(rows(81), [], 0, 0, 300);
    expect(result.virtualized).toBe(true);
    expect(result.virtual.length).toBeLessThan(81);
  });

  test("nonpositive viewports and empty row lists never virtualize", () => {
    for (const height of [0, -10]) {
      expect(computeSheetVirtualWindow(rows(100), [], 2, 0, height)).toEqual({
        frozen: [0, 1],
        virtual: rows(100).slice(2),
        topSpacer: 0,
        bottomSpacer: 0,
        virtualized: false,
      });
    }
    expect(computeSheetVirtualWindow([], [], 5, 0, 300).virtualized).toBe(false);
  });

  test("threshold counts scrollable rows and frozen membership uses actual filtered row indices", () => {
    expect(computeSheetVirtualWindow(rows(82), [], 2, 0, 300).virtualized).toBe(false);
    expect(computeSheetVirtualWindow(rows(83), [], 2, 0, 300).virtualized).toBe(true);
    const visible = [0, 2, ...rows(81).map((i) => i + 5)];
    const result = computeSheetVirtualWindow(visible, [], 5, 0, 300, 0);
    expect(result.frozen).toEqual([0, 2]);
    expect(result.virtual[0]).toBe(5);
    expect(result.virtual.every((row) => row >= 5)).toBe(true);
  });

  test("Fenwick sizes follow visible row indices and default missing heights", () => {
    const tree = buildSheetRowFenwick([3, 1, 9], [100, 40, 200, 60]);
    const range = tree.visibleRange(0, 1000, 0);
    expect(range.totalSize).toBe(60 + 40 + DEFAULT_ROW_HEIGHT);
    expect(range.startOffset).toBe(0);
    expect(range.endOffset).toBe(range.totalSize);
  });

  test("variable heights conserve total height and cached trees match computed windows", () => {
    const visible = rows(120).map((i) => i * 2);
    const heights = Array.from({ length: 240 }, (_, i) => (i % 6 === 0 ? 60 : 30));
    const scrollable = visible.slice(2);
    const tree = buildSheetRowFenwick(scrollable, heights);
    const result = computeSheetVirtualWindow(visible, heights, 4, 750, 500, 2, tree);
    expect(result).toEqual(computeSheetVirtualWindow(visible, heights, 4, 750, 500, 2));
    expect(result.frozen).toEqual([0, 2]);
    expect(result.topSpacer).toBeGreaterThan(0);
    expect(result.bottomSpacer).toBeGreaterThan(0);
    expect(
      result.topSpacer +
        result.virtual.reduce((sum, row) => sum + heights[row], 0) +
        result.bottomSpacer,
    ).toBe(scrollable.reduce((sum, row) => sum + heights[row], 0));
  });

  test("frozen heights reduce the viewport and the effective viewport has a 200px floor", () => {
    const visible = rows(200);
    const short = Array(200).fill(30);
    const tall = [...short];
    tall[0] = 300;
    const normal = computeSheetVirtualWindow(visible, short, 1, 0, 600, 0);
    const reduced = computeSheetVirtualWindow(visible, tall, 1, 0, 600, 0);
    expect(reduced.virtual.length).toBeLessThan(normal.virtual.length);
    expect(computeSheetVirtualWindow(visible, tall, 1, 0, 100, 0)).toEqual(
      computeSheetVirtualWindow(visible, tall, 1, 0, 524, 0),
    );
  });

  test("negative scroll clamps to zero, overscan expands coverage and end spacer reaches zero", () => {
    const visible = rows(100);
    expect(computeSheetVirtualWindow(visible, [], 0, -100, 300, 0)).toEqual(
      computeSheetVirtualWindow(visible, [], 0, 0, 300, 0),
    );
    const narrow = computeSheetVirtualWindow(visible, [], 0, 800, 300, 0);
    const wide = computeSheetVirtualWindow(visible, [], 0, 800, 300, 3);
    expect(wide.topSpacer).toBeLessThan(narrow.topSpacer);
    expect(wide.bottomSpacer).toBeLessThan(narrow.bottomSpacer);
    expect(wide.virtual).toEqual(expect.arrayContaining(narrow.virtual));
    const end = computeSheetVirtualWindow(visible, [], 0, 2500, 300, 0);
    expect(end.virtual.at(-1)).toBe(99);
    expect(end.bottomSpacer).toBe(0);
  });
});

test("offline format-only edits preserve newer cell content and can clear styling", () => {
  const original = snapshot();
  const result = overlaySheetOfflineDelta(
    original,
    delta([{ row: 1, col: 1, raw: "stale", formatOnly: true, style: {}, updatedAt: 1 }]),
  );
  expect(result.sheets[0].cells[0].raw).toBe("old");
  expect(result.sheets[0].cells[0].style).toEqual({});
  expect(original.sheets[0].cells[0].style).toEqual({ bold: true, color: "red" });
});

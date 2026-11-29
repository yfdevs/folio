// @vitest-environment happy-dom
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { expect, test, vi } from "vite-plus/test";
import type { SheetWorksheet } from "@folio/core/sheet";
import { useFormatPainter } from "../packages/ui/src/pages/sheet/use-format-painter";

test("brush commits on release, supports continuous ranges and cancels interrupted drags", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const grid = document.createElement("div");
  const cell = document.createElement("div");
  grid.append(cell);
  document.body.append(grid);
  const hit = vi.spyOn(document, "elementFromPoint").mockReturnValue(cell);
  const sheet: SheetWorksheet = {
    id: 1,
    nodeId: 1,
    title: "",
    pos: 0,
    revision: 0,
    frozenRows: 0,
    frozenCols: 0,
    merges: [],
    filter: {},
    rows: [
      { id: 1, pos: 0 },
      { id: 2, pos: 1 },
    ],
    columns: [
      { id: 1, pos: 0 },
      { id: 2, pos: 1 },
    ],
    cells: [{ rowId: 1, columnId: 1, raw: "source", style: { bold: true }, revision: 0 }],
  };
  const commit = vi.fn<Parameters<typeof useFormatPainter>[0]["commit"]>(async () => true),
    stopSelection = vi.fn();
  let brush!: ReturnType<typeof useFormatPainter>;
  function Harness() {
    brush = useFormatPainter({
      sheet,
      selection: { anchor: { row: 0, col: 0 }, focus: { row: 0, col: 0 } },
      canEdit: true,
      grid: { current: grid },
      startSelection: vi.fn(),
      moveSelection: vi.fn(),
      stopSelection,
      select: vi.fn(),
      commit,
      onError: vi.fn(),
    });
    return null;
  }
  const release = async (name = "pointerup", pointerId = 1) => {
    await act(async () => {
      window.dispatchEvent(new PointerEvent(name, { pointerId, clientX: 0, clientY: 0 }));
    });
  };
  try {
    await act(async () => root.render(createElement(Harness)));
    await act(async () => brush.activate());
    await act(async () => {
      brush.begin({ row: 0, col: 0 }, 1);
    });
    expect(commit).not.toHaveBeenCalled();
    cell.dataset.sheetCell = "1:1";
    await release("pointerup", 2);
    expect(commit).not.toHaveBeenCalled();
    await release();
    expect(commit.mock.calls[0][0]).toHaveLength(4);
    expect(brush.painter).toBeNull();
    await act(async () => brush.activate());
    await act(async () => brush.activate(true));
    expect(brush.painter?.mode).toBe("continuous");
    for (let i = 0; i < 2; i++) {
      await act(async () => {
        brush.begin({ row: 1, col: 1 }, 1);
      });
      await release();
    }
    expect(commit).toHaveBeenCalledTimes(3);
    await act(async () => {
      brush.begin({ row: 0, col: 0 }, 1);
    });
    await release("pointercancel");
    await release();
    expect(commit).toHaveBeenCalledTimes(3);
    await act(async () => {
      brush.begin({ row: 0, col: 0 }, 1);
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", cancelable: true }));
    });
    await release();
    expect(brush.painter).toBeNull();
    expect(commit).toHaveBeenCalledTimes(3);
    expect(stopSelection).toHaveBeenCalled();
  } finally {
    await act(async () => root.unmount());
    vi.unstubAllGlobals();
    hit.mockRestore();
    host.remove();
    grid.remove();
  }
});

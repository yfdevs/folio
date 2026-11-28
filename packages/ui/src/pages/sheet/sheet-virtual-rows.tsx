import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import { FenwickVirtualizer } from "@zseven-w/render-gpu/fenwick";
import { needsVirtualWindowUpdate } from "./grid-scroll";

export function SheetVirtualRows({
  gridRef,
  visibleRows,
  rowHeights,
  frozenRows,
  zoom,
  renderRow,
}: {
  gridRef: RefObject<HTMLDivElement | null>;
  visibleRows: readonly number[];
  rowHeights: readonly number[];
  frozenRows: number;
  zoom: number;
  renderRow: (row: number) => ReactNode;
}) {
  const [viewport, setViewport] = useState({ top: 0, height: 0 });
  const scale = Math.max(0.25, zoom / 100);
  const model = useMemo(() => {
    const frozen = visibleRows.filter((row) => row < frozenRows),
      scrollable = visibleRows.filter((row) => row >= frozenRows);
    const tree = new FenwickVirtualizer(scrollable.length, 27);
    scrollable.forEach((row, index) => {
      if (rowHeights[row] !== 27) tree.setSize(index, rowHeights[row] ?? 27);
    });
    return {
      frozen,
      scrollable,
      tree,
      frozenHeight: 24 + frozen.reduce((sum, row) => sum + (rowHeights[row] ?? 27), 0),
    };
  }, [visibleRows, rowHeights, frozenRows]);
  const window = useMemo(() => {
    if (viewport.height <= 0 || model.scrollable.length <= 80)
      return { rows: model.scrollable, start: 0, end: model.tree.totalSize, virtualized: false };
    const range = model.tree.visibleRange(
      viewport.top / scale,
      Math.max(200, viewport.height / scale - model.frozenHeight),
      10,
    );
    return {
      rows: model.scrollable.slice(range.start, range.end + 1),
      start: range.startOffset,
      end: range.endOffset,
      virtualized: true,
    };
  }, [model, viewport, scale]);
  const refreshRef = useRef<() => void>(() => {});
  refreshRef.current = () => {
    const grid = gridRef.current;
    if (!grid) return;
    if (
      grid.clientHeight !== viewport.height ||
      (window.virtualized &&
        needsVirtualWindowUpdate({
          scrollTop: grid.scrollTop / scale,
          viewportHeight: Math.max(200, grid.clientHeight / scale - model.frozenHeight),
          totalHeight: model.tree.totalSize,
          renderedStart: window.start,
          renderedEnd: window.end,
        }))
    )
      setViewport({ top: grid.scrollTop, height: grid.clientHeight });
  };
  useEffect(() => {
    const grid = gridRef.current;
    if (!grid) return;
    let frame: number | null = null;
    const schedule = () => {
      if (frame === null)
        frame = requestAnimationFrame(() => {
          frame = null;
          refreshRef.current();
        });
    };
    refreshRef.current();
    grid.addEventListener("scroll", schedule, { passive: true });
    const observer = new ResizeObserver(schedule);
    observer.observe(grid);
    return () => {
      grid.removeEventListener("scroll", schedule);
      observer.disconnect();
      if (frame !== null) cancelAnimationFrame(frame);
    };
  }, [gridRef]);
  useLayoutEffect(() => {
    refreshRef.current();
  }, [model, scale]);
  useLayoutEffect(() => {
    const grid = gridRef.current;
    if (grid) grid.dataset.sheetVirtualized = window.virtualized ? "true" : "false";
  }, [gridRef, window.virtualized]);
  const cache = useRef({ render: renderRow, rows: new Map<number, ReactNode>() });
  if (cache.current.render !== renderRow) {
    cache.current = { render: renderRow, rows: new Map() };
  }
  const indices = [...model.frozen, ...window.rows];
  const retained = new Set(indices);
  for (const row of cache.current.rows.keys())
    if (!retained.has(row)) cache.current.rows.delete(row);
  const row = (index: number) => {
    if (!cache.current.rows.has(index)) cache.current.rows.set(index, renderRow(index));
    return cache.current.rows.get(index);
  };
  return (
    <>
      {model.frozen.map(row)}
      {window.start > 0 && (
        <div aria-hidden data-sheet-virtual-spacer="top" style={{ height: window.start }} />
      )}
      {window.rows.map(row)}
      {window.end < model.tree.totalSize && (
        <div
          aria-hidden
          data-sheet-virtual-spacer="bottom"
          style={{ height: model.tree.totalSize - window.end }}
        />
      )}
    </>
  );
}

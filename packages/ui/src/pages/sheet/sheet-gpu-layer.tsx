import { useCallback, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { buildSheetGpuBorderLines, SheetGpuFrameCache } from "./sheet-gpu-cache";
import { buildGridScrollGeometry } from "./grid-scroll";
import {
  GpuSurface,
  InstanceBatch,
  type GpuBackendKind,
  type RgbaTuple as RGBA,
} from "@zseven-w/render-gpu";
import {
  pointKey,
  selectionBounds,
  type SheetPoint,
  type SheetSelection,
} from "@zseven-w/sheet-sdk/grid";
import type { SheetWorksheet } from "../../lib/api";
import { colorFor } from "../../lib/presence";
import { cssColorToRGBA } from "../../components/gpu-canvas";
import { remoteCollaboratorBounds, type RemoteCollaborator } from "./sheet-collab";
import { evaluateSheetConditionalFormat, isSheetCellProtected } from "./sheet-rules";
import type { EvaluatedSheetMap, FormulaRefHighlight } from "./workbook-engine";

const COL_HEADER_BG: RGBA = [0.961, 0.965, 0.969, 1]; // #f5f6f7
const HEADER_ACTIVE_BG: RGBA = [230 / 255, 244 / 255, 1, 1]; // #e6f4ff
const HEADER_BORDER: RGBA = [0.871, 0.878, 0.89, 1]; // #dee0e3
const GRID_LINE: RGBA = [0.871, 0.878, 0.89, 1]; // #dee0e3 (Feishu crisp hairline)
const FREEZE_LINE: RGBA = [0.62, 0.718, 0.961, 1]; // #9eb7f5
const SEL_FILL: RGBA = [230 / 255, 244 / 255, 1, 1]; // #e6f4ff
const FOCUS_BLUE: RGBA = [22 / 255, 119 / 255, 1, 1]; // #1677ff
const PROTECTED_BG: RGBA = [0.98, 0.984, 0.988, 1]; // #fafbfc
const WHITE: RGBA = [1, 1, 1, 1];

/** Snap a 1px CSS gridline coordinate to an exact pixel center (matches CSS border-r / border-b). */
function snapHairline(v: number): number {
  return Math.round(v) - 0.5;
}

type CellMetadata = {
  fill: RGBA | null;
  borders: NonNullable<SheetWorksheet["cells"][number]["style"]>["borders"];
  borderColor: RGBA;
};
type BorderLine = Parameters<InstanceBatch["pushLine"]>[0];

export interface SheetGpuGridLayerProps {
  dark?: boolean;
  scrollContainerRef: React.RefObject<HTMLDivElement | null>;
  activeSheet: SheetWorksheet;
  visibleRows: readonly number[];
  colWidths: readonly number[];
  rowHeights: readonly number[];
  rowHeaderWidth: number;
  colHeaderHeight: number;
  zoom: number;
  selection: SheetSelection;
  gridCellByKey: ReadonlyMap<string, SheetWorksheet["cells"][number]>;
  activeEvalMap: EvaluatedSheetMap;
  formulaHighlights: readonly FormulaRefHighlight[];
  collaborators: readonly RemoteCollaborator[];
  userId: number;
  role: string;
  onBackendReady?: (backend: GpuBackendKind) => void;
}

/**
 * Hardware-accelerated WebGPU / WebGL2 SDF Grid Layer for Folio Sheet.
 * Renders gridlines, cell & conditional fills, frozen pane dividers, headers,
 * selection ranges, dashed orange formula reference highlights, and remote
 * collaborator cursors directly on GPU with zero Canvas 2D usage.
 */
export function SheetGpuGridLayer(props: SheetGpuGridLayerProps) {
  const { scrollContainerRef, onBackendReady } = props;
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const surfaceRef = useRef<GpuSurface | null>(null);
  const batchesRef = useRef<{
    body: InstanceBatch;
    frozenCol: InstanceBatch;
    frozenRow: InstanceBatch;
    chrome: InstanceBatch;
  } | null>(null);
  const metadataCacheRef = useRef(new SheetGpuFrameCache<CellMetadata>());
  const borderCacheRef = useRef(new SheetGpuFrameCache<readonly BorderLine[]>());
  const highlightCacheRef = useRef(
    new SheetGpuFrameCache<{
      highlight: FormulaRefHighlight;
      fill: RGBA;
      color: RGBA;
    } | null>(),
  );
  const propsRef = useRef(props);
  const selectionBatchesRef = useRef(new Map<InstanceBatch, InstanceBatch>());
  propsRef.current = props;
  const onBackendReadyRef = useRef(onBackendReady);
  onBackendReadyRef.current = onBackendReady;
  const instanceIdRef = useRef(`sheet-grid:${Math.random().toString(36).slice(2, 8)}`);
  const viewportSizeRef = useRef<{ w: number; h: number; dpr: number } | null>(null);
  const geometry = useMemo(
    () =>
      buildGridScrollGeometry(
        props.colWidths,
        props.rowHeights,
        props.visibleRows,
        Math.max(0.25, props.zoom / 100),
        props.rowHeaderWidth,
        props.colHeaderHeight,
      ),
    [
      props.colWidths,
      props.rowHeights,
      props.visibleRows,
      props.zoom,
      props.rowHeaderWidth,
      props.colHeaderHeight,
    ],
  );
  const activePeers = useMemo(
    () =>
      props.collaborators
        .filter((c) => c.worksheetId === props.activeSheet.id)
        .map((c) => ({
          bounds: remoteCollaboratorBounds(c),
          color: cssColorToRGBA(colorFor(c.userId - 1)),
        })),
    [props.collaborators, props.activeSheet.id],
  );
  const activePeersRef = useRef(activePeers);
  activePeersRef.current = activePeers;
  const geometryRef = useRef(geometry);
  geometryRef.current = geometry;

  const drawFrame = useCallback(() => {
    const surface = surfaceRef.current;
    const canvas = canvasRef.current;
    const scrollEl = scrollContainerRef.current;
    if (!surface || !canvas || !scrollEl) return;

    const p = propsRef.current;
    const canvasBg = p.dark ? cssColorToRGBA("#18191b") : WHITE;
    const headerBg = p.dark ? cssColorToRGBA("#212225") : COL_HEADER_BG;
    const activeBg = p.dark ? cssColorToRGBA("#172f4a") : HEADER_ACTIVE_BG;
    const gridLine = p.dark ? cssColorToRGBA("#34363a") : GRID_LINE;
    const headerBorder = p.dark ? cssColorToRGBA("#34363a") : HEADER_BORDER;
    const selectionFill = p.dark ? cssColorToRGBA("#172f4a") : SEL_FILL;
    const protectedBg = p.dark ? cssColorToRGBA("#212225") : PROTECTED_BG;
    const viewW = Math.max(1, Math.floor(scrollEl.clientWidth));
    const viewH = Math.max(1, Math.floor(scrollEl.clientHeight));
    const dpr =
      typeof window !== "undefined" ? Math.max(1, Math.min(2, window.devicePixelRatio || 1)) : 1;
    const previousSize = viewportSizeRef.current;
    if (
      !previousSize ||
      previousSize.w !== viewW ||
      previousSize.h !== viewH ||
      previousSize.dpr !== dpr
    ) {
      surface.resize(viewW, viewH, dpr);
      viewportSizeRef.current = { w: viewW, h: viewH, dpr };
    }
    surface.setClearColor(canvasBg);

    if (!batchesRef.current) {
      batchesRef.current = {
        body: new InstanceBatch(2048, 2048, 64),
        frozenCol: new InstanceBatch(512, 512, 16),
        frozenRow: new InstanceBatch(512, 512, 16),
        chrome: new InstanceBatch(512, 512, 16),
      };
    }
    const { body, frozenCol, frozenRow, chrome } = batchesRef.current;
    body.reset();
    frozenCol.reset();
    frozenRow.reset();
    chrome.reset();
    for (const pane of [body, frozenCol, frozenRow, chrome]) {
      let overlay = selectionBatchesRef.current.get(pane);
      if (!overlay) {
        overlay = new InstanceBatch(128, 0, 0);
        selectionBatchesRef.current.set(pane, overlay);
      }
      overlay.reset();
    }

    const scale = Math.max(0.25, p.zoom / 100);
    const scrollLeft = scrollEl.scrollLeft;
    const scrollTop = scrollEl.scrollTop;
    const rhW = p.rowHeaderWidth * scale;
    const chH = p.colHeaderHeight * scale;

    // Geometry only changes with row/column sizes, visibility or zoom, not scroll.
    const { colX, colW, visRowY, visRowH, totalW, totalH } = geometryRef.current;
    const colCount = colX.length;
    const vCount = visRowY.length;

    const frozenCols = Math.min(colCount, Math.max(0, p.activeSheet.frozenCols));
    const frozenRows = Math.min(vCount, Math.max(0, p.activeSheet.frozenRows));
    const frozenRight = frozenCols > 0 ? colX[frozenCols - 1] + colW[frozenCols - 1] : rhW;
    const frozenBottom = frozenRows > 0 ? visRowY[frozenRows - 1] + visRowH[frozenRows - 1] : chH;

    // Configure hardware scissor rects
    body.scissor = {
      x: frozenRight,
      y: frozenBottom,
      w: Math.max(0, viewW - frozenRight),
      h: Math.max(0, viewH - frozenBottom),
    };
    frozenCol.scissor = {
      x: rhW,
      y: frozenBottom,
      w: Math.max(0, frozenRight - rhW),
      h: Math.max(0, viewH - frozenBottom),
    };
    frozenRow.scissor = {
      x: frozenRight,
      y: chH,
      w: Math.max(0, viewW - frozenRight),
      h: Math.max(0, frozenBottom - chH),
    };

    // Determine visible scrollable column range
    let cStart = frozenCols;
    while (cStart < colCount && colX[cStart] + colW[cStart] - scrollLeft < frozenRight) cStart++;
    let cEnd = cStart;
    while (cEnd < colCount && colX[cEnd] - scrollLeft < viewW) cEnd++;

    // Determine visible scrollable row range
    let vrStart = frozenRows;
    while (vrStart < vCount && visRowY[vrStart] + visRowH[vrStart] - scrollTop < frozenBottom)
      vrStart++;
    let vrEnd = vrStart;
    while (vrEnd < vCount && visRowY[vrEnd] - scrollTop < viewH) vrEnd++;

    const metadataCache = metadataCacheRef.current;
    const borderCache = borderCacheRef.current;
    metadataCache.beginFrame();
    borderCache.beginFrame();
    const selB = selectionBounds(p.selection);
    const activePeers = activePeersRef.current;
    const highlightCache = highlightCacheRef.current;
    highlightCache.beginFrame();

    const drawCellGeometry = (
      target: InstanceBatch,
      rowIdx: number,
      colIdx: number,
      x: number,
      y: number,
      w: number,
      h: number,
    ) => {
      const pt: SheetPoint = { row: rowIdx, col: colIdx };
      const key = pointKey(pt);
      const cell = p.gridCellByKey.get(key);
      const ev = p.activeEvalMap[key];
      // Depend on actual per-cell inputs, not wrapper map/sheet identity. An
      // unrelated edit can replace those wrappers without invalidating every cell.
      const metadata = metadataCache.get(
        key,
        [
          p.activeSheet.id,
          cell?.raw,
          cell?.style,
          ev,
          p.activeSheet.conditionalFormats,
          p.activeSheet.protectedRanges,
          p.userId,
          p.role,
          p.dark,
        ],
        () => {
          const style = cell?.style;
          const condStyle = evaluateSheetConditionalFormat(
            cell?.raw ?? "",
            ev,
            p.activeSheet.conditionalFormats,
            rowIdx,
            colIdx,
          );
          const protection = isSheetCellProtected(
            p.activeSheet.protectedRanges,
            rowIdx,
            colIdx,
            p.userId,
            p.role,
          );
          const bg = condStyle?.bg || style?.bg;
          return {
            fill: bg ? cssColorToRGBA(bg) : protection.blocked ? protectedBg : null,
            borders: style?.borders,
            borderColor: cssColorToRGBA(style?.borders?.color || "#9aa0a6"),
          };
        },
      );
      const isSel =
        rowIdx >= selB.top && rowIdx <= selB.bottom && colIdx >= selB.left && colIdx <= selB.right;
      const isFocus = p.selection.focus.row === rowIdx && p.selection.focus.col === colIdx;
      const reference = highlightCache.get(key, [p.formulaHighlights], () => {
        const highlight = p.formulaHighlights.find(
          (fh) =>
            rowIdx >= fh.top && rowIdx <= fh.bottom && colIdx >= fh.left && colIdx <= fh.right,
        );
        return highlight
          ? {
              highlight,
              fill: cssColorToRGBA(highlight.color, 0.08),
              color: cssColorToRGBA(highlight.color),
            }
          : null;
      });
      const refHighlight = reference?.highlight;

      let fill: RGBA | null = metadata.fill;
      if (refHighlight) {
        fill = reference!.fill;
      } else if (isSel && !isFocus) {
        fill = selectionFill;
      }

      if (fill && fill[3] > 0) {
        target.pushRect({ x, y, w, h, fill });
      }

      // Cache the exact screen-space border commands. Selection/presence reuse
      // them; scroll/zoom/resize rebuild only when their coordinates change.
      const borders = borderCache.get(key, [metadata, x, y, w, h], () =>
        buildSheetGpuBorderLines(metadata.borders, metadata.borderColor, x, y, w, h),
      );
      for (const line of borders) target.pushLine(line);

      // Feishu-style dashed orange formula highlight perimeter
      if (refHighlight) {
        const rc = reference!.color;
        if (rowIdx === refHighlight.top) {
          target.pushLine({
            x1: x,
            y1: y + 1,
            x2: x + w,
            y2: y + 1,
            thickness: 1.5,
            color: rc,
            dashLen: 5,
            gapLen: 3,
          });
        }
        if (rowIdx === refHighlight.bottom) {
          target.pushLine({
            x1: x,
            y1: y + h - 1,
            x2: x + w,
            y2: y + h - 1,
            thickness: 1.5,
            color: rc,
            dashLen: 5,
            gapLen: 3,
          });
        }
        if (colIdx === refHighlight.left) {
          target.pushLine({
            x1: x + 1,
            y1: y,
            x2: x + 1,
            y2: y + h,
            thickness: 1.5,
            color: rc,
            dashLen: 5,
            gapLen: 3,
          });
        }
        if (colIdx === refHighlight.right) {
          target.pushLine({
            x1: x + w - 1,
            y1: y,
            x2: x + w - 1,
            y2: y + h,
            thickness: 1.5,
            color: rc,
            dashLen: 5,
            gapLen: 3,
          });
        }
      }

      // Peer presence uses a dashed perimeter, never a cell background fill.
      for (const { bounds: rb, color } of activePeers) {
        if (rowIdx < rb.top || rowIdx > rb.bottom || colIdx < rb.left || colIdx > rb.right)
          continue;
        const line = { thickness: 1.5, color, dashLen: 4, gapLen: 3 };
        if (rowIdx === rb.top) target.pushLine({ ...line, x1: x, y1: y + 1, x2: x + w, y2: y + 1 });
        if (rowIdx === rb.bottom)
          target.pushLine({ ...line, x1: x, y1: y + h - 1, x2: x + w, y2: y + h - 1 });
        if (colIdx === rb.left)
          target.pushLine({ ...line, x1: x + 1, y1: y, x2: x + 1, y2: y + h });
        if (colIdx === rb.right)
          target.pushLine({ ...line, x1: x + w - 1, y1: y, x2: x + w - 1, y2: y + h });
      }

      // Draw each edge once, aligned to device pixels. A focus ring must not
      // overlap an independently stroked selection perimeter.
      if (isSel || isFocus) {
        const overlay = selectionBatchesRef.current.get(target)!;
        const dpr = window.devicePixelRatio || 1;
        const snap = (value: number) => Math.round(value * dpr) / dpr;
        const left = snap(x),
          top = snap(y),
          right = snap(x + w),
          bottom = snap(y + h);
        const thickness = Math.max(1, Math.round(2 * dpr)) / dpr;
        if (isFocus || rowIdx === selB.top)
          overlay.pushRect({ x: left, y: top, w: right - left, h: thickness, fill: FOCUS_BLUE });
        if (isFocus || rowIdx === selB.bottom)
          overlay.pushRect({
            x: left,
            y: bottom - thickness,
            w: right - left,
            h: thickness,
            fill: FOCUS_BLUE,
          });
        if (isFocus || colIdx === selB.left)
          overlay.pushRect({ x: left, y: top, w: thickness, h: bottom - top, fill: FOCUS_BLUE });
        if (isFocus || colIdx === selB.right)
          overlay.pushRect({
            x: right - thickness,
            y: top,
            w: thickness,
            h: bottom - top,
            fill: FOCUS_BLUE,
          });
      }
    };

    // 1. Body pane gridlines + cells
    const bodyMaxX = Math.min(viewW, totalW - scrollLeft);
    const bodyMaxY = Math.min(viewH, totalH - scrollTop);
    for (let c = cStart; c < cEnd; c++) {
      const gx = snapHairline(colX[c] + colW[c] - scrollLeft);
      body.pushLine({
        x1: gx,
        y1: frozenBottom,
        x2: gx,
        y2: bodyMaxY,
        thickness: 1,
        color: gridLine,
      });
    }
    for (let vi = vrStart; vi < vrEnd; vi++) {
      const gy = snapHairline(visRowY[vi] + visRowH[vi] - scrollTop);
      body.pushLine({
        x1: frozenRight,
        y1: gy,
        x2: bodyMaxX,
        y2: gy,
        thickness: 1,
        color: gridLine,
      });
    }
    for (let vi = vrStart; vi < vrEnd; vi++) {
      const rowIdx = p.visibleRows[vi];
      const y = visRowY[vi] - scrollTop;
      const h = visRowH[vi];
      for (let c = cStart; c < cEnd; c++) {
        drawCellGeometry(body, rowIdx, c, colX[c] - scrollLeft, y, colW[c], h);
      }
    }

    // 2. Frozen columns pane
    if (frozenCols > 0) {
      frozenCol.pushRect({
        x: rhW,
        y: frozenBottom,
        w: frozenRight - rhW,
        h: Math.max(0, viewH - frozenBottom),
        fill: canvasBg,
      });
      for (let c = 0; c < frozenCols; c++) {
        const gx = snapHairline(colX[c] + colW[c]);
        frozenCol.pushLine({
          x1: gx,
          y1: frozenBottom,
          x2: gx,
          y2: bodyMaxY,
          thickness: 1,
          color: gridLine,
        });
      }
      for (let vi = vrStart; vi < vrEnd; vi++) {
        const rowIdx = p.visibleRows[vi];
        const y = visRowY[vi] - scrollTop;
        const h = visRowH[vi];
        const gy = snapHairline(y + h);
        frozenCol.pushLine({
          x1: rhW,
          y1: gy,
          x2: frozenRight,
          y2: gy,
          thickness: 1,
          color: gridLine,
        });
        for (let c = 0; c < frozenCols; c++) {
          drawCellGeometry(frozenCol, rowIdx, c, colX[c], y, colW[c], h);
        }
      }
    }

    // 3. Frozen rows pane
    if (frozenRows > 0) {
      frozenRow.pushRect({
        x: frozenRight,
        y: chH,
        w: Math.max(0, viewW - frozenRight),
        h: frozenBottom - chH,
        fill: canvasBg,
      });
      for (let c = cStart; c < cEnd; c++) {
        const gx = snapHairline(colX[c] + colW[c] - scrollLeft);
        frozenRow.pushLine({
          x1: gx,
          y1: chH,
          x2: gx,
          y2: frozenBottom,
          thickness: 1,
          color: gridLine,
        });
      }
      for (let vi = 0; vi < frozenRows; vi++) {
        const rowIdx = p.visibleRows[vi];
        const y = visRowY[vi];
        const h = visRowH[vi];
        const gy = snapHairline(y + h);
        frozenRow.pushLine({
          x1: frozenRight,
          y1: gy,
          x2: bodyMaxX,
          y2: gy,
          thickness: 1,
          color: gridLine,
        });
        for (let c = cStart; c < cEnd; c++) {
          drawCellGeometry(frozenRow, rowIdx, c, colX[c] - scrollLeft, y, colW[c], h);
        }
      }
    }

    // 4. Chrome: Column headers, Row headers, Corner, Frozen corner cells & Divider lines
    if (frozenCols > 0 && frozenRows > 0) {
      chrome.pushRect({
        x: rhW,
        y: chH,
        w: frozenRight - rhW,
        h: frozenBottom - chH,
        fill: canvasBg,
      });
      for (let vi = 0; vi < frozenRows; vi++) {
        const rowIdx = p.visibleRows[vi];
        const y = visRowY[vi];
        const h = visRowH[vi];
        chrome.pushLine({
          x1: rhW,
          y1: y + h,
          x2: frozenRight,
          y2: y + h,
          thickness: 1,
          color: gridLine,
        });
        for (let c = 0; c < frozenCols; c++) {
          chrome.pushLine({
            x1: colX[c] + colW[c],
            y1: chH,
            x2: colX[c] + colW[c],
            y2: frozenBottom,
            thickness: 1,
            color: gridLine,
          });
          drawCellGeometry(chrome, rowIdx, c, colX[c], y, colW[c], h);
        }
      }
    }

    // Column Header strip
    chrome.pushRect({ x: 0, y: 0, w: viewW, h: chH, fill: headerBg });
    for (let c = 0; c < frozenCols; c++) {
      if (p.selection.focus.col === c) {
        chrome.pushRect({ x: colX[c], y: 0, w: colW[c], h: chH, fill: activeBg });
      }
      chrome.pushLine({
        x1: colX[c] + colW[c],
        y1: 0,
        x2: colX[c] + colW[c],
        y2: chH,
        thickness: 1,
        color: headerBorder,
      });
    }
    for (let c = cStart; c < cEnd; c++) {
      const sx = colX[c] - scrollLeft;
      const clippedLeft = Math.max(frozenRight, sx);
      const clippedRight = Math.min(viewW, sx + colW[c]);
      if (clippedRight > clippedLeft) {
        if (p.selection.focus.col === c) {
          chrome.pushRect({
            x: clippedLeft,
            y: 0,
            w: clippedRight - clippedLeft,
            h: chH,
            fill: activeBg,
          });
        }
        chrome.pushLine({
          x1: sx + colW[c],
          y1: 0,
          x2: sx + colW[c],
          y2: chH,
          thickness: 1,
          color: headerBorder,
        });
      }
    }
    chrome.pushLine({
      x1: 0,
      y1: chH - 0.5,
      x2: viewW,
      y2: chH - 0.5,
      thickness: 1,
      color: headerBorder,
    });

    // Row Header strip
    chrome.pushRect({ x: 0, y: chH, w: rhW, h: Math.max(0, viewH - chH), fill: headerBg });
    for (let vi = 0; vi < frozenRows; vi++) {
      const rowIdx = p.visibleRows[vi];
      if (p.selection.focus.row === rowIdx) {
        chrome.pushRect({ x: 0, y: visRowY[vi], w: rhW, h: visRowH[vi], fill: activeBg });
      }
      chrome.pushLine({
        x1: 0,
        y1: visRowY[vi] + visRowH[vi],
        x2: rhW,
        y2: visRowY[vi] + visRowH[vi],
        thickness: 1,
        color: headerBorder,
      });
    }
    for (let vi = vrStart; vi < vrEnd; vi++) {
      const rowIdx = p.visibleRows[vi];
      const sy = visRowY[vi] - scrollTop;
      const clippedTop = Math.max(frozenBottom, sy);
      const clippedBot = Math.min(viewH, sy + visRowH[vi]);
      if (clippedBot > clippedTop) {
        if (p.selection.focus.row === rowIdx) {
          chrome.pushRect({
            x: 0,
            y: clippedTop,
            w: rhW,
            h: clippedBot - clippedTop,
            fill: activeBg,
          });
        }
        chrome.pushLine({
          x1: 0,
          y1: sy + visRowH[vi],
          x2: rhW,
          y2: sy + visRowH[vi],
          thickness: 1,
          color: headerBorder,
        });
      }
    }
    chrome.pushLine({
      x1: rhW - 0.5,
      y1: 0,
      x2: rhW - 0.5,
      y2: viewH,
      thickness: 1,
      color: headerBorder,
    });

    // Top-left select-all corner
    chrome.pushRect({ x: 0, y: 0, w: rhW, h: chH, fill: headerBg });
    chrome.pushLine({
      x1: rhW - 0.5,
      y1: 0,
      x2: rhW - 0.5,
      y2: chH,
      thickness: 1,
      color: headerBorder,
    });
    chrome.pushLine({
      x1: 0,
      y1: chH - 0.5,
      x2: rhW,
      y2: chH - 0.5,
      thickness: 1,
      color: headerBorder,
    });

    // Soft Feishu frozen pane dividers
    if (frozenCols > 0) {
      chrome.pushLine({
        x1: frozenRight,
        y1: 0,
        x2: frozenRight,
        y2: viewH,
        thickness: 2,
        color: FREEZE_LINE,
      });
    }
    if (frozenRows > 0) {
      chrome.pushLine({
        x1: 0,
        y1: frozenBottom,
        x2: viewW,
        y2: frozenBottom,
        thickness: 2,
        color: FREEZE_LINE,
      });
    }

    highlightCache.endFrame();
    metadataCache.endFrame();
    borderCache.endFrame();

    const batches: InstanceBatch[] = [body];
    if (frozenCols > 0) batches.push(frozenCol);
    if (frozenRows > 0) batches.push(frozenRow);
    batches.push(chrome);
    const layered = batches.flatMap((pane) => {
      const overlay = selectionBatchesRef.current.get(pane)!;
      overlay.scissor = pane.scissor;
      return [pane, overlay];
    });
    const stats = surface.render(layered);

    if (canvas.dataset.gpuBackend !== stats.backend) canvas.dataset.gpuBackend = stats.backend;
    if (canvas.dataset.gpuDraws !== String(stats.drawCalls))
      canvas.dataset.gpuDraws = String(stats.drawCalls);
    const totalInstances =
      stats.rectInstances + stats.lineInstances + stats.arcInstances + stats.glyphInstances;
    if (canvas.dataset.gpuInstances !== String(totalInstances))
      canvas.dataset.gpuInstances = String(totalInstances);
    if (typeof window !== "undefined") {
      const store = (window.__JIANGE_GPU_STATUS__ ??= {});
      store[instanceIdRef.current] = {
        kind: "sheet-grid",
        backend: stats.backend,
        drawCalls: stats.drawCalls,
        instances: totalInstances,
        frameTimeMs: Number(stats.frameTimeMs.toFixed(3)),
        width: viewW,
        height: viewH,
        updatedAt: Date.now(),
      };
    }
  }, [scrollContainerRef]);

  const drawNow = drawFrame;

  // Mount WebGPU / WebGL2 surface
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let alive = true;
    const statusKey = instanceIdRef.current;

    void GpuSurface.create(canvas, { prefer: "webgpu" }).then((surface) => {
      if (!alive) {
        surface.dispose();
        return;
      }
      surfaceRef.current = surface;
      viewportSizeRef.current = null;
      canvas.dataset.gpuBackend = surface.backendKind;
      // Populate the canvas before DOM cells switch to transparent backgrounds.
      drawNow();
      onBackendReadyRef.current?.(surface.backendKind);
    });

    return () => {
      alive = false;
      if (typeof window !== "undefined" && window.__JIANGE_GPU_STATUS__) {
        delete window.__JIANGE_GPU_STATUS__[statusKey];
      }
      if (surfaceRef.current) {
        surfaceRef.current.dispose();
        surfaceRef.current = null;
      }
    };
  }, [drawNow]);

  // Listen to native scroll & resize directly for 60-120fps WebGPU updates without React churn
  useEffect(() => {
    const scrollEl = scrollContainerRef.current;
    if (!scrollEl) return;
    // Native scroll events are already frame-coalesced. Deferring again can
    // leave the fixed GPU background one frame behind compositor-scrolled text.
    const onScroll = drawNow;
    scrollEl.addEventListener("scroll", onScroll, { passive: true });
    scrollEl.addEventListener("scrollend", drawNow, { passive: true });
    window.addEventListener("resize", drawNow);
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      // ResizeObserver runs before paint. Deferring this to another animation
      // frame leaves the newly exposed bottom/right area without GPU fills.
      ro = new ResizeObserver(drawNow);
      ro.observe(scrollEl);
    }
    return () => {
      scrollEl.removeEventListener("scroll", onScroll);
      scrollEl.removeEventListener("scrollend", drawNow);
      window.removeEventListener("resize", drawNow);
      ro?.disconnect();
    };
  }, [scrollContainerRef, drawNow]);

  // Commit geometry/background changes before the DOM is painted, so row size,
  // filter and selection updates cannot expose different frames in the two layers.
  useLayoutEffect(() => {
    drawNow();
  }, [
    drawNow,
    props.dark,
    props.userId,
    props.role,
    props.rowHeaderWidth,
    props.colHeaderHeight,
    props.activeSheet,
    props.visibleRows,
    props.colWidths,
    props.rowHeights,
    props.zoom,
    props.selection,
    props.gridCellByKey,
    props.activeEvalMap,
    props.formulaHighlights,
    props.collaborators,
  ]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      data-jiange-gpu="sheet-grid"
      data-gpu-backend="init"
      className="pointer-events-none absolute left-0 top-0 z-0"
    />
  );
}

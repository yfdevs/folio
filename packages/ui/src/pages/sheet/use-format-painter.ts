import { useEffect, useRef, useState } from "react";
import type { SheetCellStyle, SheetWorksheet } from "@folio/core/sheet";
import type { SheetPoint, SheetSelection } from "@zseven-w/sheet-sdk/grid";
import {
  captureFormatPainter,
  planFormatPainter,
  type FormatPainterSource,
} from "./sheet-format-painter";

interface Painter {
  mode: "once" | "continuous";
  source: FormatPainterSource;
}
interface PainterDrag {
  painter: Painter;
  anchor: SheetPoint;
  focus: SheetPoint;
  pointerId: number;
  sheet: SheetWorksheet;
}
interface Options {
  sheet: SheetWorksheet | null;
  selection: SheetSelection;
  canEdit: boolean;
  grid: React.RefObject<HTMLDivElement | null>;
  startSelection: (point: SheetPoint) => void;
  moveSelection: (point: SheetPoint) => void;
  stopSelection: () => void;
  select: (selection: SheetSelection) => void;
  commit: (
    edits: { row: number; col: number; style: SheetCellStyle }[],
    sheet: SheetWorksheet,
  ) => Promise<boolean>;
  onError: (message: string) => void;
}

/** Keep the pointer endpoint outside React state, so releasing before a frame still paints the final range. */
export function useFormatPainter(options: Options) {
  const [painter, setPainter] = useState<Painter | null>(null);
  const current = useRef(options);
  current.current = options;
  const active = useRef<Painter | null>(null);
  const drag = useRef<PainterDrag | null>(null);
  const set = (value: Painter | null) => {
    active.current = value;
    setPainter(value);
  };
  const cancel = () => {
    drag.current = null;
    current.current.stopSelection();
    set(null);
  };
  const activate = (continuous = false) => {
    const context = current.current;
    if (!context.canEdit || !context.sheet) return;
    if (!continuous && active.current) {
      cancel();
      return;
    }
    try {
      set({
        mode: continuous ? "continuous" : "once",
        source: active.current?.source ?? captureFormatPainter(context.sheet, context.selection),
      });
    } catch (error) {
      context.onError(error instanceof Error ? error.message : "无法复制格式");
    }
  };
  const begin = (point: SheetPoint, pointerId: number) => {
    const context = current.current;
    if (!active.current || !context.canEdit || !context.sheet) return false;
    drag.current = {
      painter: active.current,
      anchor: point,
      focus: point,
      pointerId,
      sheet: context.sheet,
    };
    context.startSelection(point);
    return true;
  };
  useEffect(() => {
    const hit = (event: PointerEvent) => {
      const cell = document
        .elementFromPoint?.(event.clientX, event.clientY)
        ?.closest<HTMLElement>("[data-sheet-cell]");
      if (!cell || !current.current.grid.current?.contains(cell)) return null;
      const match = /^(\d+):(\d+)$/.exec(cell.dataset.sheetCell || "");
      return match ? { row: Number(match[1]), col: Number(match[2]) } : null;
    };
    const move = (event: PointerEvent) => {
      const pending = drag.current;
      if (!pending || pending.pointerId !== event.pointerId) return;
      const point = hit(event);
      if (!point) return;
      pending.focus = point;
      current.current.moveSelection(point);
    };
    const up = (event: PointerEvent) => {
      const pending = drag.current;
      if (!pending || pending.pointerId !== event.pointerId) return;
      drag.current = null;
      current.current.stopSelection();
      const context = current.current,
        sheet = context.sheet;
      if (!context.canEdit || !sheet || sheet.id !== pending.sheet.id) return;
      if (
        sheet.rows.some((axis, index) => axis.id !== pending.sheet.rows[index]?.id) ||
        sheet.columns.some((axis, index) => axis.id !== pending.sheet.columns[index]?.id) ||
        sheet.rows.length !== pending.sheet.rows.length ||
        sheet.columns.length !== pending.sheet.columns.length
      ) {
        context.onError("表格行列已变化，请重新选择目标区域");
        return;
      }
      try {
        const plan = planFormatPainter(
          pending.painter.source,
          { anchor: pending.anchor, focus: hit(event) ?? pending.focus },
          sheet.rows.length,
          sheet.columns.length,
        );
        context.select(plan.selection);
        if (pending.painter.mode === "once") {
          active.current = null;
          setPainter(null);
        }
        void context.commit(plan.edits, sheet);
      } catch (error) {
        context.onError(error instanceof Error ? error.message : "无法应用格式");
      }
    };
    const abort = (event: PointerEvent) => {
      if (drag.current?.pointerId === event.pointerId) {
        drag.current = null;
        current.current.stopSelection();
      }
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented || !active.current) return;
      event.preventDefault();
      drag.current = null;
      current.current.stopSelection();
      active.current = null;
      setPainter(null);
    };
    const blur = () => {
      drag.current = null;
      current.current.stopSelection();
    };
    window.addEventListener("blur", blur);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", abort);
    document.addEventListener("keydown", escape);
    return () => {
      drag.current = null;
      window.removeEventListener("blur", blur);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", abort);
      document.removeEventListener("keydown", escape);
    };
  }, []);
  useEffect(() => {
    drag.current = null;
    current.current.stopSelection();
  }, [options.sheet?.id]);
  useEffect(() => {
    if (!options.canEdit) cancel();
  }, [options.canEdit]);
  return { painter, activate, begin, cancel };
}

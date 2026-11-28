import { useLayoutEffect, useRef } from "react";
import { columnName } from "@zseven-w/sheet-sdk/grid";
import {
  ArrowLeft,
  ArrowRight,
  Columns3,
  Eraser,
  Layers,
  Maximize2,
  PanelTop,
  Pencil,
  Plus,
  Rows3,
  Trash2,
} from "../../components/icons";
import { MenuPortal } from "../../components/ui/menu-motion";
import { menuItem, menuPanel } from "../../components/ui/control-styles";
import { navigateMenu } from "../../components/ui/menu-keyboard";
import type { SheetWorksheet } from "../../lib/api";
import { formatCellDisplay, type EvaluatedSheetMap } from "./workbook-engine";

export interface AxisMenuTarget {
  worksheetId: number;
  axis: "row" | "col";
  start: number;
  end: number;
  ids: number[];
  x: number;
  y: number;
}
export type AxisMenuAction =
  | "insert-before"
  | "insert-after"
  | "delete"
  | "clear"
  | "clear-format"
  | "auto-size"
  | "resize"
  | "freeze"
  | "unfreeze"
  | "group";

export function SheetAxisMenu({
  target,
  canEdit,
  totalCount,
  frozen,
  grouped,
  onClose,
  onAction,
}: {
  target: AxisMenuTarget | null;
  canEdit: boolean;
  totalCount: number;
  frozen: number;
  grouped: boolean;
  onClose: (restoreFocus?: boolean) => void;
  onAction: (action: AxisMenuAction, target: AxisMenuTarget) => void;
}) {
  const panel = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!target) return;
    panel.current
      ?.querySelector<HTMLButtonElement>("button:not(:disabled)")
      ?.focus({ preventScroll: true });
    const outside = (event: PointerEvent) => {
      if (!panel.current?.contains(event.target as Node)) onClose();
    };
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        onClose(true);
      } else if (event.key === "Tab") onClose();
      else if (panel.current?.contains(document.activeElement)) navigateMenu(event, panel.current);
    };
    const scroll = (event: Event) => {
      if (!(event.target instanceof Node) || !panel.current?.contains(event.target)) onClose();
    };
    const resize = () => onClose();
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("keydown", key, true);
    window.addEventListener("scroll", scroll, true);
    window.addEventListener("resize", resize);
    return () => {
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("keydown", key, true);
      window.removeEventListener("scroll", scroll, true);
      window.removeEventListener("resize", resize);
    };
  }, [target]);
  const row = target?.axis === "row",
    count = target ? target.end - target.start + 1 : 1,
    unit = row ? "行" : "列";
  const choice = (
    action: AxisMenuAction,
    label: string,
    icon: React.ReactNode,
    disabled = false,
    danger = false,
  ) => (
    <button
      key={action}
      type="button"
      role="menuitem"
      disabled={!canEdit || disabled}
      className={`${menuItem} ${danger ? "text-ui-danger" : ""}`}
      onClick={() => {
        if (target) {
          onClose();
          onAction(action, target);
        }
      }}
    >
      {icon}
      <span>{label}</span>
    </button>
  );
  const divider = <div role="separator" className="my-1 h-px bg-black/6" />;
  return (
    <MenuPortal>
      {target && (
        <div
          ref={panel}
          role="menu"
          aria-label={row ? "行操作" : "列操作"}
          data-sheet-axis-menu={target.axis}
          className={`${menuPanel} w-56`}
          style={{
            left: Math.max(8, Math.min(target.x, innerWidth - 232)),
            top: Math.max(
              8,
              Math.min(target.y, innerHeight - Math.min(360, innerHeight * 0.8) - 8),
            ),
          }}
        >
          <div className="px-2.5 py-1 text-[11px] text-ui-muted">
            {row
              ? `第 ${target.start + 1}${count > 1 ? "–" + (target.end + 1) : ""} 行`
              : `${columnName(target.start)}${count > 1 ? "–" + columnName(target.end) : ""} 列`}
          </div>
          {choice(
            "insert-before",
            row ? `在上方插入 ${count} 行` : `在左侧插入 ${count} 列`,
            <Plus size={14} />,
            count > 1000,
          )}
          {choice(
            "insert-after",
            row ? `在下方插入 ${count} 行` : `在右侧插入 ${count} 列`,
            row ? <Rows3 size={14} /> : <Columns3 size={14} />,
            count > 1000,
          )}
          {choice(
            "delete",
            `删除 ${count} ${unit}`,
            <Trash2 size={14} />,
            count >= totalCount || count > 1000,
            true,
          )}
          {divider}
          {choice("clear", "清空内容", <Eraser size={14} />)}
          {choice("clear-format", "清除格式", <Pencil size={14} />)}
          {divider}
          {choice("auto-size", row ? "自动适应行高" : "自动适应列宽", <Maximize2 size={14} />)}
          {choice(
            "resize",
            row ? "设置行高…" : "设置列宽…",
            row ? <ArrowRight size={14} /> : <ArrowLeft size={14} />,
          )}
          {divider}
          {choice(
            "freeze",
            row ? `冻结至第 ${target.end + 1} 行` : `冻结至 ${columnName(target.end)} 列`,
            <PanelTop size={14} />,
          )}
          {frozen > 0 &&
            choice("unfreeze", row ? "取消行冻结" : "取消列冻结", <PanelTop size={14} />)}
          {choice("group", grouped ? "取消分组" : `将选中${unit}分组`, <Layers size={14} />)}
        </div>
      )}
    </MenuPortal>
  );
}

export function autoAxisSize(
  sheet: SheetWorksheet,
  axis: "row" | "col",
  index: number,
  evalMap: EvaluatedSheetMap,
): number {
  const rows = new Map(sheet.rows.map((row, i) => [row.id, i])),
    cols = new Map(sheet.columns.map((col, i) => [col.id, i]));
  const context = document.createElement("canvas").getContext("2d");
  let result = axis === "row" ? 27 : 60;
  for (const cell of sheet.cells) {
    const row = rows.get(cell.rowId),
      col = cols.get(cell.columnId);
    if (row === undefined || col === undefined || (axis === "row" ? row : col) !== index) continue;
    const merge = sheet.merges.find(
      (area) => row >= area.top && row <= area.bottom && col >= area.left && col <= area.right,
    );
    if (merge && (axis === "row" ? merge.top !== merge.bottom : merge.left !== merge.right))
      continue;
    const style = cell.style ?? {},
      fontSize = style.fontSize ?? 12;
    const text = formatCellDisplay(cell.raw, evalMap[`${row}:${col}`], style);
    if (context)
      context.font = `${style.bold ? 600 : 400} ${fontSize}px ${style.fontFamily || "Microsoft YaHei, sans-serif"}`;
    const measure = (value: string) => context?.measureText(value).width ?? value.length * fontSize;
    if (axis === "col")
      result = Math.max(result, ...text.split("\n").map((line) => measure(line) + 24));
    else {
      const available = Math.max(12, (sheet.columns[col].size ?? 105) - 12);
      const lines = style.wrap
        ? text
            .split("\n")
            .reduce((sum, line) => sum + Math.max(1, Math.ceil(measure(line) / available)), 0)
        : 1;
      result = Math.max(result, Math.ceil(lines * fontSize * 1.5 + 8));
    }
  }
  return Math.min(axis === "row" ? 500 : 480, Math.ceil(result));
}

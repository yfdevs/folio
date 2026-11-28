import { ColorPalette } from "../../components/ui/color-palette";
import { cn } from "../../lib/utils";
import { Tooltip } from "../../components/ui/tooltip";
import { ColorToolIcon, ColorToolIndicator } from "../../components/ui/color-tool-icon";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { MenuPortal } from "../../components/ui/menu-motion";
import type { SheetCellStyle, SheetNumFmt, SheetWorksheet } from "../../lib/api";

import {
  Activity,
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDownAZ,
  ArrowUpAZ,
  ArrowLeft,
  ArrowRight,
  BarChart3,
  Bold,
  Brush,
  Check,
  ChevronDown,
  ChevronUp,
  Columns3,
  Download,
  Eraser,
  FileUp,
  Filter,
  FoldHorizontal,
  FoldVertical,
  History,
  Image as ImageIcon,
  Italic,
  Layers,
  ListChecks,
  Lock,
  Maximize2,
  Menu,
  Merge,
  MessageSquare,
  Minimize2,
  MoreHorizontal,
  PanelTop,
  Plus,
  Pencil,
  Printer,
  Redo2,
  Rows3,
  Search,
  Sparkles,
  Strikethrough,
  TableProperties,
  Table2,
  Tag,
  Trash2,
  Underline,
  Undo2,
  WrapText,
} from "../../components/icons";
import { blue, slate, red, green } from "@radix-ui/colors";
import {
  toolbarIcon,
  utilityIcon,
  compactUtilityIcon,
  toolbarAction,
  menuPanel,
  menuItem,
  selectedControl,
} from "../../components/ui/control-styles";
import { navigateMenu } from "../../components/ui/menu-keyboard";
import type { SheetPanelMode } from "./sheet-panels";

const BORDER_COLORS = [slate.slate8, slate.slate12, blue.blue9, red.red9, green.green9];
const FONT_FAMILIES = [
  { value: "Microsoft YaHei", label: "微软雅黑" },
  { value: "SimSun", label: "宋体" },
  { value: "SimHei", label: "黑体" },
  { value: "KaiTi", label: "楷体" },
  { value: "FangSong", label: "仿宋" },
  { value: "Arial", label: "Arial" },
];
const FONT_SIZES = [10, 11, 12, 14, 16, 18, 24];
const NUM_FORMATS: { id: SheetNumFmt; label: string }[] = [
  { id: "general", label: "常规" },
  { id: "currency", label: "¥ 货币" },
  { id: "percent", label: "% 百分比" },
  { id: "decimal2", label: "0.00 小数" },
  { id: "decimal1", label: "0.0 小数" },
  { id: "integer", label: "整数" },
  { id: "date", label: "日期 YYYY-MM-DD" },
];

export type SheetBorderPreset = "all" | "outer" | "bottom" | "topBottom" | "none";

const BORDER_PRESETS: readonly { id: SheetBorderPreset; label: string }[] = [
  { id: "all", label: "全边框" },
  { id: "outer", label: "外框线" },
  { id: "bottom", label: "下框线" },
  { id: "topBottom", label: "上下框线" },
  { id: "none", label: "清除边框" },
];

function BorderPresetIcon({ preset }: { preset: SheetBorderPreset }) {
  const stroke = slate.slate12;
  const faint = slate.slate7;
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 14 14"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      {/* Subtle base grid reference */}
      <rect
        x="1.5"
        y="1.5"
        width="11"
        height="11"
        stroke={faint}
        strokeWidth="1"
        strokeDasharray={preset === "none" ? "2 1.5" : undefined}
      />
      <line
        x1="7"
        y1="1.5"
        x2="7"
        y2="12.5"
        stroke={faint}
        strokeWidth="0.9"
        strokeDasharray="1.5 1.5"
      />
      <line
        x1="1.5"
        y1="7"
        x2="12.5"
        y2="7"
        stroke={faint}
        strokeWidth="0.9"
        strokeDasharray="1.5 1.5"
      />

      {preset === "all" && (
        <>
          <rect x="1.5" y="1.5" width="11" height="11" stroke={stroke} strokeWidth="1.2" />
          <line x1="7" y1="1.5" x2="7" y2="12.5" stroke={stroke} strokeWidth="1.1" />
          <line x1="1.5" y1="7" x2="12.5" y2="7" stroke={stroke} strokeWidth="1.1" />
        </>
      )}
      {preset === "outer" && (
        <rect x="1.5" y="1.5" width="11" height="11" stroke={stroke} strokeWidth="1.35" />
      )}
      {preset === "bottom" && (
        <line x1="1" y1="12.5" x2="13" y2="12.5" stroke={stroke} strokeWidth="1.6" />
      )}
      {preset === "topBottom" && (
        <>
          <line x1="1" y1="1.5" x2="13" y2="1.5" stroke={stroke} strokeWidth="1.4" />
          <line x1="1" y1="12.5" x2="13" y2="12.5" stroke={stroke} strokeWidth="1.4" />
        </>
      )}
    </svg>
  );
}

export interface SheetTabsBarProps {
  sheets: SheetWorksheet[];
  activeSheetId: number;
  canEdit: boolean;
  fullscreen: boolean;
  toolbarCollapsed?: boolean;
  onSelectSheet: (id: number) => void;
  onCreateSheet: () => void;
  onRenameSheet: (id: number) => void;
  onMoveSheet: (id: number, toPos: number) => void;
  onDeleteSheet: (id: number) => void;
  onToggleFullscreen: () => void;
  onToggleToolbarCollapsed?: () => void;
}

export function SheetTabsBar({
  sheets,
  activeSheetId,
  canEdit,
  fullscreen,
  toolbarCollapsed,
  onSelectSheet,
  onCreateSheet,
  onRenameSheet,
  onMoveSheet,
  onDeleteSheet,
  onToggleFullscreen,
  onToggleToolbarCollapsed,
}: SheetTabsBarProps) {
  const [listOpen, setListOpen] = useState(false);
  const [tabMenuId, setTabMenuId] = useState<number | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const tabMenuRef = useRef<HTMLDivElement>(null);
  const tabTriggerRef = useRef<HTMLElement | SVGSVGElement | null>(null);
  const [tabMenuPos, setTabMenuPos] = useState({ left: 0, top: 0 });

  useEffect(() => {
    if (!listOpen && tabMenuId === null) return;
    const onDown = (e: PointerEvent) => {
      if (
        !tabTriggerRef.current?.contains(e.target as Node) &&
        !tabMenuRef.current?.contains(e.target as Node)
      ) {
        setListOpen(false);
        setTabMenuId(null);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setListOpen(false);
        setTabMenuId(null);
        tabTriggerRef.current?.focus();
      } else if (tabMenuRef.current?.contains(document.activeElement))
        navigateMenu(e, tabMenuRef.current);
    };
    const onViewportChange = (event: Event) => {
      if (event.target instanceof Node && tabMenuRef.current?.contains(event.target)) return;
      setListOpen(false);
      setTabMenuId(null);
    };
    document.addEventListener("pointerdown", onDown, true);
    document.addEventListener("keydown", onKey, true);
    window.addEventListener("scroll", onViewportChange, true);
    window.addEventListener("resize", onViewportChange);
    return () => {
      document.removeEventListener("pointerdown", onDown, true);
      document.removeEventListener("keydown", onKey, true);
      window.removeEventListener("scroll", onViewportChange, true);
      window.removeEventListener("resize", onViewportChange);
    };
  }, [listOpen, tabMenuId]);

  useLayoutEffect(() => {
    if (tabMenuId === null && !listOpen) return;
    const menu = tabMenuRef.current;
    const target =
      menu?.querySelector<HTMLButtonElement>('[aria-checked="true"]') ??
      menu?.querySelector<HTMLButtonElement>("button:not(:disabled)");
    target?.focus({ preventScroll: true });
  }, [tabMenuId, listOpen]);

  return (
    <div
      ref={containerRef}
      className="relative flex h-[34px] min-w-0 shrink-0 items-center gap-1 border-b border-ui-border bg-ui-canvas/70 px-2 sm:px-3"
      data-sheet-tabs
    >
      <div className="relative shrink-0">
        <Tooltip title={"所有工作表"}>
          <button
            type="button"

            aria-label={"所有工作表"}
            aria-expanded={listOpen}
            aria-haspopup="menu"
            onClick={(event) => {
              const rect = event.currentTarget.getBoundingClientRect();
              tabTriggerRef.current = event.currentTarget;
              setTabMenuPos({
                left: Math.max(8, Math.min(rect.left, innerWidth - 200)),
                top: rect.bottom + 6,
              });
              setTabMenuId(null);
              setListOpen((v) => !v);
            }}
            className={cn(`${utilityIcon} ${listOpen ? selectedControl : ""}`)}
          >
            <Layers size={18} />
          </button>
        </Tooltip>
        <MenuPortal>
          {listOpen && (
            <div
              ref={tabMenuRef}
              style={tabMenuPos}
              role="menu"
              aria-label="所有工作表"
              className={`${menuPanel} folio-sheet-menu flex w-48 flex-col`}
            >
              {sheets.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  role="menuitemradio"
                  aria-checked={s.id === activeSheetId}
                  onClick={() => {
                    onSelectSheet(s.id);
                    setListOpen(false);
                    requestAnimationFrame(() =>
                      containerRef.current
                        ?.querySelector<HTMLButtonElement>(`[data-sheet-tab-id="${s.id}"]`)
                        ?.focus({ preventScroll: true }),
                    );
                  }}
                  className={cn(
                    `${menuItem} shrink-0 justify-between ${s.id === activeSheetId ? selectedControl : ""}`,
                  )}
                >
                  <span className="min-w-0 flex-1 truncate text-left">{s.title}</span>
                  <Check
                    size={14}
                    aria-hidden
                    className={`shrink-0 ${s.id === activeSheetId ? "opacity-100" : "opacity-0"}`}
                  />
                </button>
              ))}
            </div>
          )}
        </MenuPortal>
      </div>

      <div
        role="tablist"
        aria-label="工作表"
        className="mobile-scroll-x flex min-w-0 flex-1 items-center gap-0.5 whitespace-nowrap"
      >
        {sheets.map((ws, index) => {
          const active = ws.id === activeSheetId;
          return (
            <div key={ws.id} className="relative shrink-0">
              <div
                className={`group flex h-7 max-w-52 items-center rounded-md border px-0.5 text-xs transition-colors duration-150 ease-out motion-reduce:transition-none ${active ? "border-[var(--blue-7)] bg-[var(--blue-3)] text-[var(--blue-11)]" : "border-transparent text-[var(--slate-11)] hover:border-[var(--slate-6)] hover:bg-[var(--slate-3)]"}`}
              >
                <button
                  type="button"
                  data-sheet-tab={ws.title}
                  data-sheet-tab-id={ws.id}
                  role="tab"
                  aria-selected={active}
                  tabIndex={active ? 0 : -1}
                  onClick={() => {
                    onSelectSheet(ws.id);
                    setListOpen(false);
                    setTabMenuId(null);
                  }}
                  onKeyDown={(event) => {
                    let next = index;
                    if (event.key === "ArrowRight") next = (index + 1) % sheets.length;
                    else if (event.key === "ArrowLeft")
                      next = (index - 1 + sheets.length) % sheets.length;
                    else if (event.key === "Home") next = 0;
                    else if (event.key === "End") next = sheets.length - 1;
                    else return;
                    event.preventDefault();
                    onSelectSheet(sheets[next].id);
                    setListOpen(false);
                    setTabMenuId(null);
                    containerRef.current
                      ?.querySelector<HTMLButtonElement>(`[data-sheet-tab-id="${sheets[next].id}"]`)
                      ?.focus({ preventScroll: true });
                  }}
                  onDoubleClick={() => {
                    if (canEdit) onRenameSheet(ws.id);
                  }}
                  className="flex h-6 min-w-0 items-center rounded px-1.5 text-left outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ui-ring"
                >
                  <span className="grid min-w-0">
                    <span
                      aria-hidden="true"
                      className="invisible col-start-1 row-start-1 truncate font-semibold"
                    >
                      {ws.title}
                    </span>
                    <span
                      className={`col-start-1 row-start-1 truncate ${active ? "font-semibold" : "font-normal"}`}
                    >
                      {ws.title}
                    </span>
                  </span>
                </button>
                {canEdit && (
                  <ChevronDown
                    size={18}
                    role="button"
                    tabIndex={0}
                    aria-hidden={false}
                    aria-label="工作表菜单"
                    aria-haspopup="menu"
                    aria-expanded={tabMenuId === ws.id}
                    onPointerDown={(event) => event.stopPropagation()}
                    onDoubleClick={(event) => event.stopPropagation()}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        event.stopPropagation();
                        event.currentTarget.dispatchEvent(
                          new MouseEvent("click", { bubbles: true }),
                        );
                      }
                    }}
                    onClick={(event) => {
                      event.preventDefault();
                      event.stopPropagation();
                      const rect = event.currentTarget.getBoundingClientRect();
                      tabTriggerRef.current = event.currentTarget;
                      setTabMenuPos({
                        left: Math.max(8, Math.min(rect.left, innerWidth - 168)),
                        top: rect.bottom + 6,
                      });
                      setListOpen(false);
                      setTabMenuId((current) => (current === ws.id ? null : ws.id));
                    }}
                    className={`size-5 shrink-0 cursor-pointer p-0.5 text-ui-muted outline-none hover:text-ui-accent focus-visible:outline-2 focus-visible:outline-ui-ring ${tabMenuId === ws.id ? "rotate-180 text-ui-accent" : ""}`}
                  />
                )}
              </div>
              <MenuPortal>
                {tabMenuId === ws.id && canEdit && (
                  <div
                    ref={tabMenuRef}
                    style={tabMenuPos}
                    role="menu"
                    aria-label={`${ws.title} 工作表操作`}
                    className={`${menuPanel} folio-sheet-menu flex w-40 flex-col`}
                  >
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setTabMenuId(null);
                        onRenameSheet(ws.id);
                      }}
                      className={menuItem}
                    >
                      <Pencil size={14} aria-hidden />
                      {"重命名"}
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      disabled={index === 0}
                      onClick={() => {
                        setTabMenuId(null);
                        onMoveSheet(ws.id, index - 1);
                      }}
                      className={menuItem}
                    >
                      <ArrowLeft size={14} aria-hidden />
                      {"向左移动"}
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      disabled={index >= sheets.length - 1}
                      onClick={() => {
                        setTabMenuId(null);
                        onMoveSheet(ws.id, index + 1);
                      }}
                      className={menuItem}
                    >
                      <ArrowRight size={14} aria-hidden />
                      {"向右移动"}
                    </button>
                    <div role="separator" className="mx-2 my-1 h-px bg-[var(--slate-6)]" />
                    <button
                      type="button"
                      role="menuitem"
                      disabled={sheets.length <= 1}
                      onClick={() => {
                        setTabMenuId(null);
                        onDeleteSheet(ws.id);
                      }}
                      className={`${menuItem} text-ui-danger hover:bg-ui-danger-soft`}
                    >
                      <Trash2 size={14} aria-hidden />
                      {"删除工作表"}
                    </button>
                  </div>
                )}
              </MenuPortal>
            </div>
          );
        })}
        {canEdit && (
          <Tooltip title={"新建工作表"}>
            <button
              type="button"

              aria-label={"新建工作表"}
              data-sheet-add-tab
              onClick={onCreateSheet}
              className={`${compactUtilityIcon} ml-0.5 border-dashed`}
            >
              <Plus size={14} />
            </button>
          </Tooltip>
        )}
      </div>

      {toolbarCollapsed && onToggleToolbarCollapsed && (
        <Tooltip title={"展开工具栏"}>
          <button
            type="button"

            aria-label={"展开工具栏"}
            onClick={onToggleToolbarCollapsed}
            className={compactUtilityIcon}
            aria-expanded={false}
          >
            <ChevronDown size={14} />
          </button>
        </Tooltip>
      )}
      <Tooltip title={fullscreen ? "退出全屏" : "全屏显示"}>
        <button
          type="button"

          aria-label={fullscreen ? "退出全屏" : "全屏显示"}
          onClick={onToggleFullscreen}
          className={cn(`${compactUtilityIcon} ${fullscreen ? selectedControl : ""}`)}
          aria-pressed={fullscreen}
        >
          {fullscreen ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
        </button>
      </Tooltip>
    </div>
  );
}

export interface SheetToolbarProps {
  canEdit: boolean;
  canUndo: boolean;
  canRedo: boolean;
  formatBrushActive: boolean;
  activeStyle: SheetCellStyle;
  isMerged: boolean;
  filterEnabled: boolean;
  frozenRows: number;
  frozenCols: number;
  importing: boolean;
  onTriggerImport: () => void;
  /** Omitted when the workbook's download policy forbids export/copies. */
  onExport?: () => void;
  onOpenPrint?: () => void;
  onDuplicate?: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onToggleFormatBrush: () => void;
  onClearFormat: () => void;
  onStylePatch: (patch: Partial<SheetCellStyle>) => void;
  onToggleBorder?: () => void;
  onApplyBorderPreset?: (preset: SheetBorderPreset, color?: string) => void;
  onToggleMerge: () => void;
  onInsertRowAbove: () => void;
  onInsertRowBelow: () => void;
  onInsertColLeft: () => void;
  onInsertColRight: () => void;
  onDeleteRow: () => void;
  onDeleteCol: () => void;
  onFreezeRows: (rows: number, cols?: number) => void;
  onToggleFilter: () => void;
  onSortCol: (ascending: boolean) => void;
  onOpenFind: () => void;
  activePanel: SheetPanelMode | null;
  unresolvedCommentCount: number;
  onTogglePanel: (mode: SheetPanelMode) => void;
  sparklineOpen?: boolean;
  onOpenSparkline?: (anchor: { left: number; top: number; bottom: number; right: number }) => void;
  cellImageOpen?: boolean;
  onOpenCellImage?: (anchor: { left: number; top: number; bottom: number; right: number }) => void;
  hasRowGroupInSelection?: boolean;
  hasColGroupInSelection?: boolean;
  onToggleGroupRows?: () => void;
  onToggleGroupCols?: () => void;
  onCollapseToolbar?: () => void;
}

type ToolbarMenuId =
  | "file"
  | "insert"
  | "font"
  | "size"
  | "border"
  | "color"
  | "bg"
  | "numfmt"
  | "freeze";

interface AnchorRect {
  left: number;
  top: number;
  bottom: number;
  right: number;
  width: number;
}

interface OpenToolbarMenu {
  id: ToolbarMenuId;
  rect: AnchorRect;
}

const MENU_METRICS: Record<ToolbarMenuId, { width: number; estHeight: number }> = {
  file: { width: 220, estHeight: 220 },
  insert: { width: 208, estHeight: 256 },
  font: { width: 192, estHeight: 204 },
  size: { width: 112, estHeight: 272 },
  border: { width: 184, estHeight: 224 },
  color: { width: 272, estHeight: 360 },
  bg: { width: 272, estHeight: 360 },
  numfmt: { width: 192, estHeight: 272 },
  freeze: { width: 192, estHeight: 160 },
};

function computeClampedMenuPos(
  rect: AnchorRect,
  id: ToolbarMenuId,
): { left: number; top: number; width: number } {
  const { estHeight } = MENU_METRICS[id];
  const vw = typeof window !== "undefined" ? window.innerWidth : 1280;
  const vh = typeof window !== "undefined" ? window.innerHeight : 800;
  const width = Math.min(MENU_METRICS[id].width, Math.max(120, vw - 16));
  const left = Math.max(8, Math.min(rect.left, vw - width - 8));
  const fitsBelow = rect.bottom + 4 + estHeight <= vh - 8;
  const top = fitsBelow ? rect.bottom + 4 : Math.max(8, rect.top - estHeight - 4);
  return { left, top, width };
}

export function SheetToolbar(props: SheetToolbarProps) {
  const {
    canEdit,
    canUndo,
    canRedo,
    formatBrushActive,
    activeStyle,
    isMerged,
    filterEnabled,
    frozenRows,
    frozenCols,
    importing,
    onTriggerImport,
    onExport,
    onOpenPrint,
    onDuplicate,
    onUndo,
    onRedo,
    onToggleFormatBrush,
    onClearFormat,
    onStylePatch,
    onToggleBorder,
    onApplyBorderPreset,
    onToggleMerge,
    onInsertRowAbove,
    onInsertRowBelow,
    onInsertColLeft,
    onInsertColRight,
    onDeleteRow,
    onDeleteCol,
    onFreezeRows,
    onToggleFilter,
    onSortCol,
    onOpenFind,
    activePanel,
    unresolvedCommentCount,
    onTogglePanel,
    sparklineOpen,
    onOpenSparkline,
    cellImageOpen,
    onOpenCellImage,
    hasRowGroupInSelection,
    hasColGroupInSelection,
    onToggleGroupRows,
    onToggleGroupCols,
    onCollapseToolbar,
  } = props;

  const [openMenu, setOpenMenu] = useState<OpenToolbarMenu | null>(null);
  const [borderColor, setBorderColor] = useState<string>(slate.slate8);
  const rootRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const triggerElRef = useRef<HTMLElement | null>(null);

  const toggleMenu = (id: ToolbarMenuId, e: React.MouseEvent<HTMLElement>) => {
    const el = e.currentTarget;
    const r = el.getBoundingClientRect();
    setOpenMenu((cur) => {
      if (cur?.id === id) {
        triggerElRef.current = null;
        return null;
      }
      triggerElRef.current = el;
      return {
        id,
        rect: { left: r.left, top: r.top, bottom: r.bottom, right: r.right, width: r.width },
      };
    });
  };

  const closeMenu = (restoreFocus = false) => {
    if (restoreFocus) triggerElRef.current?.focus({ preventScroll: true });
    triggerElRef.current = null;
    setOpenMenu(null);
  };

  useLayoutEffect(() => {
    if (!openMenu) return;
    const selected = menuRef.current?.querySelector<HTMLButtonElement>(
      '[aria-checked="true"]:not(:disabled)',
    );
    const first = menuRef.current?.querySelector<HTMLButtonElement>("button:not(:disabled)");
    (selected || first)?.focus({ preventScroll: true });
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (menuRef.current?.contains(target) || triggerElRef.current?.contains(target)) return;
      closeMenu();
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        closeMenu(true);
        return;
      }
      if (e.key === "Tab" && !menuRef.current?.querySelector("input")) {
        closeMenu(true);
        return;
      }
      if (
        menuRef.current?.contains(document.activeElement) &&
        !(document.activeElement instanceof HTMLInputElement)
      )
        navigateMenu(e, menuRef.current);
    };
    const onResize = () => closeMenu();
    const onScroll = (e: Event) => {
      const target = e.target as Node | null;
      if (target && menuRef.current?.contains(target)) return;
      closeMenu();
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    document.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", onResize);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown, true);
      document.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", onResize);
    };
  }, [openMenu]);

  const iconBtn = (
    label: string,
    active: boolean,
    disabled: boolean,
    onClick: (e: React.MouseEvent<HTMLElement>) => void,
    children: React.ReactNode,
    dataAttr?: string,
  ) => (
    <Tooltip title={label}>
      <button
        type="button"

        aria-label={label}
        aria-pressed={active || undefined}
        aria-haspopup={["字体颜色", "单元格填充"].includes(label) ? "menu" : undefined}
        aria-expanded={["字体颜色", "单元格填充"].includes(label) ? active : undefined}
        disabled={disabled}
        onClick={onClick}
        data-sheet-tool={dataAttr}
        className={cn(`${toolbarIcon} ${active ? selectedControl : ""}`)}
      >
        {children}
      </button>
    </Tooltip>
  );

  const labeledBtn = (
    label: string,
    active: boolean,
    disabled: boolean,
    onClick: (e: React.MouseEvent<HTMLElement>) => void,
    children: React.ReactNode,
    dataAttr?: string,
  ) => (
    <button
      type="button"

      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      data-sheet-tool={dataAttr}
      aria-haspopup={["菜单", "插入", "冻结"].includes(label) ? "menu" : undefined}
      aria-expanded={
        label === "菜单"
          ? openMenu?.id === "file"
          : label === "插入"
            ? openMenu?.id === "insert"
            : label === "冻结"
              ? openMenu?.id === "freeze"
              : undefined
      }
      className={cn(`${toolbarAction} ${active ? selectedControl : ""}`)}
    >
      {children}
      <span>{label}</span>
    </button>
  );

  const activeFmtLabel =
    NUM_FORMATS.find((f) => f.id === (activeStyle.numFmt || "general"))?.label.split(" ")[0] ??
    "常规";
  const hasAnyBorders = !!(
    activeStyle.borders &&
    (activeStyle.borders.top ||
      activeStyle.borders.right ||
      activeStyle.borders.bottom ||
      activeStyle.borders.left)
  );

  const renderPortaledMenu = () => {
    if (!openMenu || typeof document === "undefined") return <MenuPortal />;
    const pos = computeClampedMenuPos(openMenu.rect, openMenu.id);
    const baseMenuCls = menuPanel;

    let body: React.ReactNode = null;
    if (openMenu.id === "file") {
      body = (
        <div
          ref={menuRef}
          role="menu"
          data-sheet-toolbar-menu="file"
          style={{ left: pos.left, top: pos.top, width: pos.width }}
          className={`${baseMenuCls} text-[13px]`}
        >
          {canEdit && (
            <button
              type="button"
              role="menuitem"
              disabled={importing}
              onClick={() => {
                closeMenu(true);
                onTriggerImport();
              }}
              className="flex my-0.5 min-h-7 w-full text-xs items-center gap-2.5 rounded-md px-2.5 outline-none hover:bg-ui-hover focus-visible:bg-ui-hover focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ui-ring"
            >
              <FileUp size={14} />
              {"导入 XLSX"}
            </button>
          )}
          {onExport && (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                closeMenu(true);
                onExport();
              }}
              className="flex my-0.5 min-h-7 w-full text-xs items-center gap-2.5 rounded-md px-2.5 outline-none hover:bg-ui-hover focus-visible:bg-ui-hover focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ui-ring"
            >
              <Download size={14} />
              {"导出 XLSX"}
            </button>
          )}
          {onOpenPrint && (
            <button
              type="button"
              role="menuitem"
              data-sheet-print-trigger
              onClick={() => {
                closeMenu(true);
                onOpenPrint();
              }}
              className="flex my-0.5 min-h-7 w-full text-xs items-center gap-2.5 rounded-md px-2.5 outline-none hover:bg-ui-hover focus-visible:bg-ui-hover focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ui-ring"
            >
              <Printer size={14} />
              {"打印 / 导出 PDF"}
            </button>
          )}
          {onDuplicate && (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                closeMenu(true);
                onDuplicate();
              }}
              className="flex my-0.5 min-h-7 w-full text-xs items-center gap-2.5 rounded-md px-2.5 outline-none hover:bg-ui-hover focus-visible:bg-ui-hover focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ui-ring"
            >
              <MoreHorizontal size={14} />
              {"创建副本"}
            </button>
          )}
          <div className="my-1 border-t border-ui-border" />
          <button
            type="button"
            role="menuitem"
            data-sheet-versions-menu-item
            onClick={() => {
              closeMenu(true);
              onTogglePanel("versions");
            }}
            className="flex my-0.5 min-h-7 w-full text-xs items-center gap-2.5 rounded-md px-2.5 outline-none hover:bg-ui-hover focus-visible:bg-ui-hover focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ui-ring"
          >
            <History size={14} />
            {"历史版本"}
          </button>
          {onCollapseToolbar && (
            <button
              type="button"
              role="menuitem"
              className={`${menuItem} md:hidden`}
              onClick={() => {
                closeMenu(true);
                onCollapseToolbar();
              }}
            >
              <ChevronUp size={14} />
              {"收起工具栏"}
            </button>
          )}
        </div>
      );
    } else if (openMenu.id === "insert") {
      body = (
        <div
          ref={menuRef}
          role="menu"
          data-sheet-toolbar-menu="insert"
          style={{ left: pos.left, top: pos.top, width: pos.width }}
          className={`${baseMenuCls} text-[13px]`}
        >
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              closeMenu(true);
              onInsertRowAbove();
            }}
            className="flex my-0.5 min-h-7 w-full text-xs items-center gap-2.5 rounded-md px-2.5 outline-none hover:bg-ui-hover focus-visible:bg-ui-hover focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ui-ring"
          >
            <Rows3 size={14} />
            {"上方插入行"}
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              closeMenu(true);
              onInsertRowBelow();
            }}
            className="flex my-0.5 min-h-7 w-full text-xs items-center gap-2.5 rounded-md px-2.5 outline-none hover:bg-ui-hover focus-visible:bg-ui-hover focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ui-ring"
          >
            <Rows3 size={14} />
            {"下方插入行"}
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              closeMenu(true);
              onInsertColLeft();
            }}
            className="flex my-0.5 min-h-7 w-full text-xs items-center gap-2.5 rounded-md px-2.5 outline-none hover:bg-ui-hover focus-visible:bg-ui-hover focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ui-ring"
          >
            <Columns3 size={14} />
            {"左侧插入列"}
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              closeMenu(true);
              onInsertColRight();
            }}
            className="flex my-0.5 min-h-7 w-full text-xs items-center gap-2.5 rounded-md px-2.5 outline-none hover:bg-ui-hover focus-visible:bg-ui-hover focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ui-ring"
          >
            <Columns3 size={14} />
            {"右侧插入列"}
          </button>
          <div className="my-1 border-t border-ui-border" />
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              closeMenu(true);
              onDeleteRow();
            }}
            className="flex my-0.5 min-h-7 w-full text-xs items-center gap-2 px-3 text-ui-danger hover:bg-ui-danger-soft"
          >
            <Trash2 size={14} />
            {"删除当前行"}
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              closeMenu(true);
              onDeleteCol();
            }}
            className="flex my-0.5 min-h-7 w-full text-xs items-center gap-2 px-3 text-ui-danger hover:bg-ui-danger-soft"
          >
            <Trash2 size={14} />
            {"删除当前列"}
          </button>
        </div>
      );
    } else if (openMenu.id === "font") {
      body = (
        <div
          ref={menuRef}
          role="menu"
          data-sheet-toolbar-menu="font"
          style={{ left: pos.left, top: pos.top, width: pos.width }}
          className={`${baseMenuCls} text-[12px]`}
        >
          <button
            type="button"
            role="menuitemradio"
            aria-checked={!activeStyle.fontFamily}
            onClick={() => {
              closeMenu(true);
              onStylePatch({ fontFamily: "" });
            }}
            className={cn(
              `${menuItem} justify-between ${!activeStyle.fontFamily ? selectedControl : ""}`,
            )}
          >
            {"默认字体"}
            {!activeStyle.fontFamily && <Check size={18} aria-hidden />}
          </button>
          {FONT_FAMILIES.map(({ value: f, label }) => (
            <button
              key={f}
              type="button"
              role="menuitemradio"
              aria-checked={activeStyle.fontFamily === f}
              onClick={() => {
                closeMenu(true);
                onStylePatch({ fontFamily: f });
              }}
              className={cn(
                `${menuItem} justify-between ${activeStyle.fontFamily === f ? selectedControl : ""}`,
              )}
              style={{ fontFamily: f }}
            >
              {label}
              {activeStyle.fontFamily === f && <Check size={18} aria-hidden />}
            </button>
          ))}
        </div>
      );
    } else if (openMenu.id === "size") {
      body = (
        <div
          ref={menuRef}
          role="menu"
          data-sheet-toolbar-menu="size"
          style={{ left: pos.left, top: pos.top, width: pos.width }}
          className={`${baseMenuCls} text-[12px]`}
        >
          {FONT_SIZES.map((sz) => (
            <button
              key={sz}
              type="button"
              role="menuitemradio"
              aria-checked={(activeStyle.fontSize || 12) === sz}
              onClick={() => {
                closeMenu(true);
                onStylePatch({ fontSize: sz });
              }}
              className={cn(
                `${menuItem} justify-between ${(activeStyle.fontSize || 12) === sz ? selectedControl : ""}`,
              )}
            >
              {sz}
              {(activeStyle.fontSize || 12) === sz && <Check size={18} aria-hidden />}
            </button>
          ))}
        </div>
      );
    } else if (openMenu.id === "border") {
      body = (
        <div
          ref={menuRef}
          role="menu"
          aria-label={"边框样式"}
          data-sheet-toolbar-menu="border"
          style={{ left: pos.left, top: pos.top, width: pos.width }}
          className={`${baseMenuCls} p-1.5 text-[12px]`}
        >
          <div className="space-y-0.5">
            {BORDER_PRESETS.map((item) => (
              <button
                key={item.id}
                type="button"
                role="menuitem"
                data-sheet-border-preset={item.id}
                onClick={() => {
                  closeMenu(true);
                  if (onApplyBorderPreset) {
                    onApplyBorderPreset(item.id, borderColor);
                  } else if (onToggleBorder) {
                    onToggleBorder();
                  }
                }}
                className="flex my-0.5 min-h-7 w-full text-xs items-center gap-2.5 rounded-md px-2.5 text-left text-ui-text hover:bg-ui-hover"
              >
                <BorderPresetIcon preset={item.id} />
                <span>{item.label}</span>
              </button>
            ))}
          </div>
          <div className="mt-1.5 flex items-center justify-between border-t border-ui-border px-2 pt-2 pb-0.5">
            <span className="text-xs text-ui-muted">{"边框颜色"}</span>
            <div className="flex items-center gap-1">
              {BORDER_COLORS.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  aria-label={hex}
                  onClick={() => setBorderColor(hex)}
                  className={`size-4 rounded-full border transition-transform ${
                    borderColor === hex
                      ? "scale-110 border-ui-accent ring-2 ring-ui-accent/30"
                      : "border-ui-border"
                  }`}
                  style={{ backgroundColor: hex }}
                />
              ))}
            </div>
          </div>
        </div>
      );
    } else if (openMenu.id === "color" || openMenu.id === "bg") {
      const isFont = openMenu.id === "color";
      body = (
        <div
          ref={menuRef}
          role="dialog"
          aria-label={isFont ? "字体颜色" : "单元格填充"}
          data-sheet-toolbar-menu={openMenu.id}
          style={{ left: pos.left, top: pos.top, width: pos.width }}
          className={menuPanel}
        >
          <ColorPalette
            mode={isFont ? "font" : "fill"}
            value={(isFont ? activeStyle.color : activeStyle.bg) || ""}
            onChange={(hex) => {
              closeMenu(true);
              onStylePatch(isFont ? { color: hex } : { bg: hex });
            }}
          />
        </div>
      );
    } else if (openMenu.id === "numfmt") {
      body = (
        <div
          ref={menuRef}
          role="menu"
          data-sheet-toolbar-menu="numfmt"
          style={{ left: pos.left, top: pos.top, width: pos.width }}
          className={`${baseMenuCls} text-[12px]`}
        >
          {NUM_FORMATS.map((fmt) => (
            <button
              key={fmt.id}
              type="button"
              role="menuitemradio"
              aria-checked={(activeStyle.numFmt || "general") === fmt.id}
              onClick={() => {
                closeMenu(true);
                onStylePatch({ numFmt: fmt.id });
              }}
              className={cn(
                `${menuItem} justify-between ${(activeStyle.numFmt || "general") === fmt.id ? selectedControl : ""}`,
              )}
            >
              {fmt.label}
              {(activeStyle.numFmt || "general") === fmt.id && <Check size={18} aria-hidden />}
            </button>
          ))}
        </div>
      );
    } else if (openMenu.id === "freeze") {
      body = (
        <div
          ref={menuRef}
          role="menu"
          data-sheet-toolbar-menu="freeze"
          style={{ left: pos.left, top: pos.top, width: pos.width }}
          className={`${baseMenuCls} text-[12px]`}
        >
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              closeMenu(true);
              onFreezeRows(1, 0);
            }}
            className="flex my-0.5 min-h-7 w-full text-xs items-center rounded-md px-2.5 text-left outline-none hover:bg-ui-hover focus-visible:bg-ui-hover focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ui-ring"
          >
            {"冻结首行"}
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              closeMenu(true);
              onFreezeRows(0, 1);
            }}
            className="flex my-0.5 min-h-7 w-full text-xs items-center rounded-md px-2.5 text-left outline-none hover:bg-ui-hover focus-visible:bg-ui-hover focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ui-ring"
          >
            {"冻结首列"}
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              closeMenu(true);
              onFreezeRows(1, 1);
            }}
            className="flex my-0.5 min-h-7 w-full text-xs items-center rounded-md px-2.5 text-left outline-none hover:bg-ui-hover focus-visible:bg-ui-hover focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ui-ring"
          >
            {"同时冻结首行首列"}
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              closeMenu(true);
              onFreezeRows(0, 0);
            }}
            className="flex my-0.5 min-h-7 w-full text-xs items-center rounded-md px-2.5 text-left outline-none hover:bg-ui-hover focus-visible:bg-ui-hover focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ui-ring"
          >
            {"取消冻结"}
          </button>
        </div>
      );
    }

    return <MenuPortal>{body}</MenuPortal>;
  };

  return (
    <div
      ref={rootRef}
      role="toolbar"
      aria-label={"表格工具栏"}
      onKeyDown={(event) => {
        if (event.key === "ArrowDown" && !openMenu) {
          const button = (event.target as HTMLElement).closest<HTMLButtonElement>(
            'button[aria-haspopup="menu"]',
          );
          if (button) {
            event.preventDefault();
            event.stopPropagation();
            button.click();
          }
        }
      }}
      className="relative flex h-[68px] min-w-0 shrink-0 items-center gap-1 overflow-x-auto overflow-y-hidden whitespace-nowrap border-b border-ui-border bg-ui-panel px-3 py-0.5"
      data-sheet-toolbar
    >
      <div className="relative shrink-0">
        {labeledBtn(
          "菜单",
          openMenu?.id === "file",
          false,
          (e) => toggleMenu("file", e),
          <Menu size={18} />,
        )}
      </div>

      {labeledBtn("撤销", false, !canEdit || !canUndo, onUndo, <Undo2 size={18} />, "undo")}
      {labeledBtn("重做", false, !canEdit || !canRedo, onRedo, <Redo2 size={18} />, "redo")}
      {labeledBtn(
        "格式刷",
        formatBrushActive,
        !canEdit,
        onToggleFormatBrush,
        <Brush size={18} />,
        "format-brush",
      )}
      {labeledBtn("清除格式", false, !canEdit, onClearFormat, <Eraser size={18} />, "clear-format")}

      <div className="relative shrink-0">
        {labeledBtn(
          "插入",
          openMenu?.id === "insert",
          !canEdit,
          (e) => toggleMenu("insert", e),
          <Plus size={18} />,
        )}
      </div>

      <span aria-hidden="true" className="mx-2 h-7 w-px shrink-0 self-center bg-ui-border/70" />

      <div className="folio-format-tools flex shrink-0 flex-col gap-0.5 px-0.5">
        <div className="flex h-7 items-center gap-1 text-[12px] text-ui-muted">
          <div className="relative">
            <button
              type="button"
              aria-label={"字体"}
              aria-haspopup="menu"
              aria-expanded={openMenu?.id === "font"}
              disabled={!canEdit}
              onClick={(e) => toggleMenu("font", e)}
              className={cn(
                `flex h-7 w-[104px] items-center justify-between gap-1 rounded px-1.5 text-[12px] text-ui-muted enabled:hover:bg-ui-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ui-ring disabled:cursor-not-allowed disabled:opacity-40 ${openMenu?.id === "font" ? "bg-ui-accent-soft text-ui-accent-strong" : ""}`,
              )}
            >
              <span className="truncate">
                {FONT_FAMILIES.find((font) => font.value === activeStyle.fontFamily)?.label ||
                  activeStyle.fontFamily ||
                  "默认字体"}
              </span>
              <ChevronDown size={12} className="shrink-0 text-ui-muted" />
            </button>
          </div>
          <div className="relative">
            <button
              type="button"
              aria-label={"字号"}
              aria-haspopup="menu"
              aria-expanded={openMenu?.id === "size"}
              disabled={!canEdit}
              onClick={(e) => toggleMenu("size", e)}
              className={cn(
                `flex h-7 w-12 items-center justify-between gap-1 rounded px-1.5 text-[12px] text-ui-muted enabled:hover:bg-ui-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ui-ring disabled:cursor-not-allowed disabled:opacity-40 ${openMenu?.id === "size" ? "bg-ui-accent-soft text-ui-accent-strong" : ""}`,
              )}
            >
              <span>{activeStyle.fontSize || 12}</span>
              <ChevronDown size={12} className="shrink-0 text-ui-muted" />
            </button>
          </div>
          <Tooltip title={"边框"}>
            <button
              type="button"

              aria-label={"边框"}
              aria-expanded={openMenu?.id === "border"}
              aria-haspopup="menu"
              disabled={!canEdit}
              data-sheet-tool="borders"
              onClick={(e) => toggleMenu("border", e)}
              className={cn(
                `inline-flex h-7 items-center gap-0.5 rounded px-1.5 text-ui-muted transition-colors enabled:hover:bg-ui-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ui-ring disabled:cursor-not-allowed disabled:opacity-40 ${
                  hasAnyBorders || openMenu?.id === "border"
                    ? "bg-ui-accent-soft text-ui-accent-strong"
                    : ""
                }`,
              )}
            >
              <Table2 size={18} />
              <ChevronDown size={12} className="text-ui-muted" />
            </button>
          </Tooltip>
        </div>
        <div data-sheet-format-row className="flex h-7 items-center gap-0.5">
          {iconBtn(
            "粗体",
            !!activeStyle.bold,
            !canEdit,
            () => onStylePatch({ bold: !activeStyle.bold }),
            <Bold size={16} />,
            "bold",
          )}
          {iconBtn(
            "斜体",
            !!activeStyle.italic,
            !canEdit,
            () => onStylePatch({ italic: !activeStyle.italic }),
            <Italic size={16} />,
            "italic",
          )}
          {iconBtn(
            "下划线",
            !!activeStyle.underline,
            !canEdit,
            () => onStylePatch({ underline: !activeStyle.underline }),
            <Underline size={16} viewBox="1 1 22 22" />,
            "underline",
          )}
          {iconBtn(
            "删除线",
            !!activeStyle.strike,
            !canEdit,
            () => onStylePatch({ strike: !activeStyle.strike }),
            <Strikethrough size={16} viewBox="1 1 22 22" />,
            "strike",
          )}
          <span aria-hidden="true" className="mx-0.5 h-3.5 w-px shrink-0 bg-ui-border" />
          <div className="relative ml-1">
            {iconBtn(
              "字体颜色",
              openMenu?.id === "color",
              !canEdit,
              (e) => toggleMenu("color", e),
              <ColorToolIcon kind="text" color={activeStyle.color} />,
              "font-color",
            )}
            <ColorToolIndicator kind="text" color={activeStyle.color} />
          </div>
          <div className="relative ml-1">
            {iconBtn(
              "单元格填充",
              openMenu?.id === "bg",
              !canEdit,
              (e) => toggleMenu("bg", e),
              <ColorToolIcon kind="fill" color={activeStyle.bg} />,
              "fill-color",
            )}
            <ColorToolIndicator kind="fill" color={activeStyle.bg} />
          </div>
        </div>
      </div>

      <span aria-hidden="true" className="mx-2 h-7 w-px shrink-0 self-center bg-ui-border/70" />

      <div className="folio-format-tools flex shrink-0 flex-col gap-0.5">
        <div className="flex items-center gap-0.5">
          {iconBtn(
            "左对齐",
            activeStyle.align === "left",
            !canEdit,
            () => onStylePatch({ align: activeStyle.align === "left" ? "" : "left" }),
            <AlignLeft size={18} />,
            "align-left",
          )}
          {iconBtn(
            "水平居中",
            activeStyle.align === "center",
            !canEdit,
            () => onStylePatch({ align: activeStyle.align === "center" ? "" : "center" }),
            <AlignCenter size={18} />,
            "align-center",
          )}
          {iconBtn(
            "右对齐",
            activeStyle.align === "right",
            !canEdit,
            () => onStylePatch({ align: activeStyle.align === "right" ? "" : "right" }),
            <AlignRight size={18} />,
            "align-right",
          )}
          {iconBtn(
            "自动换行",
            !!activeStyle.wrap,
            !canEdit,
            () => onStylePatch({ wrap: !activeStyle.wrap }),
            <WrapText size={18} />,
            "wrap",
          )}
        </div>
        <button
          type="button"
          disabled={!canEdit}
          onClick={onToggleMerge}
          data-sheet-tool="merge"
          aria-pressed={isMerged}
          className={cn(
            `flex h-7 items-center gap-1.5 rounded px-1.5 text-xs outline-none enabled:hover:bg-ui-hover focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ui-ring disabled:opacity-45 ${isMerged ? "bg-ui-accent-soft text-ui-accent-strong" : "text-ui-muted"}`,
          )}
        >
          <Merge size={16} />
          <span>{isMerged ? "取消合并" : "合并单元格"}</span>
        </button>
      </div>

      <span aria-hidden="true" className="mx-2 h-7 w-px shrink-0 self-center bg-ui-border/70" />

      <div className="relative flex shrink-0 flex-col gap-0.5">
        <button
          type="button"
          disabled={!canEdit}
          aria-expanded={openMenu?.id === "numfmt"}
          data-sheet-tool="numfmt"
          aria-haspopup="menu"
          aria-label={"数字格式"}
          onClick={(e) => toggleMenu("numfmt", e)}
          className={cn(
            `flex h-7 shrink-0 items-center justify-between gap-2 rounded px-1.5 text-[12px] text-ui-muted enabled:hover:bg-ui-hover disabled:opacity-45 ${openMenu?.id === "numfmt" ? "bg-ui-accent-soft text-ui-accent-strong" : ""}`,
          )}
        >
          <span>{activeFmtLabel}</span>
          <ChevronDown size={12} className="text-ui-muted" />
        </button>
        <div className="flex items-center gap-0.5">
          {iconBtn(
            "¥ 货币",
            activeStyle.numFmt === "currency",
            !canEdit,
            () =>
              onStylePatch({ numFmt: activeStyle.numFmt === "currency" ? "general" : "currency" }),
            <span className="text-[12px] font-medium leading-none">¥</span>,
            "fmt-currency",
          )}
          {iconBtn(
            "% 百分比",
            activeStyle.numFmt === "percent",
            !canEdit,
            () =>
              onStylePatch({ numFmt: activeStyle.numFmt === "percent" ? "general" : "percent" }),
            <span className="text-[12px] font-medium leading-none">%</span>,
            "fmt-percent",
          )}
          {iconBtn(
            "0.00 小数",
            activeStyle.numFmt === "decimal2",
            !canEdit,
            () =>
              onStylePatch({ numFmt: activeStyle.numFmt === "decimal2" ? "general" : "decimal2" }),
            <span className="text-xs font-medium leading-none">.00</span>,
            "fmt-decimal2",
          )}
          {iconBtn(
            "0.0 小数",
            activeStyle.numFmt === "decimal1",
            !canEdit,
            () =>
              onStylePatch({ numFmt: activeStyle.numFmt === "decimal1" ? "general" : "decimal1" }),
            <span className="text-xs font-medium leading-none">.0</span>,
            "fmt-decimal1",
          )}
        </div>
      </div>

      <span aria-hidden="true" className="mx-2 h-7 w-px shrink-0 self-center bg-ui-border/70" />

      <div className="relative shrink-0">
        {labeledBtn(
          "冻结",
          frozenRows > 0 || frozenCols > 0 || openMenu?.id === "freeze",
          !canEdit,
          (e) => toggleMenu("freeze", e),
          <PanelTop size={18} />,
          "freeze",
        )}
      </div>

      {labeledBtn("筛选", filterEnabled, !canEdit, onToggleFilter, <Filter size={18} />, "filter")}
      {labeledBtn(
        "升序",
        false,
        !canEdit,
        () => onSortCol(true),
        <ArrowUpAZ size={18} />,
        "sort-asc",
      )}
      {labeledBtn(
        "降序",
        false,
        !canEdit,
        () => onSortCol(false),
        <ArrowDownAZ size={18} />,
        "sort-desc",
      )}
      {labeledBtn("查找替换", false, false, onOpenFind, <Search size={18} />, "find-replace")}

      <span aria-hidden="true" className="mx-2 h-7 w-px shrink-0 self-center bg-ui-border/70" />

      {labeledBtn(
        "图表",
        activePanel === "charts",
        false,
        () => onTogglePanel("charts"),
        <BarChart3 size={18} />,
        "charts",
      )}
      {labeledBtn(
        "透视表",
        activePanel === "pivot",
        false,
        () => onTogglePanel("pivot"),
        <TableProperties size={18} />,
        "pivot",
      )}
      {onOpenSparkline && (
        <button
          type="button"

          aria-label={"迷你图"}
          aria-expanded={!!sparklineOpen}
          disabled={!canEdit}
          data-sheet-sparkline-btn
          data-sheet-tool="sparkline"
          onClick={(e) => {
            closeMenu(true);
            const r = e.currentTarget.getBoundingClientRect();
            onOpenSparkline({ left: r.left, top: r.top, bottom: r.bottom, right: r.right });
          }}
          className={cn(
            `flex h-[50px] min-w-11 shrink-0 flex-col items-center justify-center gap-1 rounded-md px-2 text-xs text-ui-muted enabled:hover:bg-ui-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ui-ring disabled:cursor-not-allowed disabled:opacity-40 ${sparklineOpen ? "bg-ui-accent-soft text-ui-accent-strong" : ""}`,
          )}
        >
          <Activity size={18} />
          <span>{"迷你图"}</span>
        </button>
      )}
      {onOpenCellImage && (
        <button
          type="button"

          aria-label={"插入单元格图片"}
          aria-expanded={!!cellImageOpen}
          disabled={!canEdit}
          data-sheet-cell-image-btn
          data-sheet-tool="cell-image"
          onClick={(e) => {
            closeMenu(true);
            const r = e.currentTarget.getBoundingClientRect();
            onOpenCellImage({ left: r.left, top: r.top, bottom: r.bottom, right: r.right });
          }}
          className={cn(
            `flex h-[50px] min-w-11 shrink-0 flex-col items-center justify-center gap-1 rounded-md px-2 text-xs text-ui-muted enabled:hover:bg-ui-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ui-ring disabled:cursor-not-allowed disabled:opacity-40 ${cellImageOpen ? "bg-ui-accent-soft text-ui-accent-strong" : ""}`,
          )}
        >
          <ImageIcon size={18} />
          <span>{"单元格图片"}</span>
        </button>
      )}
      {(onToggleGroupRows || onToggleGroupCols) && (
        <div className="flex shrink-0 flex-col gap-0.5 px-0.5">
          {onToggleGroupRows && (
            <button
              type="button"

              aria-label={hasRowGroupInSelection ? "取消行分组" : "行分组"}
              disabled={!canEdit}
              data-sheet-group-rows-btn
              data-sheet-tool="group-rows"
              onClick={onToggleGroupRows}
              className={cn(
                `flex h-5 items-center gap-1 rounded px-1.5 text-xs enabled:hover:bg-ui-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ui-ring disabled:cursor-not-allowed disabled:opacity-40 ${hasRowGroupInSelection ? "bg-ui-accent-soft text-ui-accent-strong" : "text-ui-muted"}`,
              )}
            >
              <FoldVertical size={12} />
              <span>{hasRowGroupInSelection ? "取消行分组" : "行分组"}</span>
            </button>
          )}
          {onToggleGroupCols && (
            <button
              type="button"

              aria-label={hasColGroupInSelection ? "取消列分组" : "列分组"}
              disabled={!canEdit}
              data-sheet-group-cols-btn
              data-sheet-tool="group-cols"
              onClick={onToggleGroupCols}
              className={cn(
                `flex h-5 items-center gap-1 rounded px-1.5 text-xs enabled:hover:bg-ui-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ui-ring disabled:cursor-not-allowed disabled:opacity-40 ${hasColGroupInSelection ? "bg-ui-accent-soft text-ui-accent-strong" : "text-ui-muted"}`,
              )}
            >
              <FoldHorizontal size={12} />
              <span>{hasColGroupInSelection ? "取消列分组" : "列分组"}</span>
            </button>
          )}
        </div>
      )}
      {labeledBtn(
        "数据验证",
        activePanel === "validation",
        false,
        () => onTogglePanel("validation"),
        <ListChecks size={18} />,
        "validation",
      )}
      {labeledBtn(
        "条件格式",
        activePanel === "condfmt",
        false,
        () => onTogglePanel("condfmt"),
        <Sparkles size={18} />,
        "cond-fmt",
      )}
      {labeledBtn(
        "保护区域",
        activePanel === "protect",
        false,
        () => onTogglePanel("protect"),
        <Lock size={18} />,
        "protect",
      )}
      {labeledBtn(
        "名称管理器",
        activePanel === "names",
        false,
        () => onTogglePanel("names"),
        <Tag size={18} />,
        "names",
      )}
      {labeledBtn(
        "评论",
        activePanel === "comments",
        false,
        () => onTogglePanel("comments"),
        <span className="relative inline-flex">
          <MessageSquare size={18} />
          {unresolvedCommentCount > 0 && (
            <span
              data-sheet-comment-count
              className="absolute -right-2.5 -top-1.5 flex h-3.5 min-w-3.5 items-center justify-center rounded-full bg-ui-accent px-1 text-xs font-semibold leading-none text-white"
            >
              {unresolvedCommentCount > 99 ? "99+" : unresolvedCommentCount}
            </span>
          )}
        </span>,
        "comments",
      )}
      {onCollapseToolbar && (
        <Tooltip title={"收起工具栏"}>
          <button
            type="button"

            aria-label={"收起工具栏"}
            onClick={onCollapseToolbar}
            className={`${compactUtilityIcon} sticky right-0 z-10 ml-auto hidden md:grid`}
            aria-expanded={true}
          >
            <ChevronUp size={14} />
          </button>
        </Tooltip>
      )}
      {renderPortaledMenu()}
    </div>
  );
}

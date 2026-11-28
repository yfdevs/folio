import { PanelIconButton } from "../../components/ui/panel-icon-button";
import { Select } from "../../components/select";
import { SheetDropdownDialog } from "./sheet-dropdown-dialog";
import { SheetCellComponent } from "./sheet-cell-component";
import { dropdownColor, dropdownValues, replaceValidationRange } from "./sheet-dropdown-model";
import { SheetAxisMenu, autoAxisSize, type AxisMenuTarget, type AxisMenuAction } from "./sheet-axis-menu";
import { navigateMenu } from "../../components/ui/menu-keyboard";
import { SheetVirtualRows } from "./sheet-virtual-rows";
import { SheetPanelDrawer } from "./sheet-panel-drawer";
import { DialogBackdrop } from "../../components/ui/dialog-motion";
import { MenuPresence } from "../../components/ui/menu-motion";
import { DialogPresence, DialogSurface } from "../../components/ui/dialog-motion";
import { inputControl, primaryButton, formButton, menuItem } from "../../components/ui/control-styles";
import { SheetFunctionMenu } from "./sheet-function-menu";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { MenuPortal } from "../../components/ui/menu-motion";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { SheetDefinedName } from "@zseven-w/sheet-sdk/types";
import {
  ApiError,
  docsApi,
  driveApi,
  extrasApi,
  sheetsApi,
  type DocMeta,
  type Me,
  type SheetBorders,
  type SheetCell,
  type SheetCellConflict,
  type SheetCellRevision,
  type SheetCellStyle,
  type SheetCellWrite,
  type SheetChart,
  type SheetColumnFilter,
  type SheetComment,
  type SheetConditionalFormat,
  type SheetDataValidation,
  type SheetMerge,
  type SheetOutlineGroup,
  type SheetPivotTable,
  type SheetProtectedRange,
  type SheetSnapshot,
  type SheetSparkline,
  type SheetStylePatch,
  type SheetWorksheet,
} from "../../lib/api";
import { go } from "../../lib/route";

import { colorFor } from "../../lib/presence";
import { Avatar } from "../../components/brand";
import { ShareDialog } from "../../components/share-dialog";
import { DocumentWatermark } from "../../components/document-watermark";
import { SheetColorIcon } from "../../components/folio-icons";
import { ask, askText } from "../../components/ui/ask";
import { ResourceTypeNotice } from "../resource-type-notice";
import { ResourceReferencesButton } from "../resource-references-button";
import { canCopyContent, canDownloadDocument } from "../document-copy";
import { Plus, Minus, Check, ChevronDown, ChevronRight, Clock, Columns3, Eraser, Filter, History, Home, Lock, MessageSquare, SheetMore, Pin, Printer, Rows3, Search, Share2, Tag, X } from "../../components/icons";
import { FenwickVirtualizer } from "@zseven-w/render-gpu";
import { columnName, pointKey, selected, selectionBounds, sheetAddress, type SheetPoint, type SheetSelection } from "@zseven-w/sheet-sdk/grid";
import { isSafeSheetImageUrl } from "@zseven-w/sheet-sdk/formula-functions";
import { formatTSV, parseTSV } from "@zseven-w/sheet-sdk/tsv";
import {
  buildMergeLookup,
  buildWorksheetGridMap,
  calculateWorkbook,
  computeSortedRowWrites,
  extractFormulaReferences,
  formatCellDisplay,
  formatSelectionAddress,
  getVisibleRowIndices,
  normalizePointForMerge,
  parseRangeInput,
  translateWorkbookFormula,
  type EvaluatedSheetMap,
} from "./workbook-engine";
import { exportWorkbookToXlsx, parseXlsxForWorkbook } from "./workbook-xlsx";
import { formatSheetRefPrefix, SHEET_STARTER_TEMPLATES, type SheetStarterTemplate } from "./workbook-templates";
import { SheetTabsBar, SheetToolbar, type SheetBorderPreset } from "./sheet-toolbar";
import { SheetSidePanel, type SheetPanelMode } from "./sheet-panels";
import { computePivotTable, pivotResultToCellMatrix } from "./sheet-analytics";
import { SheetChartOverlay } from "./sheet-chart-overlay";
import { SheetGpuGridLayer } from "./sheet-gpu-layer";
import { extractSparklineValues, SheetSparklinePopover, SheetSparklineSvg } from "./sheet-sparkline";
import {
  addOutlineGroup,
  getOutlineGroupsAtAnchor,
  getOutlineHiddenIndices,
  hasOutlineGroupInRange,
  isIndexInExpandedOutlineGroup,
  removeOutlineGroupsInRange,
  toggleOutlineGroupCollapsed,
} from "./sheet-outline";
import { SheetCellImagePopover, SheetCellImagePreviewModal } from "./sheet-cell-image";
import { extractSheetAiContext, SheetAiPopover } from "./sheet-ai-popover";
import { buildSelectionStatsIndex, indexedSelectionStats } from "./selection-stats-index";
import { SheetSelectionStatsBar } from "./sheet-selection-stats-bar";
import {
  computeVisualCondFormatBounds,
  evaluateSheetConditionalFormat,
  evaluateSheetValidation,
  evaluateSheetVisualCondFormat,
  findSheetDropdown,
  isSheetCellProtected,
} from "./sheet-rules";
import { applyFormulaCompletion, inspectFormulaCaret } from "./sheet-formula-autocomplete";
import { SheetFormulaBarAutocomplete, type FormulaPopoverAnchorRect } from "./sheet-formula-bar-autocomplete";
import {
  buildNextColumnFilterConfig,
  collectColumnFilterOptions,
  isColumnFilterActive,
  SheetColumnFilterPopover,
  type SheetColumnFilterAnchor,
} from "./sheet-column-filter";
import {
  applyRemoteCellDelta,
  buildConflictResolutionWrite,
  remoteCollaboratorBounds,
  toSheetStylePatch,
  type PendingMergeConflict,
  type RemoteCollaborator,
} from "./sheet-collab";
import { SheetConflictBar } from "./sheet-conflict-bar";
import { sheetHistoryApi, type SheetDefinedNameRecord } from "../../lib/sheet-history-api";
import { definedNameRecordsToSdk, parseDefinedNameTarget, sdkDefinedNamesToRecords } from "./sheet-history-panel";
import { SheetPrintDialog } from "./sheet-print-dialog";
import {
  deleteSheetOfflineCells,
  loadSheetOfflineCells,
  queueSheetOfflineCells,
  type QueueSheetOfflineCellInput,
  type SheetOfflineDelta,
} from "../../lib/offline-collab";
import { getOfflineSnapshot } from "../../lib/offline-db";
import { flushOfflineQueue, subscribeOfflineState } from "../../lib/offline-sync";

function isOfflineOrNetworkError(err: unknown): boolean {
  if (typeof navigator !== "undefined" && navigator.onLine === false) return true;
  if (err instanceof ApiError) return false;
  if (err instanceof TypeError) return true;
  return /Failed to fetch|NetworkError|Load failed|fetch failed|ERR_INTERNET_DISCONNECTED/i.test(String(err));
}

function applyStylePatchLocally(base: SheetCellStyle | undefined, patch: SheetStylePatch): SheetCellStyle {
  const next: Record<string, unknown> = { ...(base ?? {}) };
  for (const [key, value] of Object.entries(patch)) {
    if (value === null) delete next[key];
    else if (value !== undefined) next[key] = value;
  }
  return next as SheetCellStyle;
}

function overlaySheetOfflineDelta(snapshot: SheetSnapshot, delta: SheetOfflineDelta): SheetSnapshot {
  if (!delta.edits.length) return snapshot;
  let changed = false;
  const nextSheets = snapshot.sheets.map((ws) => {
    const wsEdits = delta.edits.filter((e) => (e.worksheetId ?? delta.worksheetId) === ws.id);
    if (wsEdits.length === 0) return ws;
    const byKey = new Map<string, SheetCell>();
    for (const c of ws.cells) byKey.set(`${c.rowId}:${c.columnId}`, c);
    let wsChanged = false;
    for (const edit of wsEdits) {
      const rowId = edit.rowId ?? ws.rows[edit.row]?.id;
      const columnId = edit.columnId ?? ws.columns[edit.col]?.id;
      if (!rowId || !columnId) continue;
      const key = `${rowId}:${columnId}`;
      const prev = byKey.get(key);
      if (prev && prev.raw === edit.raw) continue;
      byKey.set(key, {
        rowId,
        columnId,
        raw: edit.raw,
        style: prev?.style ?? {},
        revision: prev?.revision ?? edit.expectedRevision ?? delta.baseRevision ?? 0,
      });
      wsChanged = true;
    }
    if (!wsChanged) return ws;
    changed = true;
    return { ...ws, cells: [...byKey.values()] };
  });
  return changed ? { ...snapshot, sheets: nextSheets } : snapshot;
}

const EMPTY_DEFINED_NAMES: SheetDefinedName[] = [];

const DEFAULT_COL_WIDTH = 105;
const DEFAULT_ROW_HEIGHT = 27;
const ROW_HEADER_WIDTH = 64;
const COL_HEADER_HEIGHT = 24;
const formulaTextLayout = "whitespace-pre-wrap [overflow-wrap:break-word] pt-2 pr-3 leading-4 sm:pt-1.5";
const VIRTUALIZE_ROW_THRESHOLD = 80;
const VIRTUAL_ROW_OVERSCAN = 10;

export interface SheetVirtualRowWindow {
  frozen: number[];
  virtual: number[];
  topSpacer: number;
  bottomSpacer: number;
  virtualized: boolean;
}

export function buildSheetRowFenwick(scrollableRows: readonly number[], rowHeights: readonly number[]): FenwickVirtualizer {
  const fenwick = new FenwickVirtualizer(scrollableRows.length, DEFAULT_ROW_HEIGHT);
  for (let i = 0; i < scrollableRows.length; i++) {
    const h = rowHeights[scrollableRows[i]] ?? DEFAULT_ROW_HEIGHT;
    if (h !== DEFAULT_ROW_HEIGHT) fenwick.setSize(i, h);
  }
  return fenwick;
}

export function computeSheetVirtualWindow(
  visibleRows: readonly number[],
  rowHeights: readonly number[],
  frozenRows: number,
  scrollTop: number,
  viewportHeight: number,
  overscan = VIRTUAL_ROW_OVERSCAN,
  fenwick?: FenwickVirtualizer,
): SheetVirtualRowWindow {
  const frozen: number[] = [];
  const scrollable: number[] = [];
  let frozenHeight = COL_HEADER_HEIGHT;
  for (const rowIdx of visibleRows) {
    if (rowIdx < frozenRows) {
      frozen.push(rowIdx);
      frozenHeight += rowHeights[rowIdx] ?? DEFAULT_ROW_HEIGHT;
    } else {
      scrollable.push(rowIdx);
    }
  }
  if (viewportHeight <= 0 || scrollable.length <= VIRTUALIZE_ROW_THRESHOLD) {
    return { frozen, virtual: scrollable, topSpacer: 0, bottomSpacer: 0, virtualized: false };
  }
  const tree = fenwick ?? buildSheetRowFenwick(scrollable, rowHeights);
  const effectiveViewport = Math.max(200, viewportHeight - frozenHeight);
  const range = tree.visibleRange(Math.max(0, scrollTop), effectiveViewport, overscan);
  const virtual = range.end >= range.start ? scrollable.slice(range.start, range.end + 1) : [];
  return {
    frozen,
    virtual,
    topSpacer: range.startOffset,
    bottomSpacer: Math.max(0, range.totalSize - range.endOffset),
    virtualized: true,
  };
}

type EditingState = {
  sheetId: number;
  point: SheetPoint;
  value: string;
  source: "cell" | "formula";
  baseRevision: number;
  originalValue: string;
};

type UndoEntry = {
  worksheetId: number;
  forward: { rowId: number; columnId: number; raw?: string; style?: SheetCellStyle }[];
  backward: { rowId: number; columnId: number; raw?: string; style?: SheetCellStyle }[];
};

function makeMutationId(): string {
  const bytes = new Uint8Array(16);
  if (typeof globalThis.crypto?.getRandomValues === "function") {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function sameRect(a: { top: number; left: number; bottom: number; right: number }, b: { top: number; left: number; bottom: number; right: number }): boolean {
  return a.top === b.top && a.left === b.left && a.bottom === b.bottom && a.right === b.right;
}

function splitFormulaSegments(
  formula: string,
  refs: readonly { text: string; color: string }[],
): Array<{ text: string; color: string | null }> {
  if (!formula.startsWith("=") || refs.length === 0) return [{ text: formula, color: null }];
  const lower = formula.toLowerCase();
  const out: Array<{ text: string; color: string | null }> = [];
  let cursor = 0;
  for (const ref of refs) {
    if (!ref.text) continue;
    const idx = lower.indexOf(ref.text.toLowerCase(), cursor);
    if (idx < 0) continue;
    if (idx > cursor) out.push({ text: formula.slice(cursor, idx), color: null });
    out.push({ text: formula.slice(idx, idx + ref.text.length), color: ref.color });
    cursor = idx + ref.text.length;
  }
  if (cursor < formula.length) out.push({ text: formula.slice(cursor), color: null });
  return out.length > 0 ? out : [{ text: formula, color: null }];
}

export function SheetPage({ sheetId, me, onGlobalSearch, onEditName }: { sheetId: number; me: Me; onGlobalSearch?: () => void; onEditName?: () => void }) {
  
  const qc = useQueryClient();
  const userId = me.user.id;
  const metaQueryKey = useMemo(() => ["doc", sheetId, userId], [sheetId, userId]);
  const workbookQueryKey = useMemo(() => ["sheet", sheetId, userId], [sheetId, userId]);
  const commentsQueryKey = useMemo(() => ["sheet-comments", sheetId, userId], [sheetId, userId]);
  const definedNamesQueryKey = useMemo(() => ["sheet-defined-names", sheetId, userId] as const, [sheetId, userId]);

  const meta = useQuery({
    queryKey: metaQueryKey,
    queryFn: async () => {
      if (typeof navigator !== "undefined" && navigator.onLine === false) {
        const existing = qc.getQueryData<DocMeta>(metaQueryKey);
        if (existing) return existing;
        const cached = await getOfflineSnapshot(`doc:${sheetId}`);
        const data = cached?.data as DocMeta | undefined;
        if (data && data.id === sheetId) return data;
      }
      try {
        return await docsApi.getForAccount(sheetId, userId);
      } catch (err) {
        if (isOfflineOrNetworkError(err)) {
          const existing = qc.getQueryData<DocMeta>(metaQueryKey);
          if (existing) return existing;
          const cached = await getOfflineSnapshot(`doc:${sheetId}`);
          const data = cached?.data as DocMeta | undefined;
          if (data && data.id === sheetId) return data;
        }
        throw err;
      }
    },
    retry: false,
    refetchInterval: 15000,
    refetchIntervalInBackground: false,
  });

  const isSheetKind = meta.data?.kind === "sheet";
  const ancestors = useQuery({
    queryKey: ["sheet-ancestors", sheetId, userId],
    queryFn: () => extrasApi.ancestors(sheetId),
    enabled: !!isSheetKind && !meta.isError,
    retry: false,
  });
  const pins = useQuery({
    queryKey: ["home-pins", userId],
    queryFn: () => extrasApi.pinsForAccount(userId),
    enabled: !!isSheetKind && !meta.isError,
    retry: false,
  });
  const workbook = useQuery({
    queryKey: workbookQueryKey,
    queryFn: async () => {
      if (typeof navigator !== "undefined" && navigator.onLine === false) {
        const existing = qc.getQueryData<SheetSnapshot>(workbookQueryKey);
        if (existing) return existing;
        const cached = await getOfflineSnapshot(`sheet:${sheetId}`);
        const data = cached?.data as SheetSnapshot | undefined;
        if (data && Array.isArray(data.sheets)) return data;
      }
      try {
        return await sheetsApi.get(sheetId, userId);
      } catch (err) {
        if (isOfflineOrNetworkError(err)) {
          const existing = qc.getQueryData<SheetSnapshot>(workbookQueryKey);
          if (existing) return existing;
          const cached = await getOfflineSnapshot(`sheet:${sheetId}`);
          const data = cached?.data as SheetSnapshot | undefined;
          if (data && Array.isArray(data.sheets)) return data;
        }
        throw err;
      }
    },
    enabled: !!isSheetKind && !meta.isError,
    retry: false,
  });
  const commentsQuery = useQuery({
    queryKey: commentsQueryKey,
    queryFn: () => sheetsApi.listComments(sheetId, userId),
    enabled: !!isSheetKind && !meta.isError,
    retry: false,
  });
  const definedNamesQuery = useQuery({
    queryKey: definedNamesQueryKey,
    queryFn: ({ signal }) => sheetHistoryApi.getDefinedNames(sheetId, userId, signal),
    enabled: !!isSheetKind && !meta.isError,
    retry: false,
  });

  useEffect(() => {
    if (isSheetKind) {
      void docsApi.recordVisit(sheetId).catch(() => {});
    }
  }, [sheetId, isSheetKind]);

  useEffect(() => {
    if (meta.data?.kind === "sheet") {
      document.title = `${meta.data.title.trim() || ("未命名表格")} - Folio`;
    }
  }, [meta.data?.kind, meta.data?.title]);

  const [activeSheetId, setActiveSheetId] = useState<number>(0);
  const [selection, setSelection] = useState<SheetSelection>({ anchor: { row: 0, col: 0 }, focus: { row: 0, col: 0 } });
  const [editing, setEditing] = useState<EditingState | null>(null);
  const [nameBoxText, setNameBoxText] = useState("A1");
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState("");
  const [savingCount, setSavingCount] = useState(0);
  const [offlinePendingCount, setOfflinePendingCount] = useState(0);
  const offlinePendingCountRef = useRef(0);
  offlinePendingCountRef.current = offlinePendingCount;
  const [statusMessage, setStatusMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [fullscreen, setFullscreen] = useState(false);
  const [toolbarCollapsed, setToolbarCollapsed] = useState(false);
  const [gpuActive, setGpuActive] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [filterPopover, setFilterPopover] = useState<{ col: number; anchorRect: SheetColumnFilterAnchor } | null>(null);
  const [localFilterRules, setLocalFilterRules] = useState<Record<string, SheetColumnFilter> | null>(null);
  const [formulaCaret, setFormulaCaret] = useState(0);
  const [formulaAutoIdx, setFormulaAutoIdx] = useState(0);
  const [formulaDismissed, setFormulaDismissed] = useState(false);
  const [formulaBarHeight, setFormulaBarHeight] = useState<number>();
  const [formulaAnchorRect, setFormulaAnchorRect] = useState<FormulaPopoverAnchorRect | null>(null);
  const [findOpen, setFindOpen] = useState(false);
  const [findQuery, setFindQuery] = useState("");
  const [replaceText, setReplaceText] = useState("");
  const [formatBrush, setFormatBrush] = useState<SheetCellStyle | null>(null);
  const [templateHidden, setTemplateHidden] = useState(false);
  const [templateQuery, setTemplateQuery] = useState("");
  const [zoom, setZoom] = useState(100);
  const [appearance, setAppearance] = useState(() => {
    try {
      const saved = localStorage.getItem("folio-appearance");
      return saved === "dark" || saved === "light" ? saved : "system";
    } catch {
      return "system";
    }
  });
  const [darkAppearance, setDarkAppearance] = useState(() => appearance === "dark" || (appearance === "system" && matchMedia("(prefers-color-scheme: dark)").matches));
  useEffect(() => {
    const system = matchMedia("(prefers-color-scheme: dark)");
    const apply = () => {
      const dark = appearance === "dark" || (appearance === "system" && system.matches);
      document.documentElement.classList.toggle("dark", dark);
      setDarkAppearance(dark);
    };
    apply();
    system.addEventListener("change", apply);
    try { localStorage.setItem("folio-appearance", appearance); } catch { /* Storage may be disabled. */ }
    return () => system.removeEventListener("change", apply);
  }, [appearance]);
  const [undoStack, setUndoStack] = useState<UndoEntry[]>([]);
  const [redoStack, setRedoStack] = useState<UndoEntry[]>([]);
  const [collaborators, setCollaborators] = useState<RemoteCollaborator[]>([]);
  const [cellConflicts, setCellConflicts] = useState<SheetCellConflict[]>([]);
  const [mergeConflict, setMergeConflict] = useState<PendingMergeConflict | null>(null);
  const [selectedChartId, setSelectedChartId] = useState<string | null>(null);
  useEffect(() => {
    setCellConflicts([]);
    setMergeConflict(null);
    setSelectedChartId(null);
    setFilterPopover(null);
    setLocalFilterRules(null);
    setFormulaDismissed(false);
  }, [sheetId, activeSheetId]);
  const [pendingImport, setPendingImport] = useState<{ filename: string; sheets: ReturnType<typeof parseXlsxForWorkbook> extends Promise<infer R> ? R : never } | null>(null);
  const [importing, setImporting] = useState(false);
  const [fillTarget, setFillTarget] = useState<SheetPoint | null>(null);
  const [activePanel, setActivePanel] = useState<SheetPanelMode | null>(null);
  const [sparklinePopover, setSparklinePopover] = useState<{ left: number; top: number; bottom: number; right: number } | null>(null);
  const [cellImagePopover, setCellImagePopover] = useState<{ left: number; top: number; bottom: number; right: number } | null>(null);
  const [aiPopover, setAiPopover] = useState<{ left: number; top: number; bottom: number; right: number } | null>(null);
  const [previewCellImage, setPreviewCellImage] = useState<{ url: string; alt?: string; point: SheetPoint } | null>(null);
  const [printOpen, setPrintOpen] = useState(false);
  const [axisContextMenu, setAxisContextMenu] = useState<AxisMenuTarget|null>(null);
  const [cellContextMenu, setCellContextMenu] = useState<{ x: number; y: number; row: number; col: number } | null>(null);
  const [dropdownSaving, setDropdownSaving] = useState(false);
  const [dropdownEditor, setDropdownEditor] = useState<{ sheetId: number; range: { top: number; left: number; bottom: number; right: number }; rule?: SheetDataValidation } | null>(null);
  const [dropdownCell, setDropdownCell] = useState<{ sheetId: number; row: number; col: number } | null>(null);

  const shareBtnRef = useRef<HTMLButtonElement>(null);
  const moreMenuRef = useRef<HTMLDivElement>(null);
  const cellContextMenuRef = useRef<HTMLDivElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const scrollFrameRef = useRef<number | null>(null);
  const syncGridScrollRef = useRef<()=>void>(()=>{});
  const scheduleGridScroll = useCallback(() => {
    if (scrollFrameRef.current !== null) return;
    scrollFrameRef.current = requestAnimationFrame(() => {
      scrollFrameRef.current = null;
      syncGridScrollRef.current();
    });
  }, []);
  useEffect(() => () => {
    if (scrollFrameRef.current !== null) cancelAnimationFrame(scrollFrameRef.current);
  }, []);
  const cellInputRef = useRef<HTMLInputElement>(null);
  const formulaInputRef = useRef<HTMLTextAreaElement>(null);
  const formulaBarRef = useRef<HTMLDivElement>(null);
  const formulaBarWrapRef = useRef<HTMLDivElement>(null);
  const formulaHighlightRef = useRef<HTMLDivElement>(null);
  const formulaResize = useRef<{ pointerId: number; y: number; height: number } | null>(null);
  const colHeaderRefs = useRef<Map<number, HTMLDivElement>>(new Map());
  const fileInputRef = useRef<HTMLInputElement>(null);
  const selectingRef = useRef(false);
  const selectionFrameRef = useRef<number | null>(null);
  const selectionPointRef = useRef<SheetPoint | null>(null);
  const flushSelectionPoint = useCallback(() => {
    if (selectionFrameRef.current !== null) cancelAnimationFrame(selectionFrameRef.current);
    selectionFrameRef.current = null;
    const point = selectionPointRef.current;
    selectionPointRef.current = null;
    if (point) setSelection(current => current.focus.row === point.row && current.focus.col === point.col ? current : {...current, focus:point});
  }, []);
  const queueSelectionPoint = useCallback((point:SheetPoint) => {
    selectionPointRef.current = point;
    if (selectionFrameRef.current === null) selectionFrameRef.current = requestAnimationFrame(flushSelectionPoint);
  }, [flushSelectionPoint]);
  const fillingRef = useRef(false);
  const internalClipboard = useRef<{ token: string; sheetId: number; bounds: { top: number; left: number; bottom: number; right: number }; cells: { dr: number; dc: number; raw: string; style?: SheetCellStyle }[] } | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const sheets = workbook.data?.sheets ?? [];
  const definedNameRecords = definedNamesQuery.data?.definedNames;
  const definedNames = useMemo(
    () => (definedNameRecords && definedNameRecords.length > 0 ? definedNameRecordsToSdk(definedNameRecords, sheets) : EMPTY_DEFINED_NAMES),
    [definedNameRecords, sheets],
  );
  const activeSheet = useMemo(
    () => sheets.find((s) => s.id === activeSheetId) ?? sheets[0] ?? null,
    [sheets, activeSheetId],
  );

  useEffect(() => {
    if (sheets.length > 0 && !sheets.some((s) => s.id === activeSheetId)) {
      setActiveSheetId(sheets[0].id);
      setSelection({ anchor: { row: 0, col: 0 }, focus: { row: 0, col: 0 } });
    }
  }, [sheets, activeSheetId]);

  const role = meta.data?.role ?? workbook.data?.role ?? "view";
  const canEdit = !!isSheetKind && !meta.isError && !workbook.isError && (role === "edit" || role === "manage");
  const canComment =
    !!isSheetKind &&
    !meta.isError &&
    !workbook.isError &&
    (meta.data?.commentMinRole === "edit" ? role === "edit" || role === "manage" : role === "view" || role === "edit" || role === "manage");
  // Copy protection follows the workbook's copy/download policy (分享 → 权限设置).
  const canCopy = canCopyContent(meta.data);
  const canDownload = canDownloadDocument(meta.data);

  const sharesQuery = useQuery({
    queryKey: ["sheet-shares", sheetId, userId],
    queryFn: () => docsApi.sharesForAccount(sheetId, userId),
    enabled: !!isSheetKind && !meta.isError && role === "manage" && activePanel === "protect",
    retry: false,
  });

  useEffect(() => {
    setNameBoxText(formatSelectionAddress(selection));
  }, [selection]);

  const activeSheetRef = useRef<SheetWorksheet | null>(null);
  const selectionRef = useRef<SheetSelection>(selection);
  const editingFlagRef = useRef(false);
  activeSheetRef.current = activeSheet ?? null;
  selectionRef.current = selection;
  editingFlagRef.current = !!editing;

  // WebSocket live revision sync (with incremental cell deltas) and region presence.
  useEffect(() => {
    if (!isSheetKind || !workbook.isSuccess || typeof WebSocket === "undefined") return;
    const proto = location.protocol === "https:" ? "wss:" : "ws:";
    const socket = new WebSocket(`${proto}//${location.host}/api/sheets/${sheetId}/ws`);
    wsRef.current = socket;
    socket.onopen = () => {
      const wsSheet = activeSheetRef.current;
      const sel = selectionRef.current;
      if (wsSheet) {
        socket.send(
          JSON.stringify({
            type: "cursor",
            worksheetId: wsSheet.id,
            row: sel.focus.row,
            col: sel.focus.col,
            anchorRow: sel.anchor.row,
            anchorCol: sel.anchor.col,
            editing: editingFlagRef.current,
          }),
        );
      }
    };
    socket.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data);
        if (msg?.type === "revision" && Number.isSafeInteger(msg.workbookRevision)) {
          const current = qc.getQueryData<SheetSnapshot>(workbookQueryKey);
          const hasCellDelta = Boolean(msg.worksheetId && Array.isArray(msg.cellDelta) && msg.cellDelta.length > 0);
          if (hasCellDelta) {
            const patched = applyRemoteCellDelta(current, msg.worksheetId, msg.workbookRevision, msg.cellDelta as SheetCellRevision[]);
            if (patched) {
              qc.setQueryData<SheetSnapshot>(workbookQueryKey, patched);
            } else {
              void qc.invalidateQueries({ queryKey: workbookQueryKey });
            }
          } else if (!current || msg.workbookRevision > current.workbookRevision) {
            void qc.invalidateQueries({ queryKey: workbookQueryKey });
          }
          void qc.invalidateQueries({ queryKey: commentsQueryKey });
          if (!hasCellDelta) {
            void qc.invalidateQueries({ queryKey: definedNamesQueryKey });
          }
        } else if (msg?.type === "presence" && Array.isArray(msg.collaborators)) {
          const next = msg.collaborators.filter((c: RemoteCollaborator) => c.userId !== userId);
          setCollaborators(current => JSON.stringify(current) === JSON.stringify(next) ? current : next);
        }
      } catch {
        /* ignore malformed ws payload */
      }
    };
    return () => {
      wsRef.current = null;
      socket.close();
    };
  }, [isSheetKind, workbook.isSuccess, sheetId, userId, me.user.name, qc, workbookQueryKey, commentsQueryKey, definedNamesQueryKey]);

  const isEditingAny = !!editing;
  useEffect(() => {
    activeSheetRef.current = activeSheet ?? null;
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN || !activeSheet) return;
    ws.send(
      JSON.stringify({
        type: "cursor",
        worksheetId: activeSheet.id,
        row: selection.focus.row,
        col: selection.focus.col,
        anchorRow: selection.anchor.row,
        anchorCol: selection.anchor.col,
        editing: isEditingAny,
      }),
    );
  }, [activeSheet, selection.focus.row, selection.focus.col, selection.anchor.row, selection.anchor.col, isEditingAny]);

  useEffect(() => {
    const stop = () => {
      flushSelectionPoint();
      selectingRef.current = false;
    };
    window.addEventListener("pointerup", stop);
    window.addEventListener("pointercancel", stop);
    return () => {
      window.removeEventListener("pointerup", stop);
      window.removeEventListener("pointercancel", stop);
      if (selectionFrameRef.current !== null) cancelAnimationFrame(selectionFrameRef.current);
      selectionPointRef.current = null;
    };
  }, [flushSelectionPoint]);

  useEffect(() => {
    if (!moreMenuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (!moreMenuRef.current?.contains(e.target as Node)) setMoreMenuOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [moreMenuOpen]);

  useEffect(() => {
    if (!cellContextMenu) return;
    const close = () => setCellContextMenu(null);
    const onDown = (e: PointerEvent) => {
      if (!cellContextMenuRef.current?.contains(e.target as Node)) close();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    document.addEventListener("pointerdown", onDown, true);
    document.addEventListener("keydown", onKey);
    window.addEventListener("resize", close);
    window.addEventListener("scroll", close, true);
    return () => {
      document.removeEventListener("pointerdown", onDown, true);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", close);
      window.removeEventListener("scroll", close, true);
    };
  }, [cellContextMenu]);

  useEffect(() => {
    if (!dropdownCell) return;
    const key = `${dropdownCell.row}:${dropdownCell.col}`;
    const panel = () => document.querySelector<HTMLElement>(`[data-sheet-dropdown-menu="${key}"]`);
    const trigger = () => document.querySelector<HTMLButtonElement>(`[data-sheet-cell-dropdown-btn="${key}"]`);
    (panel()?.querySelector<HTMLButtonElement>('[aria-selected="true"]') ?? panel()?.querySelector<HTMLButtonElement>('button[role="option"]'))?.focus({preventScroll:true});
    const close = (restore=false) => {setDropdownCell(null);if(restore)trigger()?.focus({preventScroll:true});};
    const pointer = (event:PointerEvent) => {if(!panel()?.contains(event.target as Node)&&!trigger()?.contains(event.target as Node))close();};
    const keyboard = (event:KeyboardEvent) => {
      if(event.key==="Escape"){event.preventDefault();event.stopPropagation();close(true);}
      else if(event.key==="Tab")close(true);
      else {const root=panel();if(root&&root.contains(document.activeElement))navigateMenu(event,root);}
    };
    const scroll = (event:Event) => {if(!panel()?.contains(event.target as Node))close();};
    const resize = () => close();
    document.addEventListener("pointerdown",pointer,true);document.addEventListener("keydown",keyboard,true);window.addEventListener("scroll",scroll,true);window.addEventListener("resize",resize);
    return()=>{document.removeEventListener("pointerdown",pointer,true);document.removeEventListener("keydown",keyboard,true);window.removeEventListener("scroll",scroll,true);window.removeEventListener("resize",resize);};
  }, [dropdownCell]);

  const evaluatedWorkbook = useMemo(() => calculateWorkbook(sheets, { definedNames }), [sheets, definedNames]);
  const activeEvalMap = useMemo(() => (activeSheet ? evaluatedWorkbook.get(activeSheet.id) ?? {} : {}), [activeSheet, evaluatedWorkbook]);

  const gridMap = useMemo(
    () => (activeSheet ? buildWorksheetGridMap(activeSheet) : { rowPosById: new Map<number, number>(), colPosById: new Map<number, number>(), cellByKey: new Map<string, SheetCell>() }),
    [activeSheet],
  );
  const formattedCellDisplays = useMemo(() => {
    const values = new Map<string,string>();
    for (const key of new Set([...gridMap.cellByKey.keys(), ...Object.keys(activeEvalMap)])) {
      const cell = gridMap.cellByKey.get(key);
      values.set(key, formatCellDisplay(cell?.raw ?? "", activeEvalMap[key], cell?.style ?? {}));
    }
    return values;
  }, [gridMap.cellByKey, activeEvalMap]);
  const remoteSelections = useMemo(() => collaborators.filter(c => c.worksheetId === activeSheet?.id).map(collab => ({collab,bounds:remoteCollaboratorBounds(collab)})), [collaborators,activeSheet?.id]);
  const allComments = commentsQuery.data?.comments ?? [];
  const unresolvedCommentsByCellKey = useMemo(() => {
    const map = new Map<string, SheetComment[]>();
    if (!activeSheet) return map;
    for (const cm of allComments) {
      if (cm.worksheetId !== activeSheet.id || cm.resolved) continue;
      const r = gridMap.rowPosById.get(cm.rowId);
      const c = gridMap.colPosById.get(cm.columnId);
      if (r === undefined || c === undefined) continue;
      const k = `${r}:${c}`;
      const list = map.get(k);
      if (list) list.push(cm);
      else map.set(k, [cm]);
    }
    return map;
  }, [activeSheet, allComments, gridMap.rowPosById, gridMap.colPosById]);
  const unresolvedCommentCount = useMemo(
    () => (activeSheet ? allComments.filter((c) => c.worksheetId === activeSheet.id && !c.resolved).length : 0),
    [activeSheet, allComments],
  );
  const mergeLookup = useMemo(() => buildMergeLookup(activeSheet?.merges ?? []), [activeSheet?.merges]);
  const effectiveFilter = useMemo(
    () => (activeSheet ? (localFilterRules ? { ...activeSheet.filter, enabled: true, rules: localFilterRules } : activeSheet.filter) : undefined),
    [activeSheet, localFilterRules],
  );
  const hiddenOutlineRows = useMemo(
    () => getOutlineHiddenIndices(activeSheet?.outlineGroups, "row"),
    [activeSheet?.outlineGroups],
  );
  const hiddenOutlineCols = useMemo(
    () => getOutlineHiddenIndices(activeSheet?.outlineGroups, "col"),
    [activeSheet?.outlineGroups],
  );
  const sparklineByCellKey = useMemo(() => {
    const map = new Map<string, SheetSparkline>();
    for (const sp of activeSheet?.sparklines ?? []) {
      map.set(`${sp.row}:${sp.col}`, sp);
    }
    return map;
  }, [activeSheet?.sparklines]);
  const selectionBoundsMemo = useMemo(() => selectionBounds(selection), [selection]);
  const hasRowGroupInSelection = useMemo(
    () => hasOutlineGroupInRange(activeSheet?.outlineGroups, "row", selectionBoundsMemo.top, selectionBoundsMemo.bottom),
    [activeSheet?.outlineGroups, selectionBoundsMemo.top, selectionBoundsMemo.bottom],
  );
  const hasColGroupInSelection = useMemo(
    () => hasOutlineGroupInRange(activeSheet?.outlineGroups, "col", selectionBoundsMemo.left, selectionBoundsMemo.right),
    [activeSheet?.outlineGroups, selectionBoundsMemo.left, selectionBoundsMemo.right],
  );
  const visibleRows = useMemo(() => {
    if (!activeSheet) return [];
    const base = getVisibleRowIndices({ ...activeSheet, filter: effectiveFilter ?? {} }, activeEvalMap);
    if (hiddenOutlineRows.size === 0) return base;
    return base.filter((rowIdx) => !hiddenOutlineRows.has(rowIdx));
  }, [activeSheet, effectiveFilter, activeEvalMap, hiddenOutlineRows]);

  const colWidths = useMemo(
    () => (activeSheet?.columns ?? []).map((c, idx) => (hiddenOutlineCols.has(idx) ? 0 : c.size || DEFAULT_COL_WIDTH)),
    [activeSheet?.columns, hiddenOutlineCols],
  );
  const rowHeights = useMemo(() => (activeSheet?.rows ?? []).map((r) => r.size || DEFAULT_ROW_HEIGHT), [activeSheet?.rows]);
  const colLeftOffsets = useMemo(() => {
    const arr: number[] = [];
    let acc = ROW_HEADER_WIDTH;
    for (const w of colWidths) {
      arr.push(acc);
      acc += w;
    }
    return arr;
  }, [colWidths]);
  const rowTopOffsets = useMemo(() => {
    const arr: number[] = [];
    let acc = COL_HEADER_HEIGHT;
    for (const h of rowHeights) {
      arr.push(acc);
      acc += h;
    }
    return arr;
  }, [rowHeights]);

  const focusedCell = activeSheet ? gridMap.cellByKey.get(pointKey(selection.focus)) : undefined;
  syncGridScrollRef.current = () => {
    const element = gridRef.current;
    if (!element || !activeSheet) return;
    const scale = Math.max(0.25,zoom/100);
    const top = element.scrollTop;
    const frozenHeight = COL_HEADER_HEIGHT + visibleRows.filter(row => row < activeSheet.frozenRows).reduce((height,row)=>height+(rowHeights[row]??DEFAULT_ROW_HEIGHT),0);
    // Keep peer labels visible near frozen headers without re-rendering the grid.
    const badges = element.querySelectorAll<HTMLElement>('[data-remote-collab-badge]');
    if (badges.length) {
      const gridTop = element.getBoundingClientRect().top;
      for (const badge of badges) {
        const cell = badge.closest<HTMLElement>('[data-sheet-cell]');
        if (!cell) continue;
        const row = Number(cell.dataset.sheetCell?.split(':')[0]);
        const boundary = gridTop + (row < activeSheet.frozenRows ? COL_HEADER_HEIGHT : frozenHeight)*scale;
        const available = (cell.getBoundingClientRect().top-boundary)/scale;
        const offset = available < 18 ? Math.max(2,-available+2) : -16;
        if (badge.style.top !== `${offset}px`) badge.style.top = `${offset}px`;
      }
    }
  };
  useEffect(() => {scheduleGridScroll();}, [scheduleGridScroll,activeSheet?.id,zoom,remoteSelections]);
  const focusedStyle: SheetCellStyle = focusedCell?.style ?? {};
  const displayedFormulaValue = editing ? editing.value : focusedCell?.raw ?? "";
  useLayoutEffect(() => {
    if (formulaHighlightRef.current && formulaInputRef.current) {
      formulaHighlightRef.current.scrollTop = formulaInputRef.current.scrollTop;
    }
  }, [displayedFormulaValue, formulaBarHeight]);

  const visualCondBounds = useMemo(
    () => computeVisualCondFormatBounds(activeSheet?.conditionalFormats, gridMap.cellByKey, activeEvalMap),
    [activeSheet?.conditionalFormats, gridMap.cellByKey, activeEvalMap],
  );

  const formulaInspection = useMemo(
    () => (editing && !formulaDismissed ? inspectFormulaCaret(editing.value, formulaCaret) : ({ mode: "none" } as const)),
    [editing, formulaCaret, formulaDismissed],
  );

  const formulaCompletePrefix = formulaInspection.mode === "complete" ? formulaInspection.prefix : "";
  useEffect(() => {
    setFormulaAutoIdx(0);
  }, [formulaCompletePrefix]);

  useEffect(() => {
    if (!editing || !editing.value.startsWith("=")) {
      setFormulaAnchorRect(null);
      return;
    }
    const updateAnchor = () => {
      const targetEl = editing.source === "cell" ? cellInputRef.current : formulaBarWrapRef.current;
      if (!targetEl) return;
      const r = targetEl.getBoundingClientRect();
      setFormulaAnchorRect({ left: r.left, bottom: r.bottom, width: r.width });
    };
    updateAnchor();
    window.addEventListener("resize", updateAnchor);
    return () => window.removeEventListener("resize", updateAnchor);
  }, [editing?.source, editing?.sheetId, editing?.point.row, editing?.point.col, editing?.value.startsWith("="), formulaBarHeight]);

  const activeFilterOptions = useMemo(
    () => (activeSheet && filterPopover ? collectColumnFilterOptions(activeSheet, activeEvalMap, filterPopover.col) : []),
    [activeSheet, activeEvalMap, filterPopover],
  );

  const formulaHighlights = useMemo(() => {
    if (!activeSheet) return [];
    const formulaText = editing ? editing.value : (focusedCell?.raw ?? "");
    if (!formulaText.startsWith("=")) return [];
    const targetSheetId = editing ? editing.sheetId : activeSheet.id;
    return extractFormulaReferences(formulaText, targetSheetId, sheets).filter((h) => h.sheetId === activeSheet.id);
  }, [activeSheet, editing, focusedCell?.raw, sheets]);

  const hasAnyContent = useMemo(
    () => !!activeSheet && activeSheet.cells.some((c) => c.raw !== ""),
    [activeSheet],
  );

  const selectionStatsIndex = useMemo(() => buildSelectionStatsIndex(activeEvalMap, gridMap.cellByKey), [activeEvalMap, gridMap.cellByKey]);
  const selectionSummary = useMemo(() => {
    if (!activeSheet) return null;
    const b = selectionBoundsMemo;
    return indexedSelectionStats(b, selectionStatsIndex);
  }, [activeSheet, selectionBoundsMemo, selectionStatsIndex]);

  // Hydrate pending offline cell edits from IndexedDB onto loaded workbook data.
  useEffect(() => {
    if (!isSheetKind || !workbook.data) return;
    let cancelled = false;
    void loadSheetOfflineCells(userId, sheetId)
      .then((delta) => {
        if (cancelled || !mountedRef.current) return;
        const count = delta?.edits.length ?? 0;
        offlinePendingCountRef.current = count;
        setOfflinePendingCount(count);
        if (delta && count > 0) {
          qc.setQueryData<SheetSnapshot>(workbookQueryKey, (old) =>
            old ? overlaySheetOfflineDelta(old, delta) : old,
          );
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isSheetKind, sheetId, userId, activeSheetId, workbook.dataUpdatedAt, qc, workbookQueryKey]);

  // Flush and refresh cleanly when offline deltas sync on reconnect.
  useEffect(() => {
    if (!isSheetKind) return;
    let lastCompletedAt: number | null = null;
    const syncAfterFlush = () => {
      void loadSheetOfflineCells(userId, sheetId)
        .then((delta) => {
          if (!mountedRef.current) return;
          const nextCount = delta?.edits.length ?? 0;
          const hadPending = offlinePendingCountRef.current > 0;
          offlinePendingCountRef.current = nextCount;
          setOfflinePendingCount(nextCount);
          if (hadPending && nextCount === 0) {
            setStatusMessage(("离线修改已同步到云端"));
            void qc.invalidateQueries({ queryKey: workbookQueryKey });
          } else if (delta && nextCount > 0) {
            qc.setQueryData<SheetSnapshot>(workbookQueryKey, (old) =>
              old ? overlaySheetOfflineDelta(old, delta) : old,
            );
          }
        })
        .catch(() => {});
    };

    const unsub = subscribeOfflineState((snapshot) => {
      const completedAt = snapshot.lastSyncSummary?.completedAt ?? null;
      if (completedAt !== null && completedAt !== lastCompletedAt) {
        lastCompletedAt = completedAt;
        syncAfterFlush();
      }
    });

    const handleOnline = () => {
      if (offlinePendingCountRef.current > 0) {
        void flushOfflineQueue(undefined, { forceOnline: true }).finally(syncAfterFlush);
      } else {
        syncAfterFlush();
      }
    };
    const handleOfflineSynced = () => {
      syncAfterFlush();
    };

    if (typeof window !== "undefined") {
      window.addEventListener("online", handleOnline);
      window.addEventListener("jiange:offline-synced", handleOfflineSynced);
    }
    return () => {
      unsub();
      if (typeof window !== "undefined") {
        window.removeEventListener("online", handleOnline);
        window.removeEventListener("jiange:offline-synced", handleOfflineSynced);
      }
    };
  }, [isSheetKind, sheetId, userId, qc, workbookQueryKey]);

  const applyLocalWriteResult = useCallback(
    (
      wid: number,
      nextWbRev: number,
      updated: { rowId: number; columnId: number; raw?: string; style?: SheetCellStyle; revision: number }[],
      preserveWorksheetRevision = false,
    ) => {
      qc.setQueryData<SheetSnapshot>(workbookQueryKey, (old) => {
        if (!old) return old;
        return {
          ...old,
          workbookRevision: Math.max(old.workbookRevision, nextWbRev),
          sheets: old.sheets.map((ws) => {
            if (ws.id !== wid) return ws;
            const byKey = new Map<string, SheetCell>();
            for (const c of ws.cells) byKey.set(`${c.rowId}:${c.columnId}`, c);
            for (const item of updated) {
              const key = `${item.rowId}:${item.columnId}`;
              const prev = byKey.get(key);
              byKey.set(key, {
                rowId: item.rowId,
                columnId: item.columnId,
                raw: item.raw ?? prev?.raw ?? "",
                style: item.style ?? prev?.style ?? {},
                revision: item.revision,
              });
            }
            return { ...ws, revision: preserveWorksheetRevision ? ws.revision : ws.revision + 1, cells: [...byKey.values()] };
          }),
        };
      });
    },
    [qc, workbookQueryKey],
  );

  const editingCommitsRef = useRef(new WeakMap<EditingState, Promise<boolean>>());

  const commitCellEdits = useCallback(
    async (
      edits: { row: number; col: number; raw?: string; style?: SheetCellStyle; stylePatch?: SheetStylePatch; expectedRevision?: number }[],
      options: { targetSheet?: SheetWorksheet; recordUndo?: boolean } = {},
    ): Promise<boolean> => {
      const targetWS = options.targetSheet ?? activeSheet;
      if (!canEdit || !targetWS || edits.length === 0) return false;
      const { cellByKey } = buildWorksheetGridMap(targetWS);
      const writes: SheetCellWrite[] = [];
      const offlineEdits: QueueSheetOfflineCellInput[] = [];
      const forwardUndo: UndoEntry["forward"] = [];
      const backwardUndo: UndoEntry["backward"] = [];
      const localMap: { rowId: number; columnId: number; raw?: string; style?: SheetCellStyle; expectedRevision: number }[] = [];

      const seen = new Set<string>();
      let warningMsg = "";
      for (const edit of edits) {
        if (edit.row < 0 || edit.row >= targetWS.rows.length || edit.col < 0 || edit.col >= targetWS.columns.length) continue;
        const k = `${edit.row}:${edit.col}`;
        if (seen.has(k)) continue;
        seen.add(k);
        const rowId = targetWS.rows[edit.row].id;
        const columnId = targetWS.columns[edit.col].id;
        const cur = cellByKey.get(k);
        const nextRaw = edit.raw !== undefined ? edit.raw : undefined;
        const nextStyle = edit.style !== undefined ? edit.style : undefined;
        const nextStylePatch = edit.stylePatch;
        if (
          (nextRaw === undefined || nextRaw === (cur?.raw ?? "")) &&
          !nextStylePatch &&
          (nextStyle === undefined || JSON.stringify(nextStyle) === JSON.stringify(cur?.style ?? {}))
        ) {
          continue;
        }
        const prot = isSheetCellProtected(targetWS.protectedRanges, edit.row, edit.col, userId, role);
        if (prot.blocked) {
          setErrorMessage(("该单元格位于保护区域内，暂无编辑权限"));
          return false;
        }
        if (nextRaw !== undefined) {
          const valCheck = evaluateSheetValidation(nextRaw, targetWS.validations, edit.row, edit.col);
          if (!valCheck.valid) {
            if (valCheck.strict) {
              setErrorMessage(valCheck.message);
              return false;
            }
            if (!warningMsg) warningMsg = valCheck.message;
          }
        }
        const expectedRev = edit.expectedRevision ?? (cur?.revision ?? 0);
        const resolvedLocalStyle = nextStylePatch
          ? applyStylePatchLocally(cur?.style, nextStylePatch)
          : nextStyle;
        writes.push({
          rowId,
          columnId,
          expectedRevision: expectedRev,
          ...(nextRaw !== undefined ? { raw: nextRaw } : {}),
          ...(nextStylePatch ? { stylePatch: nextStylePatch } : nextStyle !== undefined ? { style: nextStyle } : {}),
        });
        offlineEdits.push({
          worksheetId: targetWS.id,
          row: edit.row,
          col: edit.col,
          rowId,
          columnId,
          raw: nextRaw !== undefined ? nextRaw : (cur?.raw ?? ""),
          expectedRevision: expectedRev,
        });
        forwardUndo.push({ rowId, columnId, ...(nextRaw !== undefined ? { raw: nextRaw } : {}), ...(resolvedLocalStyle !== undefined ? { style: resolvedLocalStyle } : {}) });
        backwardUndo.push({ rowId, columnId, ...(nextRaw !== undefined ? { raw: cur?.raw ?? "" } : {}), ...(resolvedLocalStyle !== undefined ? { style: cur?.style ?? {} } : {}) });
        localMap.push({ rowId, columnId, raw: nextRaw, style: resolvedLocalStyle, expectedRevision: expectedRev });
      }
      if (writes.length === 0) return true;

      const persistOfflineDelta = async (): Promise<boolean> => {
        applyLocalWriteResult(
          targetWS.id,
          workbook.data?.workbookRevision ?? 0,
          localMap.map((m) => ({
            rowId: m.rowId,
            columnId: m.columnId,
            raw: m.raw,
            style: m.style,
            revision: m.expectedRevision,
          })),
          true,
        );
        if (options.recordUndo !== false && forwardUndo.length > 0) {
          setUndoStack((prev) => [...prev.slice(-49), { worksheetId: targetWS.id, forward: forwardUndo, backward: backwardUndo }]);
          setRedoStack([]);
        }
        const queued = await queueSheetOfflineCells(userId, sheetId, {
          worksheetId: targetWS.id,
          baseRevision: targetWS.revision,
          edits: offlineEdits,
        });
        if (!mountedRef.current) return true;
        const nextPending = queued?.edits.length ?? offlineEdits.length;
        offlinePendingCountRef.current = nextPending;
        setOfflinePendingCount(nextPending);
        setErrorMessage("");
        setStatusMessage(
          warningMsg
            ? `${("已暂存至本地，联网后将自动同步")}（${("校验警告")}：${warningMsg}）`
            : ("已暂存至本地，联网后将自动同步"),
        );
        return true;
      };

      setSavingCount((n) => n + 1);
      setErrorMessage("");
      try {
        if (typeof navigator !== "undefined" && navigator.onLine === false) {
          return await persistOfflineDelta();
        }
        const res = await sheetsApi.writeCells(sheetId, userId, {
          mutationId: makeMutationId(),
          worksheetId: targetWS.id,
          mergeMode: "auto",
          cells: writes,
        });
        if (!mountedRef.current) return true;

        const appliedUpdates: { rowId: number; columnId: number; raw?: string; style?: SheetCellStyle; revision: number }[] = [];
        const localByCell = new Map(localMap.map((m) => [`${m.rowId}:${m.columnId}`, m]));
        for (const c of res.cells) {
          const fallback = localByCell.get(`${c.rowId}:${c.columnId}`);
          appliedUpdates.push({
            rowId: c.rowId,
            columnId: c.columnId,
            raw: c.raw !== undefined ? c.raw : fallback?.raw,
            style: c.style !== undefined ? c.style : fallback?.style,
            revision: c.revision,
          });
        }
        const conflicts = res.conflicts ?? [];
        for (const cf of conflicts) {
          if (cf.currentRevision > 0) {
            appliedUpdates.push({
              rowId: cf.rowId,
              columnId: cf.columnId,
              raw: cf.currentRaw,
              style: cf.currentStyle ?? {},
              revision: cf.currentRevision,
            });
          }
        }
        if (appliedUpdates.length > 0) {
          applyLocalWriteResult(targetWS.id, res.workbookRevision, appliedUpdates);
          void qc.invalidateQueries({ queryKey: ["sheet-cell-history", sheetId, userId, targetWS.id] });
        }

        const committedKeys = new Set(res.cells.map((c) => `${c.rowId}:${c.columnId}`));
        if (offlinePendingCountRef.current > 0 && committedKeys.size > 0) {
          void loadSheetOfflineCells(userId, sheetId)
            .then(async (pending) => {
              if (!pending || !mountedRef.current) return;
              const remaining = pending.edits.filter(
                (e) =>
                  (e.worksheetId ?? pending.worksheetId) !== targetWS.id ||
                  !committedKeys.has(`${e.rowId ?? targetWS.rows[e.row]?.id}:${e.columnId ?? targetWS.columns[e.col]?.id}`),
              );
              if (remaining.length === 0) {
                await deleteSheetOfflineCells(userId, sheetId);
                if (mountedRef.current) {
                  offlinePendingCountRef.current = 0;
                  setOfflinePendingCount(0);
                }
              } else {
                void flushOfflineQueue(undefined, { forceOnline: true });
              }
            })
            .catch(() => {});
        }
        if (options.recordUndo !== false && committedKeys.size > 0) {
          const committedForward = forwardUndo.filter((f) => committedKeys.has(`${f.rowId}:${f.columnId}`));
          const committedBackward = backwardUndo.filter((b) => committedKeys.has(`${b.rowId}:${b.columnId}`));
          if (committedForward.length > 0) {
            setUndoStack((prev) => [...prev.slice(-49), { worksheetId: targetWS.id, forward: committedForward, backward: committedBackward }]);
            setRedoStack([]);
          }
        }

        if (conflicts.length > 0) {
          setCellConflicts((prev) => {
            const byKey = new Map(prev.map((c) => [`${c.rowId}:${c.columnId}`, c]));
            for (const cf of conflicts) byKey.set(`${cf.rowId}:${cf.columnId}`, cf);
            return [...byKey.values()];
          });
          if (conflicts.some((c) => c.reason === "merge_slave_conflict")) {
            void qc.invalidateQueries({ queryKey: workbookQueryKey });
          }
          setStatusMessage(("检测到 " + String(conflicts.length) + " 处单元格协同冲突，请在上方选择保留或采用版本"));
          return res.cells.length > 0;
        }

        if (res.mergedCount && res.mergedCount > 0) {
          setStatusMessage(("已与协作者修改自动合并 " + String(res.mergedCount) + " 个单元格"));
        } else {
          setStatusMessage(warningMsg ? `${("校验警告")}：${warningMsg}` : "");
        }
        return true;
      } catch (err) {
        if (!mountedRef.current) return false;
        if (isOfflineOrNetworkError(err)) {
          return await persistOfflineDelta();
        }
        if (err instanceof ApiError && err.status === 409) {
          setErrorMessage(("表格内容已被其他协作者修改，已刷新最新数据，请重试。"));
          void qc.invalidateQueries({ queryKey: workbookQueryKey });
        } else if (err instanceof ApiError && err.status === 422) {
          setErrorMessage(err.message || ("单元格内容不符合数据验证规则"));
        } else if (err instanceof ApiError && err.status === 403) {
          setErrorMessage(err.message || ("该单元格位于保护区域内，暂无编辑权限"));
        } else {
          setErrorMessage(err instanceof Error ? err.message : ("保存失败，请检查网络后重试。"));
        }
        return false;
      } finally {
        if (mountedRef.current) setSavingCount((n) => Math.max(0, n - 1));
      }
    },
    [activeSheet, canEdit, role, sheetId, userId, applyLocalWriteResult, qc, workbookQueryKey, workbook.data?.workbookRevision],
  );

  const handleResolveCellConflicts = useCallback(
    async (targets: SheetCellConflict[], choice: "mine" | "theirs" | "anchor") => {
      if (!activeSheet || targets.length === 0) return;
      const targetKeys = new Set(targets.map((c) => `${c.rowId}:${c.columnId}`));
      if (choice === "theirs") {
        setCellConflicts((prev) => prev.filter((c) => !targetKeys.has(`${c.rowId}:${c.columnId}`)));
        setStatusMessage(("已采用协作者最新版本"));
        return;
      }
      const writes: SheetCellWrite[] = [];
      for (const cf of targets) {
        const w = buildConflictResolutionWrite(cf, choice === "anchor" ? "anchor" : "mine");
        if (w) writes.push(w);
      }
      if (writes.length === 0) {
        setCellConflicts((prev) => prev.filter((c) => !targetKeys.has(`${c.rowId}:${c.columnId}`)));
        return;
      }
      setSavingCount((n) => n + 1);
      setErrorMessage("");
      try {
        const res = await sheetsApi.writeCells(sheetId, userId, {
          mutationId: makeMutationId(),
          worksheetId: activeSheet.id,
          mergeMode: "auto",
          cells: writes,
        });
        if (!mountedRef.current) return;
        const updates = res.cells.map((c) => ({
          rowId: c.rowId,
          columnId: c.columnId,
          raw: c.raw,
          style: c.style,
          revision: c.revision,
        }));
        const nextConflicts = res.conflicts ?? [];
        for (const cf of nextConflicts) {
          if (cf.currentRevision > 0) {
            updates.push({
              rowId: cf.rowId,
              columnId: cf.columnId,
              raw: cf.currentRaw,
              style: cf.currentStyle ?? {},
              revision: cf.currentRevision,
            });
          }
        }
        if (updates.length > 0) {
          applyLocalWriteResult(activeSheet.id, res.workbookRevision, updates);
        }
        setCellConflicts((prev) => {
          const remaining = prev.filter((c) => !targetKeys.has(`${c.rowId}:${c.columnId}`));
          if (nextConflicts.length === 0) return remaining;
          const byKey = new Map(remaining.map((c) => [`${c.rowId}:${c.columnId}`, c]));
          for (const cf of nextConflicts) byKey.set(`${cf.rowId}:${cf.columnId}`, cf);
          return [...byKey.values()];
        });
        setStatusMessage(
          nextConflicts.length > 0
            ? ("仍有 " + String(nextConflicts.length) + " 处冲突需确认")
            : choice === "anchor"
              ? ("已写入合并区域主格")
              : ("冲突已消解并保留我的修改"),
        );
      } catch (err) {
        if (mountedRef.current) {
          setErrorMessage(err instanceof Error ? err.message : ("冲突消解失败，请刷新后重试"));
        }
      } finally {
        if (mountedRef.current) setSavingCount((n) => Math.max(0, n - 1));
      }
    },
    [activeSheet, sheetId, userId, applyLocalWriteResult],
  );

  const runUndoRedo = async (direction: "undo" | "redo") => {
    const stack = direction === "undo" ? undoStack : redoStack;
    const entry = stack.at(-1);
    if (!entry || !canEdit) return;
    const targetWS = sheets.find((s) => s.id === entry.worksheetId);
    if (!targetWS) return;
    const { rowPosById, colPosById } = buildWorksheetGridMap(targetWS);
    const items = direction === "undo" ? entry.backward : entry.forward;
    const edits: { row: number; col: number; raw?: string; style?: SheetCellStyle }[] = [];
    for (const item of items) {
      const r = rowPosById.get(item.rowId);
      const c = colPosById.get(item.columnId);
      if (r === undefined || c === undefined) continue;
      edits.push({ row: r, col: c, raw: item.raw, style: item.style });
    }
    const ok = await commitCellEdits(edits, { targetSheet: targetWS, recordUndo: false });
    if (!ok) return;
    if (direction === "undo") {
      setUndoStack((prev) => prev.slice(0, -1));
      setRedoStack((prev) => [...prev.slice(-49), entry]);
    } else {
      setRedoStack((prev) => prev.slice(0, -1));
      setUndoStack((prev) => [...prev.slice(-49), entry]);
    }
  };

  useEffect(() => {
    if (editing?.source === "cell") {
      cellInputRef.current?.focus();
    }
  }, [editing?.source, editing?.point.row, editing?.point.col]);

  const beginEdit = (point: SheetPoint, initialValue?: string, source: "cell" | "formula" = "cell") => {
    if (!canEdit || !activeSheet) return;
    const snapped = normalizePointForMerge(point, mergeLookup);
    const prot = isSheetCellProtected(activeSheet.protectedRanges, snapped.row, snapped.col, userId, role);
    if (prot.blocked) {
      setErrorMessage(("该单元格位于保护区域内，暂无编辑权限"));
      return;
    }
    setDropdownCell(null);
    const curCell = gridMap.cellByKey.get(pointKey(snapped));
    const initValue = initialValue !== undefined ? initialValue : (curCell?.raw ?? "");
    setSelection({ anchor: snapped, focus: snapped });
    setFormulaCaret(initValue.length);
    setFormulaAutoIdx(0);
    setFormulaDismissed(false);
    setEditing({
      sheetId: activeSheet.id,
      point: snapped,
      value: initValue,
      source,
      baseRevision: curCell?.revision ?? 0,
      originalValue: curCell?.raw ?? "",
    });
  };

  const commitActiveEdit = async () => {
    if (!editing) return true;
    const pending = editingCommitsRef.current.get(editing);
    if (pending) return pending;
    const targetWS = sheets.find((s) => s.id === editing.sheetId);
    const val = editing.value;
    const pt = editing.point;
    const baseRev = editing.baseRevision;
    setEditing(null);
    if (val === editing.originalValue) return true;
    if (!targetWS) return true;
    const saving = commitCellEdits([{ row: pt.row, col: pt.col, raw: val, expectedRevision: baseRev }], { targetSheet: targetWS });
    editingCommitsRef.current.set(editing, saving);
    return saving;
  };

  const moveSelection = (dr: number, dc: number, extend: boolean) => {
    if (!activeSheet) return;
    const row = Math.max(0, Math.min(activeSheet.rows.length - 1, selection.focus.row + dr));
    const col = Math.max(0, Math.min(activeSheet.columns.length - 1, selection.focus.col + dc));
    const next = normalizePointForMerge({ row, col }, mergeLookup);
    setSelection(extend ? { ...selection, focus: next } : { anchor: next, focus: next });
  };

  const handleStylePatch = async (patch: Partial<SheetCellStyle>) => {
    if (!canEdit || !activeSheet) return;
    const b = selectionBoundsMemo;
    const wirePatch = toSheetStylePatch(patch);
    const edits: { row: number; col: number; style: SheetCellStyle; stylePatch: SheetStylePatch }[] = [];
    for (let r = b.top; r <= b.bottom; r++) {
      for (let c = b.left; c <= b.right; c++) {
        const curStyle = gridMap.cellByKey.get(`${r}:${c}`)?.style ?? {};
        const nextStyle: SheetCellStyle = { ...curStyle, ...patch };
        if (nextStyle.bg === "") delete nextStyle.bg;
        if (nextStyle.fontFamily === "") delete nextStyle.fontFamily;
        if (nextStyle.align === "") delete nextStyle.align;
        if (nextStyle.valign === "") delete nextStyle.valign;
        if ("borders" in patch && !patch.borders) delete nextStyle.borders;
        edits.push({ row: r, col: c, style: nextStyle, stylePatch: wirePatch });
      }
    }
    await commitCellEdits(edits);
  };

  const handleApplyBorderPreset = async (preset: SheetBorderPreset, color = "#8f959e") => {
    if (!canEdit || !activeSheet) return;
    const b = selectionBoundsMemo;
    const edits: { row: number; col: number; style: SheetCellStyle; stylePatch: SheetStylePatch }[] = [];
    for (let r = b.top; r <= b.bottom; r++) {
      for (let c = b.left; c <= b.right; c++) {
        const curStyle = gridMap.cellByKey.get(`${r}:${c}`)?.style ?? {};
        let nextBorders: SheetBorders | undefined;
        if (preset === "all") {
          nextBorders = { top: true, right: true, bottom: true, left: true, color };
        } else if (preset === "outer") {
          const top = r === b.top;
          const bottom = r === b.bottom;
          const left = c === b.left;
          const right = c === b.right;
          if (top || right || bottom || left) {
            nextBorders = {
              ...(top ? { top: true } : {}),
              ...(right ? { right: true } : {}),
              ...(bottom ? { bottom: true } : {}),
              ...(left ? { left: true } : {}),
              color,
            };
          }
        } else if (preset === "bottom") {
          if (r === b.bottom) nextBorders = { bottom: true, color };
        } else if (preset === "topBottom") {
          const top = r === b.top;
          const bottom = r === b.bottom;
          if (top || bottom) {
            nextBorders = {
              ...(top ? { top: true } : {}),
              ...(bottom ? { bottom: true } : {}),
              color,
            };
          }
        } else {
          nextBorders = undefined;
        }
        if (JSON.stringify(curStyle.borders ?? null) === JSON.stringify(nextBorders ?? null)) continue;
        const nextStyle: SheetCellStyle = { ...curStyle };
        if (nextBorders) nextStyle.borders = nextBorders;
        else delete nextStyle.borders;
        const stylePatch: SheetStylePatch = nextBorders ? { borders: nextBorders } : { clearBorders: true };
        edits.push({ row: r, col: c, style: nextStyle, stylePatch });
      }
    }
    if (edits.length > 0) await commitCellEdits(edits);
  };

  const handleToggleBorder = async () => {
    if (!canEdit || !activeSheet) return;
    const hasBorders = !!focusedStyle.borders;
    await handleApplyBorderPreset(hasBorders ? "none" : "all");
  };

  const handleClearFormat = async () => {
    if (!canEdit || !activeSheet) return;
    const b = selectionBoundsMemo;
    const edits: { row: number; col: number; style: SheetCellStyle }[] = [];
    for (let r = b.top; r <= b.bottom; r++) {
      for (let c = b.left; c <= b.right; c++) {
        edits.push({ row: r, col: c, style: {} });
      }
    }
    await commitCellEdits(edits);
  };

  const handleWorksheetPatch = async (wid: number, patch: Parameters<typeof sheetsApi.updateWorksheet>[3]) => {
    if (!canEdit) return false;
    setSavingCount((n) => n + 1);
    setErrorMessage("");
    try {
      const res = await sheetsApi.updateWorksheet(sheetId, wid, userId, patch);
      qc.setQueryData<SheetSnapshot>(workbookQueryKey, (old) => {
        if (!old) return old;
        const nextSheets = old.sheets.map((s) => (s.id === wid ? res.worksheet : s)).sort((a, b) => a.pos - b.pos || a.id - b.id);
        return { ...old, workbookRevision: Math.max(old.workbookRevision, res.workbookRevision), sheets: nextSheets };
      });
      return true;
    } catch (err) {
      if (err instanceof ApiError && err.status === 409 && err.code === "merge_overlap_conflict" && patch.mergeOp) {
        const latestWs = err.details?.worksheet as SheetWorksheet | undefined;
        const latestWbRev = typeof err.details?.workbookRevision === "number" ? err.details.workbookRevision : undefined;
        if (latestWs) {
          qc.setQueryData<SheetSnapshot>(workbookQueryKey, (old) => {
            if (!old) return old;
            return {
              ...old,
              workbookRevision: latestWbRev ? Math.max(old.workbookRevision, latestWbRev) : old.workbookRevision,
              sheets: old.sheets.map((s) => (s.id === wid ? latestWs : s)),
            };
          });
        } else {
          void qc.invalidateQueries({ queryKey: workbookQueryKey });
        }
        const conflictingMerges = Array.isArray(err.details?.conflictingMerges)
          ? (err.details.conflictingMerges as SheetMerge[])
          : [];
        setMergeConflict({
          worksheetId: wid,
          attemptedRect: patch.mergeOp.rect,
          conflictingMerges,
          message: err.message,
        });
        return false;
      }
      setErrorMessage(err instanceof Error ? err.message : ("更新工作表失败"));
      void qc.invalidateQueries({ queryKey: workbookQueryKey });
      return false;
    } finally {
      setSavingCount((n) => Math.max(0, n - 1));
    }
  };

  const handleSaveSparklines = async (nextSparklines: SheetSparkline[]) => {
    if (!activeSheet || !canEdit) return false;
    return handleWorksheetPatch(activeSheet.id, { sparklines: nextSparklines });
  };

  const handleToggleGroupAxis = async (axis: "row" | "col") => {
    if (!activeSheet || !canEdit) return;
    const b = selectionBoundsMemo;
    const start = axis === "row" ? b.top : b.left;
    const end = axis === "row" ? b.bottom : b.right;
    const existing = activeSheet.outlineGroups ?? [];
    const next: SheetOutlineGroup[] = hasOutlineGroupInRange(existing, axis, start, end)
      ? removeOutlineGroupsInRange(existing, axis, start, end)
      : addOutlineGroup(existing, axis, start, end);
    await handleWorksheetPatch(activeSheet.id, { outlineGroups: next });
  };

  const handleToggleOutlineGroup = async (groupId: string) => {
    if (!activeSheet) return;
    const existing = activeSheet.outlineGroups ?? [];
    const next = toggleOutlineGroupCollapsed(existing, groupId);
    if (canEdit) {
      await handleWorksheetPatch(activeSheet.id, { outlineGroups: next });
    } else {
      qc.setQueryData<SheetSnapshot>(workbookQueryKey, (old) => {
        if (!old) return old;
        return {
          ...old,
          sheets: old.sheets.map((s) => (s.id === activeSheet.id ? { ...s, outlineGroups: next } : s)),
        };
      });
    }
  };

  const handleInsertCellImageFormula = async (formula: string) => {
    if (!activeSheet || !canEdit) return;
    await commitCellEdits([{ row: selection.focus.row, col: selection.focus.col, raw: formula }]);
  };

  const handleUpdateValidations = async (next: SheetDataValidation[]) => {
    if (!activeSheet) return;
    await handleWorksheetPatch(activeSheet.id, { validations: next });
  };

  const handleUpdateCondFormats = async (next: SheetConditionalFormat[]) => {
    if (!activeSheet) return;
    await handleWorksheetPatch(activeSheet.id, { conditionalFormats: next });
  };

  const handleUpdateProtectedRanges = async (next: SheetProtectedRange[]) => {
    if (!activeSheet) return;
    await handleWorksheetPatch(activeSheet.id, { protectedRanges: next });
  };

  const handleUpdateCharts = async (next: SheetChart[]) => {
    if (!activeSheet) return;
    await handleWorksheetPatch(activeSheet.id, { charts: next });
  };

  const handleUpdatePivotTables = async (next: SheetPivotTable[]) => {
    if (!activeSheet) return;
    await handleWorksheetPatch(activeSheet.id, { pivotTables: next });
  };

  const handleMaterializePivot = async (
    pivot: SheetPivotTable,
    sourceSheet: SheetWorksheet,
    sourceEvalMap: EvaluatedSheetMap,
  ) => {
    if (!canEdit) return;
    const computed = computePivotTable(sourceSheet, sourceEvalMap, pivot);
    const matrix = pivotResultToCellMatrix(pivot, computed);
    if (matrix.length === 0) return;

    const rawBase = `透视-${(pivot.title || "").trim() || ("汇总")}`.replace(/[\[\]:*?/\\']/g, "").trim() || ("透视表");
    const base = rawBase.slice(0, 26);
    const existingNames = new Set(sheets.map((s) => s.title.toLowerCase()));
    let candidateTitle = base;
    for (let suffix = 2; existingNames.has(candidateTitle.toLowerCase()) && suffix < 100; suffix++) {
      candidateTitle = `${base.slice(0, 26 - String(suffix).length - 1)} ${suffix}`;
    }

    setSavingCount((n) => n + 1);
    setErrorMessage("");
    try {
      const created = await sheetsApi.createWorksheet(sheetId, userId, candidateTitle);
      let targetWs = created.worksheet;
      let latestWbRev = created.workbookRevision;

      const maxRow = matrix.reduce((m, e) => Math.max(m, e.row), 0);
      const maxCol = matrix.reduce((m, e) => Math.max(m, e.col), 0);
      if (maxRow >= targetWs.rows.length) {
        const extra = maxRow - targetWs.rows.length + 5;
        const expanded = await sheetsApi.mutateAxis(sheetId, targetWs.id, userId, {
          op: "insert_row",
          index: targetWs.rows.length,
          count: extra,
        });
        targetWs = expanded.worksheet;
        latestWbRev = Math.max(latestWbRev, expanded.workbookRevision);
      }
      if (maxCol >= targetWs.columns.length) {
        const extra = maxCol - targetWs.columns.length + 2;
        const expanded = await sheetsApi.mutateAxis(sheetId, targetWs.id, userId, {
          op: "insert_col",
          index: targetWs.columns.length,
          count: extra,
        });
        targetWs = expanded.worksheet;
        latestWbRev = Math.max(latestWbRev, expanded.workbookRevision);
      }

      const cells: SheetCellWrite[] = [];
      for (const item of matrix) {
        const rowAxis = targetWs.rows[item.row];
        const colAxis = targetWs.columns[item.col];
        if (!rowAxis || !colAxis) continue;
        cells.push({
          rowId: rowAxis.id,
          columnId: colAxis.id,
          expectedRevision: 0,
          raw: item.raw,
          style: item.style,
        });
      }

      if (cells.length > 0) {
        const writeRes = await sheetsApi.writeCells(sheetId, userId, {
          mutationId: makeMutationId(),
          worksheetId: targetWs.id,
          mergeMode: "auto",
          cells,
        });
        latestWbRev = Math.max(latestWbRev, writeRes.workbookRevision);
        const writtenCells: SheetCell[] = writeRes.cells.map((c) => ({
          rowId: c.rowId,
          columnId: c.columnId,
          raw: c.raw ?? "",
          style: c.style ?? {},
          revision: c.revision,
        }));
        targetWs = { ...targetWs, cells: writtenCells };
      }

      // Auto-fit materialized columns so long cross-tab headers (e.g. "总计 · 利润(求和)") stay unclipped.
      const colWidthsNeeded = new Map<number, number>();
      for (const item of matrix) {
        let approx = 28;
        for (const ch of item.raw) {
          approx += ch.charCodeAt(0) > 127 ? 13 : 7.5;
        }
        const desired = Math.min(240, Math.max(DEFAULT_COL_WIDTH, Math.ceil(approx)));
        if (desired > (colWidthsNeeded.get(item.col) ?? DEFAULT_COL_WIDTH)) {
          colWidthsNeeded.set(item.col, desired);
        }
      }
      for (const [colIdx, size] of colWidthsNeeded) {
        if (size <= DEFAULT_COL_WIDTH) continue;
        const resized = await sheetsApi.mutateAxis(sheetId, targetWs.id, userId, {
          op: "resize_col",
          index: colIdx,
          size,
        });
        targetWs = { ...resized.worksheet, cells: targetWs.cells };
        latestWbRev = Math.max(latestWbRev, resized.workbookRevision);
      }

      qc.setQueryData<SheetSnapshot>(workbookQueryKey, (old) => {
        if (!old) return old;
        const withoutDup = old.sheets.filter((s) => s.id !== targetWs.id);
        return {
          ...old,
          workbookRevision: Math.max(old.workbookRevision, latestWbRev),
          sheets: [...withoutDup, targetWs].sort((a, b) => a.pos - b.pos || a.id - b.id),
        };
      });
      setActiveSheetId(targetWs.id);
      setSelection({ anchor: { row: 0, col: 0 }, focus: { row: 0, col: 0 } });
      setStatusMessage(("已将透视表生成到新工作表「" + String(targetWs.title) + "」"));
      void qc.invalidateQueries({ queryKey: workbookQueryKey });
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : ("生成透视工作表失败"));
    } finally {
      setSavingCount((n) => Math.max(0, n - 1));
    }
  };

  const handleCreateComment = async (body: string): Promise<boolean> => {
    if (!activeSheet || !canComment) return false;
    const rowId = activeSheet.rows[selection.focus.row]?.id;
    const columnId = activeSheet.columns[selection.focus.col]?.id;
    if (!rowId || !columnId) return false;
    setErrorMessage("");
    try {
      const res = await sheetsApi.createComment(sheetId, userId, {
        worksheetId: activeSheet.id,
        rowId,
        columnId,
        body,
      });
      qc.setQueryData<{ comments: SheetComment[] }>(commentsQueryKey, (old) => ({
        comments: [...(old?.comments ?? []), res.comment],
      }));
      return true;
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : ("发送评论失败"));
      return false;
    }
  };

  const handleToggleResolveComment = async (cm: SheetComment) => {
    setErrorMessage("");
    try {
      const res = await sheetsApi.updateComment(sheetId, userId, cm.id, { resolved: !cm.resolved });
      qc.setQueryData<{ comments: SheetComment[] }>(commentsQueryKey, (old) => ({
        comments: (old?.comments ?? []).map((item) => (item.id === cm.id ? res.comment : item)),
      }));
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : ("更新评论状态失败"));
    }
  };

  const handleDeleteComment = async (commentId: number) => {
    setErrorMessage("");
    try {
      await sheetsApi.deleteComment(sheetId, userId, commentId);
      qc.setQueryData<{ comments: SheetComment[] }>(commentsQueryKey, (old) => ({
        comments: (old?.comments ?? []).filter((item) => item.id !== commentId),
      }));
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : ("删除评论失败"));
    }
  };

  const handleTogglePanel = (mode: SheetPanelMode) => {
    setActivePanel((cur) => (cur === mode ? null : mode));
  };

  const handleUpdateDefinedNames = async (next: SheetDefinedName[]) => {
    if (!canEdit) return;
    const prev = qc.getQueryData<{ definedNames: SheetDefinedNameRecord[] }>(definedNamesQueryKey);
    const nextRecords = sdkDefinedNamesToRecords(next, sheets, prev?.definedNames);
    setErrorMessage("");
    qc.setQueryData<{ definedNames: SheetDefinedNameRecord[] }>(definedNamesQueryKey, {
      definedNames: nextRecords,
    });
    try {
      const res = await sheetHistoryApi.saveDefinedNames(sheetId, userId, nextRecords);
      if (!mountedRef.current) return;
      qc.setQueryData<{ definedNames: SheetDefinedNameRecord[] }>(definedNamesQueryKey, {
        definedNames: res.definedNames,
      });
      void qc.invalidateQueries({ queryKey: definedNamesQueryKey });
      setStatusMessage(("已更新定义名称"));
    } catch (err) {
      if (!mountedRef.current) return;
      if (prev !== undefined) {
        qc.setQueryData<{ definedNames: SheetDefinedNameRecord[] }>(definedNamesQueryKey, prev);
      } else {
        void qc.invalidateQueries({ queryKey: definedNamesQueryKey });
      }
      setErrorMessage(err instanceof Error ? err.message : ("保存定义名称失败"));
    }
  };

  const handleJumpToNamedRange = (dn: SheetDefinedName) => {
    if (!activeSheet) return;
    const target = parseDefinedNameTarget(dn, sheets, activeSheet);
    if (!target) {
      setStatusMessage(("该名称不是有效的单元格区域引用"));
      return;
    }
    if (target.sheetId !== activeSheet.id) {
      setActiveSheetId(target.sheetId);
    }
    setSelection({
      anchor: { row: target.rect.top, col: target.rect.left },
      focus: { row: target.rect.bottom, col: target.rect.right },
    });
    gridRef.current?.focus();
  };

  const handleVersionRestored = (snapshot: SheetSnapshot) => {
    qc.setQueryData<SheetSnapshot>(workbookQueryKey, snapshot);
    if (snapshot.sheets.length > 0 && !snapshot.sheets.some((s) => s.id === activeSheetId)) {
      setActiveSheetId(snapshot.sheets[0].id);
    }
    setSelection({ anchor: { row: 0, col: 0 }, focus: { row: 0, col: 0 } });
    setEditing(null);
    setUndoStack([]);
    setRedoStack([]);
    setCellConflicts([]);
    setMergeConflict(null);
    void qc.invalidateQueries({ queryKey: commentsQueryKey });
    void qc.invalidateQueries({ queryKey: definedNamesQueryKey });
    void qc.invalidateQueries({ queryKey: ["sheet-cell-history", sheetId, userId] });
    setStatusMessage(("已恢复历史版本，并已自动备份恢复前内容"));
  };

  const handleClearSelectedCells = async () => {
    if (!canEdit || !activeSheet) return;
    const b = selectionBoundsMemo;
    const edits: { row: number; col: number; raw: string }[] = [];
    for (let r = b.top; r <= b.bottom; r++) {
      for (let c = b.left; c <= b.right; c++) {
        if ((gridMap.cellByKey.get(`${r}:${c}`)?.raw ?? "") !== "") {
          edits.push({ row: r, col: c, raw: "" });
        }
      }
    }
    if (edits.length > 0) {
      await commitCellEdits(edits);
    }
  };

  const matchingMerge = useMemo(() => {
    if (!activeSheet) return null;
    const b = selectionBoundsMemo;
    return (
      activeSheet.merges.find(
        (m) => sameRect(m, b) || (b.top >= m.top && b.bottom <= m.bottom && b.left >= m.left && b.right <= m.right),
      ) ?? null
    );
  }, [activeSheet, selection]);
  const isSelectionMerged = !!matchingMerge;

  const handleToggleMerge = async () => {
    if (!canEdit || !activeSheet) return;
    if (matchingMerge) {
      await handleWorksheetPatch(activeSheet.id, {
        mergeOp: { op: "unmerge", rect: matchingMerge, expectedMerges: activeSheet.merges },
      });
      return;
    }
    const b = selectionBoundsMemo;
    if (b.top === b.bottom && b.left === b.right) {
      setStatusMessage(("请先框选两个及以上单元格再合并"));
      return;
    }
    const ok = await handleWorksheetPatch(activeSheet.id, {
      mergeOp: { op: "merge", rect: b, expectedMerges: activeSheet.merges },
    });
    if (ok) {
      setMergeConflict(null);
      setSelection({ anchor: { row: b.top, col: b.left }, focus: { row: b.top, col: b.left } });
    }
  };

  const handleResolveMergeConflict = async (force: boolean) => {
    if (!mergeConflict) return;
    if (!force) {
      setMergeConflict(null);
      setStatusMessage(("已保留协作者的合并区域"));
      return;
    }
    const target = mergeConflict;
    const ok = await handleWorksheetPatch(target.worksheetId, {
      mergeOp: { op: "merge", rect: target.attemptedRect, force: true },
    });
    if (ok) {
      setMergeConflict(null);
      setSelection({
        anchor: { row: target.attemptedRect.top, col: target.attemptedRect.left },
        focus: { row: target.attemptedRect.top, col: target.attemptedRect.left },
      });
      setStatusMessage(("已覆盖合并所选区域"));
    }
  };

  const handleAxisOp = async (op: Parameters<typeof sheetsApi.mutateAxis>[3]) => {
    if (!canEdit || !activeSheet) return false;
    setSavingCount((n) => n + 1);
    setErrorMessage("");
    try {
      const res = await sheetsApi.mutateAxis(sheetId, activeSheet.id, userId, op);
      qc.setQueryData<SheetSnapshot>(workbookQueryKey, (old) => {
        if (!old) return old;
        return {
          ...old,
          workbookRevision: Math.max(old.workbookRevision, res.workbookRevision),
          sheets: old.sheets.map((s) => (s.id === activeSheet.id ? res.worksheet : s)),
        };
      });
      if (activeSheetRef.current?.id === activeSheet.id) setSelection(current => ({anchor:{row:Math.min(current.anchor.row,res.worksheet.rows.length-1),col:Math.min(current.anchor.col,res.worksheet.columns.length-1)},focus:{row:Math.min(current.focus.row,res.worksheet.rows.length-1),col:Math.min(current.focus.col,res.worksheet.columns.length-1)}}));
      if (!op.op.startsWith("resize")) void qc.invalidateQueries({queryKey:workbookQueryKey});
      if(res.backupVersionId){setStatusMessage("已删除所选行列，可在历史版本中恢复");void qc.invalidateQueries({queryKey:["sheet-versions",sheetId,userId]});}
      return res.worksheet;
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : ("行列调整失败"));
      void qc.invalidateQueries({ queryKey: workbookQueryKey });
      return false;
    } finally {
      setSavingCount((n) => Math.max(0, n - 1));
    }
  };

  const selectHeaderAxis = (axis:"row"|"col",index:number,extend=false) => {
    if(!activeSheet)return;
    const anchor=extend?(axis==="row"?selection.anchor.row:selection.anchor.col):index;
    setSelection(axis==="row"?{anchor:{row:anchor,col:0},focus:{row:index,col:activeSheet.columns.length-1}}:{anchor:{row:0,col:anchor},focus:{row:activeSheet.rows.length-1,col:index}});
    gridRef.current?.focus({preventScroll:true});
  };
  const openAxisMenu = async (axis:"row"|"col",index:number,x:number,y:number) => {
    if(!activeSheet)return;
    if(editing)await commitActiveEdit();
    const bounds=selectionBoundsMemo;
    const full=axis==="row"?bounds.left===0&&bounds.right===activeSheet.columns.length-1:bounds.top===0&&bounds.bottom===activeSheet.rows.length-1;
    const low=axis==="row"?bounds.top:bounds.left,high=axis==="row"?bounds.bottom:bounds.right;
    const start=full&&index>=low&&index<=high?low:index,end=full&&index>=low&&index<=high?high:index;
    setSelection(axis==="row"?{anchor:{row:start,col:0},focus:{row:end,col:activeSheet.columns.length-1}}:{anchor:{row:0,col:start},focus:{row:activeSheet.rows.length-1,col:end}});
    setCellContextMenu(null);setDropdownCell(null);setSelectedChartId(null);
    const axes=axis==="row"?activeSheet.rows:activeSheet.columns;
    setAxisContextMenu({worksheetId:activeSheet.id,axis,start,end,ids:axes.slice(start,end+1).map(item=>item.id),x,y});
  };
  const handleAxisMenuAction = async (action:AxisMenuAction,target:AxisMenuTarget) => {
    if(!canEdit)return;
    try{
      const latest=await sheetsApi.get(sheetId,userId),sheet=latest.sheets.find(item=>item.id===target.worksheetId);
      if(!sheet)throw new Error("工作表已不存在");
      const axes=target.axis==="row"?sheet.rows:sheet.columns,positions=new Map(axes.map((item,index)=>[item.id,index]));
      const indices=target.ids.map(id=>positions.get(id));
      if(indices.some(index=>index===undefined))throw new Error("所选行列已变化，请重新选择");
      const start=indices[0]!,end=indices.at(-1)!;
      if(end-start+1!==indices.length)throw new Error("所选行列已变化，请重新选择");
      const count=end-start+1;
      qc.setQueryData(workbookQueryKey,latest);
      if(action==="insert-before"||action==="insert-after"||action==="delete"){
        await handleAxisOp({op:(action==="delete"?"delete_":"insert_")+target.axis as Parameters<typeof sheetsApi.mutateAxis>[3]["op"],index:action==="insert-after"?end+1:start,count,expectedRevision:sheet.revision});return;
      }
      if(action==="clear"||action==="clear-format"){
        const selectedIds=new Set(target.ids),grid=buildWorksheetGridMap(sheet);
        const edits=sheet.cells.filter(cell=>selectedIds.has(target.axis==="row"?cell.rowId:cell.columnId)&&(action==="clear"?cell.raw!=="":Object.keys(cell.style??{}).length>0)).map(cell=>({row:grid.rowPosById.get(cell.rowId)!,col:grid.colPosById.get(cell.columnId)!,...(action==="clear"?{raw:""}:{style:{}})}));
        await commitCellEdits(edits,{targetSheet:sheet});return;
      }
      if(action==="freeze"||action==="unfreeze"){
        await handleWorksheetPatch(sheet.id,{[target.axis==="row"?"frozenRows":"frozenCols"]:action==="freeze"?end+1:0,expectedRevision:sheet.revision});return;
      }
      if(action==="group"){
        const old=sheet.outlineGroups??[];
        await handleWorksheetPatch(sheet.id,{outlineGroups:hasOutlineGroupInRange(old,target.axis,start,end)?removeOutlineGroupsInRange(old,target.axis,start,end):addOutlineGroup(old,target.axis,start,end),expectedRevision:sheet.revision});return;
      }
      if(action==="resize"){
        const answer=await askText(target.axis==="row"?"设置行高":"设置列宽","请输入 12～2000 像素",String(axes[start].size??(target.axis==="row"?27:105)));
        if(answer===null)return;
        const size=Number(answer);if(!Number.isFinite(size)||size<12||size>2000)throw new Error("尺寸应在 12 到 2000 像素之间");
        await handleAxisOp({op:target.axis==="row"?"resize_row":"resize_col",index:start,count,size,expectedRevision:sheet.revision});return;
      }
      if(action==="auto-size"){
        const evaluated=calculateWorkbook(latest.sheets,{definedNames}).get(sheet.id)??{};let revision=sheet.revision;
        for(let index=start;index<=end;index++){
          const updated=await handleAxisOp({op:target.axis==="row"?"resize_row":"resize_col",index,size:autoAxisSize(sheet,target.axis,index,evaluated),expectedRevision:revision});
          if(!updated)return;revision=updated.revision;
        }
      }
    }catch(error){setErrorMessage(error instanceof Error?error.message:"行列操作失败");}
  };

  const handleSort = async (ascending: boolean, colOverride?: number) => {
    if (!canEdit || !activeSheet) return;
    if (activeSheet.merges.length > 0) {
      setStatusMessage(("当前工作表包含合并单元格，请取消合并后再排序"));
      return;
    }
    const targetCol = colOverride ?? selection.focus.col;
    const writes = computeSortedRowWrites(activeSheet, activeEvalMap, targetCol, ascending, activeSheet.filter?.headerRow ?? 0);
    if (writes.length === 0) {
      setStatusMessage(("当前列数据无需调整顺序"));
      return;
    }
    const { rowPosById, colPosById } = buildWorksheetGridMap(activeSheet);
    const edits: { row: number; col: number; raw?: string; style?: SheetCellStyle }[] = [];
    for (const w of writes) {
      const r = rowPosById.get(w.rowId);
      const c = colPosById.get(w.columnId);
      if (r !== undefined && c !== undefined) edits.push({ row: r, col: c, raw: w.raw, style: w.style });
    }
    await commitCellEdits(edits);
  };

  const handleCreateSheet = async () => {
    if (!canEdit) return;
    setSavingCount((n) => n + 1);
    try {
      const res = await sheetsApi.createWorksheet(sheetId, userId, "");
      qc.setQueryData<SheetSnapshot>(workbookQueryKey, (old) => {
        if (!old) return old;
        return { ...old, workbookRevision: res.workbookRevision, sheets: [...old.sheets, res.worksheet] };
      });
      setActiveSheetId(res.worksheet.id);
      setSelection({ anchor: { row: 0, col: 0 }, focus: { row: 0, col: 0 } });
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : ("新建工作表失败"));
    } finally {
      setSavingCount((n) => Math.max(0, n - 1));
    }
  };

  const handleRenameSheet = async (wid: number) => {
    const ws = sheets.find((s) => s.id === wid);
    if (!ws || !canEdit) return;
    const next = await askText(("重命名工作表"), ("工作表名称"), ws.title);
    if (!next || !next.trim() || next.trim() === ws.title) return;
    await handleWorksheetPatch(wid, { title: next.trim() });
  };

  const handleDeleteSheet = async (wid: number) => {
    const ws = sheets.find((s) => s.id === wid);
    if (!ws || !canEdit || sheets.length <= 1) return;
    if (!(await ask(("删除工作表「" + String(ws.title) + "」？"), ("工作表中的数据将被清除，无法恢复。"), true))) return;
    setSavingCount((n) => n + 1);
    try {
      const res = await sheetsApi.deleteWorksheet(sheetId, wid, userId);
      qc.setQueryData<SheetSnapshot>(workbookQueryKey, (old) => {
        if (!old) return old;
        const remaining = old.sheets.filter((s) => s.id !== wid).map((s, pos) => ({ ...s, pos }));
        return { ...old, workbookRevision: res.workbookRevision, sheets: remaining };
      });
      if (activeSheetId === wid) {
        const remaining = sheets.filter((s) => s.id !== wid);
        if (remaining[0]) setActiveSheetId(remaining[0].id);
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : ("删除工作表失败"));
    } finally {
      setSavingCount((n) => Math.max(0, n - 1));
    }
  };

  const handleRenameWorkbookTitle = async () => {
    const trimmed = titleDraft.trim();
    setEditingTitle(false);
    if (!trimmed || !meta.data || !workbook.data || trimmed === meta.data.title) return;
    try {
      await sheetsApi.renameTitle(sheetId, userId, trimmed, meta.data.title, meta.data.driveRevision ?? workbook.data.driveRevision);
      void qc.invalidateQueries({ queryKey: metaQueryKey });
      void qc.invalidateQueries({ queryKey: workbookQueryKey });
      void qc.invalidateQueries({ queryKey: ["docs"] });
      void qc.invalidateQueries({ queryKey: ["drive"] });
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : ("重命名失败，请刷新后重试。"));
    }
  };

  const handleExportXlsx = () => {
    if (!sheets.length) return;
    if (!canDownload) {
      setErrorMessage(("该表格已禁止下载和创建副本"));
      return;
    }
    try {
      const bytes = exportWorkbookToXlsx(sheets);
      const url = URL.createObjectURL(new Blob([Uint8Array.from(bytes).buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = `${(meta.data?.title.trim() || ("未命名表格"))}.xlsx`;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setStatusMessage(("已导出多工作表 XLSX 文件"));
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : ("导出 XLSX 失败"));
    }
  };

  const handleSelectXlsxImport = async (file: File) => {
    setImporting(true);
    setErrorMessage("");
    try {
      const preview = await parseXlsxForWorkbook(file);
      if (mountedRef.current) setPendingImport({ filename: file.name, sheets: preview });
    } catch (err) {
      if (mountedRef.current) setErrorMessage(err instanceof Error ? err.message : ("无法解析该 XLSX 文件"));
    } finally {
      if (mountedRef.current) setImporting(false);
    }
  };

  const handleConfirmXlsxImport = async () => {
    if (!pendingImport || !workbook.data) return;
    setSavingCount((n) => n + 1);
    setErrorMessage("");
    try {
      const next = await sheetsApi.importXlsx(sheetId, userId, workbook.data.workbookRevision, makeMutationId(), pendingImport.sheets.sheets);
      qc.setQueryData(workbookQueryKey, next);
      setActiveSheetId(next.sheets[0]?.id ?? 0);
      setSelection({ anchor: { row: 0, col: 0 }, focus: { row: 0, col: 0 } });
      setUndoStack([]);
      setRedoStack([]);
      setPendingImport(null);
      setStatusMessage(("已导入并保存到云端"));
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : ("导入失败，请刷新后重试。"));
    } finally {
      setSavingCount((n) => Math.max(0, n - 1));
    }
  };

  const handleApplyTemplate = async (tpl: SheetStarterTemplate) => {
    if (!activeSheet || !canEdit) return;
    await commitCellEdits(tpl.cells.map((c) => ({ row: c.row, col: c.col, raw: c.raw, style: c.style })));
    setTemplateHidden(true);
  };

  const handleDuplicate = async () => {
    if (!canDownload) {
      setErrorMessage(("该表格已禁止下载和创建副本"));
      return;
    }
    try {
      const copy = await sheetsApi.duplicate(sheetId, userId);
      void qc.invalidateQueries({ queryKey: ["docs"] });
      go(`#/sheet/${copy.id}`);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : ("创建副本失败"));
    }
  };

  const handleTrash = async () => {
    if (!meta.data || meta.data.role !== "manage") return;
    if (!(await ask(("删除「" + String(meta.data.title || ("未命名表格")) + "」？"), ("可在回收站还原。")))) return;
    try {
      await driveApi.trashForAccount(sheetId, userId, meta.data.driveRevision ?? 0);
      void qc.invalidateQueries({ queryKey: ["docs"] });
      void qc.invalidateQueries({ queryKey: ["trash"] });
      go("#/");
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : ("删除失败，请刷新后重试。"));
    }
  };

  const pinned = !!pins.data?.some((p) => p.id === sheetId);
  const togglePin = async () => {
    try {
      await extrasApi.pinForAccount(sheetId, userId, !pinned);
      void qc.invalidateQueries({ queryKey: ["home-pins", userId] });
      void qc.invalidateQueries({ queryKey: ["pins"] });
    } catch {
      setErrorMessage(("置顶操作未确认"));
    }
  };

  const commitFillHandle = async (endPoint: SheetPoint) => {
    if (!activeSheet || !canEdit) return;
    const b = selectionBoundsMemo;
    const edits: { row: number; col: number; raw: string; style?: SheetCellStyle }[] = [];
    const srcHeight = b.bottom - b.top + 1;
    const srcWidth = b.right - b.left + 1;

    if (endPoint.row > b.bottom) {
      for (let r = b.bottom + 1; r <= endPoint.row; r++) {
        const srcRow = b.top + ((r - b.top) % srcHeight);
        for (let c = b.left; c <= b.right; c++) {
          const srcCell = gridMap.cellByKey.get(`${srcRow}:${c}`);
          const srcRaw = srcCell?.raw ?? "";
          const nextRaw = srcRaw.startsWith("=")
            ? translateWorkbookFormula(srcRaw, r - srcRow, 0, activeSheet.rows.length, activeSheet.columns.length)
            : srcRaw;
          edits.push({ row: r, col: c, raw: nextRaw, style: srcCell?.style });
        }
      }
      setSelection({ anchor: { row: b.top, col: b.left }, focus: { row: endPoint.row, col: b.right } });
    } else if (endPoint.col > b.right) {
      for (let c = b.right + 1; c <= endPoint.col; c++) {
        const srcCol = b.left + ((c - b.left) % srcWidth);
        for (let r = b.top; r <= b.bottom; r++) {
          const srcCell = gridMap.cellByKey.get(`${r}:${srcCol}`);
          const srcRaw = srcCell?.raw ?? "";
          const nextRaw = srcRaw.startsWith("=")
            ? translateWorkbookFormula(srcRaw, 0, c - srcCol, activeSheet.rows.length, activeSheet.columns.length)
            : srcRaw;
          edits.push({ row: r, col: c, raw: nextRaw, style: srcCell?.style });
        }
      }
      setSelection({ anchor: { row: b.top, col: b.left }, focus: { row: b.bottom, col: endPoint.col } });
    }
    if (edits.length > 0) await commitCellEdits(edits);
  };

  const handleCopy = (e: React.ClipboardEvent) => {
    if (!canCopy) {
      e.preventDefault();
      setStatusMessage(("该表格已禁止复制内容"));
      return;
    }
    if (editing || !activeSheet) return;
    e.preventDefault();
    const b = selectionBoundsMemo;
    const matrix: string[][] = [];
    const copiedCells: { dr: number; dc: number; raw: string; style?: SheetCellStyle }[] = [];
    for (let r = b.top; r <= b.bottom; r++) {
      const rowArr: string[] = [];
      for (let c = b.left; c <= b.right; c++) {
        const cell = gridMap.cellByKey.get(`${r}:${c}`);
        rowArr.push(cell?.raw ?? "");
        copiedCells.push({ dr: r - b.top, dc: c - b.left, raw: cell?.raw ?? "", style: cell?.style });
      }
      matrix.push(rowArr);
    }
    e.clipboardData.setData("text/plain", formatTSV(matrix));
    const token = makeMutationId();
    internalClipboard.current = { token, sheetId: activeSheet.id, bounds: b, cells: copiedCells };
    try {
      e.clipboardData.setData("application/x-jiange-sheet", token);
    } catch {
      /* ignore custom mime fallback */
    }
  };

  const handlePaste = async (e: React.ClipboardEvent) => {
    if (editing || !activeSheet || !canEdit) return;
    e.preventDefault();
    let customToken = "";
    try {
      customToken = e.clipboardData.getData("application/x-jiange-sheet");
    } catch {
      /* ignore */
    }
    const anchor = selection.focus;
    if (customToken && internalClipboard.current?.token === customToken) {
      const snap = internalClipboard.current;
      const edits = snap.cells.map((item) => {
        const targetRow = anchor.row + item.dr;
        const targetCol = anchor.col + item.dc;
        const dr = targetRow - (snap.bounds.top + item.dr);
        const dc = targetCol - (snap.bounds.left + item.dc);
        const nextRaw = item.raw.startsWith("=")
          ? translateWorkbookFormula(item.raw, dr, dc, activeSheet.rows.length, activeSheet.columns.length)
          : item.raw;
        return { row: targetRow, col: targetCol, raw: nextRaw, style: item.style };
      });
      await commitCellEdits(edits);
      return;
    }
    const text = e.clipboardData.getData("text/plain");
    if (!text) return;
    const matrix = parseTSV(text);
    const edits: { row: number; col: number; raw: string }[] = [];
    for (let dr = 0; dr < matrix.length; dr++) {
      for (let dc = 0; dc < matrix[dr].length; dc++) {
        edits.push({ row: anchor.row + dr, col: anchor.col + dc, raw: matrix[dr][dc] });
      }
    }
    await commitCellEdits(edits);
  };

  const handleGridKeyDown = async (e: React.KeyboardEvent) => {
    if (editing || !activeSheet || e.nativeEvent.isComposing) return;
    const mod = e.metaKey || e.ctrlKey;
    if (mod && e.key.toLowerCase() === "z") {
      e.preventDefault();
      await runUndoRedo(e.shiftKey ? "redo" : "undo");
      return;
    }
    if (mod && e.key.toLowerCase() === "f") {
      e.preventDefault();
      setFindOpen(true);
      return;
    }
    if (mod && e.key.toLowerCase() === "b") {
      e.preventDefault();
      await handleStylePatch({ bold: !focusedStyle.bold });
      return;
    }
    if (mod && e.key.toLowerCase() === "a") {
      e.preventDefault();
      setSelection({ anchor: { row: 0, col: 0 }, focus: { row: activeSheet.rows.length - 1, col: activeSheet.columns.length - 1 } });
      return;
    }
    const dirs: Record<string, [number, number]> = {
      ArrowUp: [-1, 0],
      ArrowDown: [1, 0],
      ArrowLeft: [0, -1],
      ArrowRight: [0, 1],
      Tab: [0, e.shiftKey ? -1 : 1],
    };
    if (dirs[e.key]) {
      e.preventDefault();
      moveSelection(dirs[e.key][0], dirs[e.key][1], e.key !== "Tab" && e.shiftKey);
      return;
    }
    if (e.key === "Enter") {
      e.preventDefault();
      moveSelection(e.shiftKey ? -1 : 1, 0, false);
      return;
    }
    if (e.key === "F2") {
      e.preventDefault();
      beginEdit(selection.focus);
      return;
    }
    if ((e.key === "Delete" || e.key === "Backspace") && canEdit) {
      e.preventDefault();
      const b = selectionBoundsMemo;
      const edits: { row: number; col: number; raw: string }[] = [];
      for (let r = b.top; r <= b.bottom; r++) {
        for (let c = b.left; c <= b.right; c++) edits.push({ row: r, col: c, raw: "" });
      }
      await commitCellEdits(edits);
      return;
    }
    if (canEdit && !mod && !e.altKey && e.key.length === 1) {
      e.preventDefault();
      beginEdit(selection.focus, e.key, "cell");
    }
  };

  if (meta.isPending) {
    return <div className="grid flex-1 place-items-center text-[13px] text-[#8f959e]">{("正在加载电子表格…")}</div>;
  }
  if (meta.isError || !meta.data) {
    return (
      <div className="grid flex-1 place-items-center px-6 text-center">
        <div>
          <p className="text-[14px] text-[#1f2329]">{("无法打开该表格，可能已删除或暂无访问权限。")}</p>
          <a href="#/" className="mt-4 inline-block rounded-md border px-4 py-1.5 text-[13px] hover:bg-[#f2f3f5]">{("返回主页")}</a>
        </div>
      </div>
    );
  }
  if (meta.data.kind !== "sheet") {
    return <ResourceTypeNotice id={sheetId} kind={meta.data.kind} verified={!meta.isFetching} />;
  }
  if (workbook.isPending || !activeSheet) {
    return <div className="grid flex-1 place-items-center text-[13px] text-[#8f959e]">{("正在加载工作表数据…")}</div>;
  }
  if (workbook.isError || !workbook.data) {
    return (
      <div className="grid flex-1 place-items-center px-6 text-center">
        <div>
          <p className="text-[14px] text-destructive">{("加载工作簿失败，请刷新后重试。")}</p>
          <button type="button" onClick={() => void workbook.refetch()} className="mt-3 rounded-md border px-4 py-1.5 text-[13px]">{("重试")}</button>
        </div>
      </div>
    );
  }

  const folderCrumbs = (ancestors.data ?? []).filter((item) => item.id !== sheetId);
  const rootLabel = meta.data.workspaceName || me.workspaces.find((w) => w.id === meta.data.workspaceId)?.name || ("我的文档库");
  const titleText = meta.data.title.trim() || ("未命名表格");

  const startResizeCol = (colIndex: number, startX: number) => {
    const startWidth = colWidths[colIndex];
    let latest = startWidth;
    const onMove = (ev: PointerEvent) => {
      latest = Math.max(40, Math.min(800, Math.round(startWidth + (ev.clientX - startX))));
      const cur = qc.getQueryData<SheetSnapshot>(workbookQueryKey);
      if (!cur) return;
      qc.setQueryData<SheetSnapshot>(workbookQueryKey, {
        ...cur,
        sheets: cur.sheets.map((s) =>
          s.id === activeSheet.id ? { ...s, columns: s.columns.map((c, idx) => (idx === colIndex ? { ...c, size: latest } : c)) } : s,
        ),
      });
    };
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      if (latest !== startWidth) {
        void handleAxisOp({ op: "resize_col", index: colIndex, size: latest });
      }
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const startResizeRow = (rowIndex: number, startY: number) => {
    const startHeight = rowHeights[rowIndex];
    let latest = startHeight;
    const onMove = (ev: PointerEvent) => {
      latest = Math.max(20, Math.min(400, Math.round(startHeight + (ev.clientY - startY))));
      const cur = qc.getQueryData<SheetSnapshot>(workbookQueryKey);
      if (!cur) return;
      qc.setQueryData<SheetSnapshot>(workbookQueryKey, {
        ...cur,
        sheets: cur.sheets.map((s) =>
          s.id === activeSheet.id ? { ...s, rows: s.rows.map((r, idx) => (idx === rowIndex ? { ...r, size: latest } : r)) } : s,
        ),
      });
    };
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      if (latest !== startHeight) {
        void handleAxisOp({ op: "resize_row", index: rowIndex, size: latest });
      }
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const insertFormulaRefAtClick = (targetPoint: SheetPoint): boolean => {
    if (!editing || !editing.value.startsWith("=")) return false;
    const tail = editing.value.slice(-1);
    if (!editing.value || !"=,(+-*/^&<>:".includes(tail) && editing.value !== "=") return false;
    const targetSheetTitle = activeSheet.title;
    const prefix = editing.sheetId === activeSheet.id ? "" : formatSheetRefPrefix(targetSheetTitle);
    const refText = `${prefix}${sheetAddress(targetPoint)}`;
    const nextVal = editing.value + refText;
    setEditing({ ...editing, value: nextVal });
    setFormulaCaret(nextVal.length);
    setFormulaDismissed(false);
    requestAnimationFrame(() => {
      const input = editing.source === "cell" ? cellInputRef.current : formulaInputRef.current;
      if (input) {
        input.focus();
        input.setSelectionRange(nextVal.length, nextVal.length);
      }
    });
    return true;
  };

  const syncFormulaCaretFromInput = (el: HTMLInputElement | HTMLTextAreaElement | null, source: "cell" | "formula", fallbackPos?: number) => {
    const pos = el?.selectionStart ?? fallbackPos ?? 0;
    setFormulaCaret(pos);
    const anchorEl = source === "cell" ? el : formulaBarWrapRef.current;
    if (anchorEl) {
      const r = anchorEl.getBoundingClientRect();
      setFormulaAnchorRect({ left: r.left, bottom: r.bottom, width: r.width });
    }
  };

  const handleAcceptFormulaCompletion = (fnName: string) => {
    if (!editing || formulaInspection.mode !== "complete") return;
    const { nextValue, nextCaret } = applyFormulaCompletion(editing.value, formulaInspection, fnName);
    setEditing({ ...editing, value: nextValue });
    setFormulaCaret(nextCaret);
    setFormulaAutoIdx(0);
    setFormulaDismissed(false);
    requestAnimationFrame(() => {
      const input = editing.source === "cell" ? cellInputRef.current : formulaInputRef.current;
      if (input) {
        input.focus();
        input.setSelectionRange(nextCaret, nextCaret);
      }
    });
  };

  const handleFormulaPopupKeyDown = (e: React.KeyboardEvent): boolean => {
    if (formulaInspection.mode !== "complete") return false;
    const count = formulaInspection.matches.length;
    if (count === 0) return false;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setFormulaAutoIdx((i) => (i + 1) % count);
      return true;
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      setFormulaAutoIdx((i) => (i - 1 + count) % count);
      return true;
    }
    if (e.key === "Tab" || e.key === "Enter") {
      e.preventDefault();
      const safeIdx = Math.max(0, Math.min(formulaAutoIdx, count - 1));
      handleAcceptFormulaCompletion(formulaInspection.matches[safeIdx].name);
      return true;
    }
    if (e.key === "Escape") {
      e.preventDefault();
      setFormulaDismissed(true);
      return true;
    }
    return false;
  };

  const resizeFormulaBar = (bar: HTMLElement, height: number) => {
    const style = getComputedStyle(bar);
    const min = Number.parseFloat(style.minHeight);
    const max = Number.parseFloat(style.maxHeight);
    setFormulaBarHeight(Math.max(min, Math.min(max, Math.round(height))));
  };

  const openColumnFilter = (colIdx: number, rect?: DOMRect) => {
    const measured = rect ?? colHeaderRefs.current.get(colIdx)?.getBoundingClientRect();
    const anchorRect: SheetColumnFilterAnchor = measured
      ? { left: measured.left, top: measured.top, bottom: measured.bottom, right: measured.right, width: measured.width }
      : { left: 100, top: 140, bottom: 164, right: 205, width: 105 };
    setFilterPopover((cur) => (cur?.col === colIdx ? null : { col: colIdx, anchorRect }));
  };

  const handleApplyColumnFilter = (colIdx: number, selectedValues: string[] | null) => {
    if (!activeSheet) return;
    const options = collectColumnFilterOptions(activeSheet, activeEvalMap, colIdx);
    const nextFilter = buildNextColumnFilterConfig(effectiveFilter, colIdx, selectedValues, options.length);
    if (canEdit) {
      setLocalFilterRules(null);
      void handleWorksheetPatch(activeSheet.id, { filter: nextFilter });
    } else {
      setLocalFilterRules(nextFilter.rules ?? {});
    }
  };

  const handleFindReplaceAll = async () => {
    if (!findQuery || !canEdit || !activeSheet) return;
    const edits: { row: number; col: number; raw: string }[] = [];
    for (let r = 0; r < activeSheet.rows.length; r++) {
      for (let c = 0; c < activeSheet.columns.length; c++) {
        const cur = gridMap.cellByKey.get(`${r}:${c}`);
        if (!cur || !cur.raw || !cur.raw.includes(findQuery)) continue;
        edits.push({ row: r, col: c, raw: cur.raw.split(findQuery).join(replaceText) });
      }
    }
    if (!edits.length) {
      setStatusMessage(("未找到匹配的单元格内容"));
      return;
    }
    const ok = await commitCellEdits(edits);
    if (ok) setStatusMessage(("已完成全部替换"));
  };

  return (
    <div className={`relative flex min-h-0 w-full min-w-0 flex-1 flex-col overflow-hidden bg-white text-[#1f2329] ${fullscreen ? "fixed inset-0 z-50" : "h-dvh"}`} data-sheet-page={sheetId}>
      {/* Workbook identity, save status and collaboration actions. */}
      <header data-sheet-header className="flex h-14 min-w-0 shrink-0 items-center gap-2 border-b border-ui-border bg-white pl-14 pr-2 sm:gap-2.5 sm:pr-4 md:pl-3">
        <button type="button" aria-label={("返回主页")} title={("返回主页")} onClick={() => go("#/")} className="hidden size-8 shrink-0 place-items-center rounded-md text-[#646a73] hover:bg-[#f2f3f5] sm:grid">
          <Home size={16} />
        </button>
        <div className="grid size-8 shrink-0 place-items-center rounded-lg bg-emerald-50"><SheetColorIcon className="size-5" /></div>
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 items-center gap-1 text-[13px] text-ui-muted">
            {editingTitle && canEdit ? (
              <input
                autoFocus
                aria-label={("工作簿名称")}
                value={titleDraft}
                onChange={(e) => setTitleDraft(e.target.value)}
                onBlur={() => void handleRenameWorkbookTitle()}
                onKeyDown={(e) => {
                  if (e.key === "Enter") void handleRenameWorkbookTitle();
                  if (e.key === "Escape") setEditingTitle(false);
                }}
                className={`${inputControl} min-w-0 max-w-full flex-1 font-medium sm:min-w-28 sm:max-w-64 sm:flex-none`}
              />
            ) : (
              <button
                type="button"
                data-sheet-title
                onClick={() => {
                  if (!canEdit) return;
                  setTitleDraft(titleText);
                  setEditingTitle(true);
                }}
                className="min-w-0 truncate rounded px-1 text-left text-[14px] font-semibold leading-5 text-ui-text outline-none hover:bg-ui-hover focus-visible:outline-2 focus-visible:outline-ui-ring"
              >
                {titleText}
              </button>
            )}
            <button type="button" aria-label={pinned ? ("取消置顶") : ("置顶")} onClick={() => void togglePin()} className={`grid size-6 shrink-0 place-items-center rounded hover:bg-[#f2f3f5] ${pinned ? "text-[#1677ff]" : "text-[#8f959e]"}`}>
              <Pin size={13} />
            </button>
          </div>
          <div className="mt-0.5 flex min-w-0 items-center gap-1.5 pl-1 text-[11px] leading-4 text-ui-muted">
            <span className="hidden max-w-28 truncate sm:inline">{rootLabel}</span>
            {folderCrumbs.map(c => <span key={c.id} className="hidden min-w-0 items-center gap-1 lg:inline-flex"><ChevronRight size={11} className="shrink-0 text-ui-border-strong" /><button type="button" onClick={() => go(`#/drive/${c.id}`)} className="max-w-24 truncate hover:text-ui-accent">{c.title}</button></span>)}
            <span aria-hidden="true" className="hidden text-ui-border-strong sm:inline">·</span>
            <span
              role="status"
              data-sheet-save-status
              data-sheet-offline-pending={offlinePendingCount > 0 ? offlinePendingCount : undefined}
              className={`inline-flex min-w-0 items-center gap-1 truncate ${offlinePendingCount > 0 ? "text-[#b25900]" : ""}`}
            >
              {savingCount === 0 && offlinePendingCount === 0 && canEdit && <Check size={12} className="shrink-0 text-emerald-600" aria-hidden />}
              {savingCount > 0
                ? ("正在保存…")
                : offlinePendingCount > 0
                  ? ("离线暂存 " + String(offlinePendingCount) + " 处修改，联网后自动同步")
                  : canEdit
                    ? ("修改已保存")
                    : ("只读权限")}
            </span>
            {formatBrush && <span className="truncate rounded bg-[#e6f4ff] px-1.5 text-[#1677ff]">{("格式刷激活：点击单元格应用样式")}</span>}
          </div>
        </div>

        {collaborators.length > 0 && (
          <div className="hidden shrink-0 items-center gap-2 border-r border-ui-border pr-3 lg:flex" aria-label={`在线协作者 ${collaborators.length} 人`}>
            <div className="flex items-center -space-x-1.5">{collaborators.slice(0, 3).map((c) => <Avatar key={c.userId} name={c.name} color={colorFor(c.userId - 1)} size={24} ring title={c.name} />)}</div>
            <span className="text-[11px] tabular-nums text-ui-muted">{collaborators.length} 人协作</span>
          </div>
        )}

        <ResourceReferencesButton id={sheetId} userId={userId} title={titleText || ("未命名电子表格")} kind="sheet" className="inline-flex h-7 shrink-0 items-center gap-1.5 rounded-md px-2 text-xs text-ui-muted outline-none transition-colors hover:bg-ui-hover hover:text-ui-accent focus-visible:outline-2 focus-visible:outline-ui-ring" />

        <button
          type="button"
          aria-label={("历史版本")}
          title={("历史版本")}
          data-sheet-history-btn
          onClick={() => handleTogglePanel("versions")}
          className={`inline-flex h-7 shrink-0 items-center gap-1.5 rounded-md px-2 text-xs outline-none transition-colors focus-visible:outline-2 focus-visible:outline-ui-ring ${
            activePanel === "versions"
              ? "bg-[#e8efff] font-medium text-[#1677ff]"
              : "text-[#646a73] hover:bg-[#f2f3f5] hover:text-[#1f2329]"
          }`}
        >
          <History size={15} />
          <span className="hidden md:inline">{("历史版本")}</span>
        </button>

        <button
          ref={shareBtnRef}
          type="button"
          aria-label={("分享")}
          title={("分享")}
          onClick={() => setShareOpen(true)}
          data-sheet-share
          className="inline-flex h-7 shrink-0 items-center gap-1.5 rounded-md bg-ui-accent px-2.5 text-xs font-medium text-white outline-none transition-colors hover:bg-[#4096ff] active:bg-ui-accent-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ui-ring sm:px-3"
        >
          <Share2 size={14} />
          <span className="hidden sm:inline">{("分享")}</span>
        </button>

        {onGlobalSearch && (
          <button type="button" aria-label={("全局搜索")} onClick={onGlobalSearch} className="hidden size-8 place-items-center rounded-md text-[#646a73] hover:bg-[#f2f3f5] sm:grid">
            <Search size={16} />
          </button>
        )}

        <div ref={moreMenuRef} className="relative shrink-0">
          <button type="button" aria-label={("更多操作")} aria-haspopup="menu" aria-expanded={moreMenuOpen} onClick={() => setMoreMenuOpen((v) => !v)} className="grid size-7 place-items-center rounded-md text-ui-muted outline-none hover:bg-ui-hover hover:text-ui-accent focus-visible:outline-2 focus-visible:outline-ui-ring">
            <SheetMore size={18} />
          </button>
          <MenuPresence>{moreMenuOpen && (
            <div role="menu" className="folio-menu absolute right-0 top-10 z-50 w-44 rounded-md border border-[#dee0e3] bg-white py-1 text-[13px] shadow-lg">
              {canEdit && <button type="button" role="menuitem" onClick={() => { setMoreMenuOpen(false); fileInputRef.current?.click(); }} className="flex h-9 w-full items-center px-3 text-left hover:bg-[#f2f3f5]">{("导入 XLSX")}</button>}
              {canDownload && <button type="button" role="menuitem" onClick={() => { setMoreMenuOpen(false); handleExportXlsx(); }} className="flex h-9 w-full items-center px-3 text-left hover:bg-[#f2f3f5]">{("导出 XLSX")}</button>}
              {canDownload && <button type="button" role="menuitem" data-sheet-print-trigger onClick={() => { setMoreMenuOpen(false); setPrintOpen(true); }} className="flex h-9 w-full items-center gap-2 px-3 text-left hover:bg-[#f2f3f5]"><Printer size={14} />{("打印 / 导出 PDF")}</button>}
              {canDownload && <button type="button" role="menuitem" onClick={() => { setMoreMenuOpen(false); void handleDuplicate(); }} className="flex h-9 w-full items-center px-3 text-left hover:bg-[#f2f3f5]">{("创建副本")}</button>}
              <button type="button" role="menuitem" onClick={() => { setMoreMenuOpen(false); handleTogglePanel("versions"); }} className="flex h-9 w-full items-center gap-2 px-3 text-left hover:bg-[#f2f3f5]"><History size={14} />{("历史版本")}</button>
              {meta.data.role === "manage" && <button type="button" role="menuitem" onClick={() => { setMoreMenuOpen(false); void handleTrash(); }} className="flex h-9 w-full items-center px-3 text-left text-[#d83931] hover:bg-[#fff2f0]">{("移至回收站")}</button>}
            </div>
          )}</MenuPresence>
        </div>

        <button type="button" aria-label="修改显示名称" title="修改显示名称" onClick={onEditName} disabled={!onEditName} className="inline-flex shrink-0 rounded-full outline-none focus-visible:outline-2 focus-visible:outline-ui-ring">
          <Avatar name={me.user.name} color={colorFor(me.user.id - 1)} size={28} title={me.user.name} />
        </button>
      </header>

      <input
        ref={fileInputRef}
        type="file"
        accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        aria-label={("选择 XLSX 文件")}
        className="sr-only"
        onChange={(e) => {
          const f = e.currentTarget.files?.[0];
          e.currentTarget.value = "";
          if (f) void handleSelectXlsxImport(f);
        }}
      />

      {/* Worksheet Tabs ABOVE Toolbar per Feishu layout */}
      <SheetTabsBar
        sheets={sheets}
        activeSheetId={activeSheet.id}
        canEdit={canEdit}
        fullscreen={fullscreen}
        toolbarCollapsed={toolbarCollapsed}
        onSelectSheet={(id) => {
          setActiveSheetId(id);
          setSelection({ anchor: { row: 0, col: 0 }, focus: { row: 0, col: 0 } });
        }}
        onCreateSheet={() => void handleCreateSheet()}
        onRenameSheet={(id) => void handleRenameSheet(id)}
        onMoveSheet={(id, pos) => void handleWorksheetPatch(id, { pos })}
        onDeleteSheet={(id) => void handleDeleteSheet(id)}
        onToggleFullscreen={() => setFullscreen((v) => !v)}
        onToggleToolbarCollapsed={() => setToolbarCollapsed((collapsed) => !collapsed)}
      />

      {/* Formatting & Data Toolbar */}
      {!toolbarCollapsed && (
      <SheetToolbar
        canEdit={canEdit}
        canUndo={undoStack.length > 0}
        canRedo={redoStack.length > 0}
        formatBrushActive={!!formatBrush}
        activeStyle={focusedStyle}
        isMerged={isSelectionMerged}
        filterEnabled={!!activeSheet.filter?.enabled}
        frozenRows={activeSheet.frozenRows}
        frozenCols={activeSheet.frozenCols}
        importing={importing}
        onTriggerImport={() => fileInputRef.current?.click()}
        onExport={canDownload ? handleExportXlsx : undefined}
        onOpenPrint={canDownload ? () => setPrintOpen(true) : undefined}
        onDuplicate={canDownload ? () => void handleDuplicate() : undefined}
        onUndo={() => void runUndoRedo("undo")}
        onRedo={() => void runUndoRedo("redo")}
        onToggleFormatBrush={() => setFormatBrush((cur) => (cur ? null : { ...focusedStyle }))}
        onClearFormat={() => void handleClearFormat()}
        onStylePatch={(p) => void handleStylePatch(p)}
        onToggleBorder={() => void handleToggleBorder()}
        onApplyBorderPreset={(preset, color) => void handleApplyBorderPreset(preset, color)}
        onToggleMerge={() => void handleToggleMerge()}
        onInsertRowAbove={() => void handleAxisOp({ op: "insert_row", index: selection.focus.row, count: 1 })}
        onInsertRowBelow={() => void handleAxisOp({ op: "insert_row", index: selection.focus.row + 1, count: 1 })}
        onInsertColLeft={() => void handleAxisOp({ op: "insert_col", index: selection.focus.col, count: 1 })}
        onInsertColRight={() => void handleAxisOp({ op: "insert_col", index: selection.focus.col + 1, count: 1 })}
        onDeleteRow={() => void handleAxisOp({ op: "delete_row", index: selection.focus.row, count: 1 })}
        onDeleteCol={() => void handleAxisOp({ op: "delete_col", index: selection.focus.col, count: 1 })}
        onFreezeRows={(rows, cols = activeSheet.frozenCols) => void handleWorksheetPatch(activeSheet.id, { frozenRows: rows, frozenCols: cols })}
        onToggleFilter={() => {
          if (activeSheet.filter?.enabled) {
            setFilterPopover(null);
            void handleWorksheetPatch(activeSheet.id, { filter: { enabled: false, headerRow: 0 } });
          } else {
            void handleWorksheetPatch(activeSheet.id, { filter: { enabled: true, headerRow: 0, rules: {} } });
            openColumnFilter(selection.focus.col);
          }
        }}
        onSortCol={(asc) => void handleSort(asc)}
        onOpenFind={() => setFindOpen(true)}
        activePanel={activePanel}
        unresolvedCommentCount={unresolvedCommentCount}
        onTogglePanel={handleTogglePanel}
        sparklineOpen={sparklinePopover !== null}
        onOpenSparkline={(anchor) => {
          setCellImagePopover(null);
          setAiPopover(null);
          setSparklinePopover((cur) => (cur ? null : anchor));
        }}
        cellImageOpen={cellImagePopover !== null}
        onOpenCellImage={(anchor) => {
          setSparklinePopover(null);
          setAiPopover(null);
          setCellImagePopover((cur) => (cur ? null : anchor));
        }}
        hasRowGroupInSelection={hasRowGroupInSelection}
        hasColGroupInSelection={hasColGroupInSelection}
        onToggleGroupRows={() => void handleToggleGroupAxis("row")}
        onToggleGroupCols={() => void handleToggleGroupAxis("col")}
        onCollapseToolbar={() => setToolbarCollapsed(true)}
      />
      )}

      {/* Name Box + fx + Formula Bar */}
      <div
        ref={formulaBarRef}
        data-sheet-formula-bar
        style={{ height: formulaBarHeight }}
        className="relative flex h-[34px] min-h-[34px] max-h-[min(240px,max(34px,calc(100dvh-240px)))] min-w-0 shrink-0 items-start border-b border-[#e5e6eb] bg-white text-[12px] sm:h-[30px] sm:min-h-[30px]"
      >
        <div
          data-sheet-address-wrap
          style={{ width: ROW_HEADER_WIDTH * zoom / 100 }}
          className="h-full shrink-0 border-r border-[#eef0f3]"
        >
        <input
          aria-label={("单元格名称框")}
          data-sheet-address
          value={nameBoxText}
          onChange={(e) => setNameBoxText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              const trimmedName = nameBoxText.trim().toLowerCase();
              const matchedDefined =
                definedNames.find(
                  (d) => d.name.toLowerCase() === trimmedName && d.sheetName?.toLowerCase() === activeSheet.title.toLowerCase(),
                ) ?? definedNames.find((d) => d.name.toLowerCase() === trimmedName && !d.sheetName);
              if (matchedDefined) {
                handleJumpToNamedRange(matchedDefined);
                return;
              }
              const parsed = parseRangeInput(nameBoxText);
              if (parsed) {
                const clamp = (p: SheetPoint) =>
                  normalizePointForMerge(
                    { row: Math.max(0, Math.min(activeSheet.rows.length - 1, p.row)), col: Math.max(0, Math.min(activeSheet.columns.length - 1, p.col)) },
                    mergeLookup,
                  );
                setSelection({ anchor: clamp(parsed.anchor), focus: clamp(parsed.focus) });
                gridRef.current?.focus();
              } else {
                setNameBoxText(formatSelectionAddress(selection));
              }
            }
          }}
          className="h-[33px] w-full min-w-0 px-1 text-center text-[#4b5058] outline-none focus:bg-[#f5f7ff] sm:h-[29px]"
        />
        </div>
        <div className="relative flex h-[33px] shrink-0 items-center sm:h-[29px]">
          <SheetFunctionMenu disabled={!canEdit} onSelect={(snippet) => {
            beginEdit(selection.focus, snippet, "formula");
            const openIdx = snippet.indexOf("(");
            const caretPos = openIdx >= 0 ? openIdx + 1 : snippet.length;
            setFormulaCaret(caretPos);
            requestAnimationFrame(() => {
              const input = formulaInputRef.current;
              if (input) {
                input.focus();
                input.setSelectionRange(caretPos, caretPos);
              }
            });
          }} />
        </div>
        <div ref={formulaBarWrapRef} className="relative h-full min-w-0 flex-1">
          {displayedFormulaValue.startsWith("=") && formulaHighlights.length > 0 && (
            <div
              ref={formulaHighlightRef}
              aria-hidden="true"
              className={`pointer-events-none absolute inset-0 overflow-hidden text-[#1f2329] ${formulaTextLayout}`}
            >
              {splitFormulaSegments(displayedFormulaValue, formulaHighlights).map((seg, idx) => (
                <span key={idx} style={seg.color ? { color: seg.color } : undefined}>{seg.text}</span>
              ))}
              {displayedFormulaValue.endsWith("\n") && "\u200b"}
            </div>
          )}
          <textarea
            ref={formulaInputRef}
            aria-label={("公式编辑栏")}
            data-sheet-formula
            readOnly={!canEdit}
            onCopy={(e) => { if (!canCopy) { e.preventDefault(); setStatusMessage(("该表格已禁止复制内容")); } }}
            onCut={(e) => { if (!canCopy) { e.preventDefault(); setStatusMessage(("该表格已禁止复制内容")); } }}
            value={displayedFormulaValue}
            onFocus={(e) => {
              if (canEdit && !editing) {
                beginEdit(selection.focus, focusedCell?.raw ?? "", "formula");
              }
              syncFormulaCaretFromInput(e.currentTarget, "formula", e.currentTarget.value.length);
            }}
            onChange={(e) => {
              const nextVal = e.target.value;
              setFormulaDismissed(false);
              if (!editing) {
                beginEdit(selection.focus, nextVal, "formula");
              } else {
                setEditing({ ...editing, value: nextVal });
              }
              syncFormulaCaretFromInput(e.currentTarget, "formula", nextVal.length);
            }}
            onClick={(e) => syncFormulaCaretFromInput(e.currentTarget, "formula")}
            onSelect={(e) => syncFormulaCaretFromInput(e.currentTarget, "formula")}
            onKeyUp={(e) => syncFormulaCaretFromInput(e.currentTarget, "formula")}
            onScroll={(e) => {
              if (formulaHighlightRef.current) {
                formulaHighlightRef.current.scrollTop = e.currentTarget.scrollTop;
              }
            }}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing || !editing) return;
              if (handleFormulaPopupKeyDown(e)) return;
              if (e.key === "Escape") {
                e.preventDefault();
                setEditing(null);
                requestAnimationFrame(() => gridRef.current?.focus());
              } else if (e.key === "Tab") {
                e.preventDefault();
                void commitActiveEdit().then((ok) => {
                  if (ok) {
                    moveSelection(0, e.shiftKey ? -1 : 1, false);
                    gridRef.current?.focus();
                  }
                });
              }
            }}
            onBlur={() => {
              if (editing?.source === "formula") {
                void commitActiveEdit();
              }
            }}
            className={`no-scrollbar relative block h-full w-full min-w-0 resize-none bg-transparent outline-none ${formulaTextLayout} ${
              displayedFormulaValue.startsWith("=") && formulaHighlights.length > 0
                ? "text-transparent caret-[#1f2329]"
                : "text-[#1f2329]"
            }`}
          />
        </div>
          <button
            type="button"
            aria-label="调整公式编辑栏高度"
            title="上下拖动调整公式编辑栏高度"
            data-sheet-formula-resize
            onPointerDown={(event) => {
              const bar = formulaBarRef.current;
              if (!bar || event.button !== 0 || !event.isPrimary) return;
              event.preventDefault();
              formulaResize.current = {
                pointerId: event.pointerId,
                y: event.clientY,
                height: bar.getBoundingClientRect().height,
              };
              event.currentTarget.setPointerCapture(event.pointerId);
            }}
            onPointerMove={(event) => {
              const bar = formulaBarRef.current;
              const drag = formulaResize.current;
              if (!bar || drag?.pointerId !== event.pointerId) return;
              resizeFormulaBar(bar, drag.height + event.clientY - drag.y);
            }}
            onLostPointerCapture={() => {
              formulaResize.current = null;
            }}
            onKeyDown={(event) => {
              const bar = formulaBarRef.current;
              if (!bar) return;
              if (event.key === "ArrowUp" || event.key === "ArrowDown") {
                event.preventDefault();
                const delta = event.key === "ArrowUp" ? -16 : 16;
                resizeFormulaBar(bar, bar.getBoundingClientRect().height + delta);
              } else if (event.key === "Home") {
                event.preventDefault();
                setFormulaBarHeight(undefined);
              }
            }}
          />
      </div>

      <SheetFormulaBarAutocomplete
          inspection={editing ? formulaInspection : { mode: "none" }}
          anchorRect={formulaAnchorRect}
          selectedIndex={formulaAutoIdx}
          onHoverIndex={setFormulaAutoIdx}
          onSelectFunction={handleAcceptFormulaCompletion}
        />

      <SheetConflictBar
        cellConflicts={cellConflicts}
        mergeConflict={mergeConflict}
        busy={savingCount > 0}
        onResolveCell={(cf, choice) => void handleResolveCellConflicts([cf], choice)}
        onResolveAllCells={(choice) => void handleResolveCellConflicts(cellConflicts, choice)}
        onResolveMerge={(force) => void handleResolveMergeConflict(force)}
      />

      {/* Main Grid Viewport + Optional Right Drawer */}
      <div className="relative flex min-h-0 flex-1 overflow-hidden">
      <div className="relative flex min-h-0 min-w-0 flex-1 overflow-hidden">
      <SheetGpuGridLayer
        dark={darkAppearance}
        scrollContainerRef={gridRef}
        activeSheet={activeSheet}
        visibleRows={visibleRows}
        colWidths={colWidths}
        rowHeights={rowHeights}
        rowHeaderWidth={ROW_HEADER_WIDTH}
        colHeaderHeight={COL_HEADER_HEIGHT}
        zoom={zoom}
        selection={selection}
        gridCellByKey={gridMap.cellByKey}
        activeEvalMap={activeEvalMap}
        formulaHighlights={formulaHighlights}
        collaborators={collaborators}
        userId={userId}
        role={role}
        onBackendReady={(kind) => {
          if (kind === "webgpu" || kind === "webgl2") setGpuActive(true);
        }}
      />
      <div
        ref={gridRef}
        role="grid"
        aria-label={titleText}
        aria-rowcount={activeSheet.rows.length}
        aria-colcount={activeSheet.columns.length}
        tabIndex={0}
        data-sheet-grid
        onScroll={remoteSelections.length ? scheduleGridScroll : undefined}
        onKeyDown={(e) => {
          if (e.key === "Escape" && dropdownCell) {
            setDropdownCell(null);
            return;
          }
          void handleGridKeyDown(e);
        }}
        onCopy={handleCopy}
        onPaste={(e) => void handlePaste(e)}
        onPointerUp={() => {
          selectingRef.current = false;
          if (fillingRef.current) {
            fillingRef.current = false;
            if (fillTarget) {
              void commitFillHandle(fillTarget);
              setFillTarget(null);
            }
          }
        }}
        className="relative z-[1] min-h-0 min-w-0 flex-1 select-none overflow-auto bg-transparent outline-none"
      >
        <div className="relative w-max min-w-full origin-top-left" style={zoom === 100 ? undefined : { zoom: `${zoom}%` }}>
          {/* Column Headers Row */}
          <div role="row" className="sticky top-0 z-30 flex bg-[#f5f6f7]" style={{ height: COL_HEADER_HEIGHT }}>
            <div
              className="sticky left-0 z-40 shrink-0 border-b border-r border-[#dfe2e6] bg-[#f5f6f7]"
              style={{ width: ROW_HEADER_WIDTH, height: COL_HEADER_HEIGHT }}
              onClick={() => setSelection({ anchor: { row: 0, col: 0 }, focus: { row: activeSheet.rows.length - 1, col: activeSheet.columns.length - 1 } })}
            />
            {activeSheet.columns.map((col, cIdx) => {
              if (hiddenOutlineCols.has(cIdx)) return null;
              const w = colWidths[cIdx];
              const isFrozenCol = cIdx < activeSheet.frozenCols;
              const activeCol = selection.focus.col === cIdx;
              const colFilterRule = effectiveFilter?.rules?.[String(cIdx)];
              const colFiltered = isColumnFilterActive(colFilterRule);
              const filterOpenHere = filterPopover?.col === cIdx;
              const colOutlineAnchors = getOutlineGroupsAtAnchor(activeSheet.outlineGroups, "col", cIdx);
              const colInExpandedOutline = isIndexInExpandedOutlineGroup(activeSheet.outlineGroups, "col", cIdx);
              return (
                <div
                  key={col.id}
                  ref={(el) => {
                    if (el) colHeaderRefs.current.set(cIdx, el);
                    else colHeaderRefs.current.delete(cIdx);
                  }}
                  role="columnheader"
                  data-sheet-column-header={cIdx}
                  onPointerDown={event=>{if(event.button!==0)return;event.preventDefault();if(editing)void commitActiveEdit();selectHeaderAxis("col",cIdx,event.shiftKey);}}
                  onContextMenu={event=>{event.preventDefault();event.stopPropagation();void openAxisMenu("col",cIdx,event.clientX,event.clientY);}}
                  style={{
                    width: w,
                    height: COL_HEADER_HEIGHT,
                    ...(isFrozenCol ? { position: "sticky", left: colLeftOffsets[cIdx], zIndex: 35 } : {}),
                  }}
                  className={`group/col relative flex shrink-0 items-center justify-center border-b border-r border-[#dfe2e6] text-[11px] ${
                    activeCol
                      ? "bg-ui-accent-soft font-medium text-ui-accent-strong shadow-[inset_0_2px_0_#1677ff]"
                      : "bg-[#f5f6f7] text-[#646a73]"
                  } ${cIdx === activeSheet.frozenCols - 1 ? "border-r-2 border-r-[#9eb7f5]" : ""}`}
                >
                  {colInExpandedOutline && (
                    <span aria-hidden="true" className="pointer-events-none absolute left-0 right-0 top-0 h-[2px] bg-[#1677ff]/45" />
                  )}
                  {colOutlineAnchors.length > 0 && (
                    <div className="absolute left-1 top-1/2 z-10 flex -translate-y-1/2 items-center gap-0.5">
                      {colOutlineAnchors.map((grp) => (
                        <button
                          key={grp.id}
                          type="button"
                          data-outline-toggle={grp.id}
                          data-outline-axis="col"
                          data-outline-collapsed={grp.collapsed ? "true" : "false"}
                          title={grp.collapsed ? ("展开列分组") : ("折叠列分组")}
                          aria-label={grp.collapsed ? ("展开列分组") : ("折叠列分组")}
                          onPointerDown={(e) => e.stopPropagation()}
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleToggleOutlineGroup(grp.id);
                          }}
                          className="grid size-3.5 place-items-center rounded-[2px] border border-[#c9cdd4] bg-white text-[10px] font-bold leading-none text-[#4b5058] shadow-2xs hover:border-[#1677ff] hover:text-[#1677ff]"
                        >
                          {grp.collapsed ? <Plus size={11} /> : <Minus size={11} />}
                        </button>
                      ))}
                    </div>
                  )}
                  <span>{columnName(cIdx)}</span>
                  {(activeSheet.filter?.enabled || canEdit) && (
                    <Filter size={18} role="button" tabIndex={0} aria-hidden={false} data-sheet-col-filter-btn={cIdx}
aria-label={("筛选列 " + String(columnName(cIdx)))}
aria-expanded={filterOpenHere}
onClick={(e) => {
                        e.stopPropagation();
                        const headerRect = colHeaderRefs.current.get(cIdx)?.getBoundingClientRect() ?? e.currentTarget.getBoundingClientRect();
                        openColumnFilter(cIdx, headerRect);
                      }}
onPointerDown={event=>event.stopPropagation()} onKeyDown={event=>{if(event.key==="Enter"||event.key===" "){event.preventDefault();event.stopPropagation();event.currentTarget.dispatchEvent(new MouseEvent("click",{bubbles:true}));}}} className={`absolute right-1.5 size-5 cursor-pointer p-1 outline-none transition-[color,opacity] duration-100 focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-ui-ring ${colFiltered || filterOpenHere ? "text-ui-accent opacity-100" : activeSheet.filter?.enabled || activeCol ? "text-ui-muted opacity-100 hover:text-ui-accent" : "text-ui-muted opacity-0 group-hover/col:opacity-100 hover:text-ui-accent"}`} />
                  )}
                  <span
                    role="separator"
                    aria-orientation="vertical"
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      startResizeCol(cIdx, e.clientX);
                    }}
                    className="absolute right-0 top-0 h-full w-1.5 cursor-col-resize hover:bg-[#1677ff]/50"
                  />
                </div>
              );
            })}
          </div>

          {/* Feishu Column Header Value-Checklist Filter Popover */}
          <DialogPresence>{filterPopover !== null && (() => {
            const hdrRow = Math.max(0, activeSheet.filter?.headerRow ?? 0);
            const headerCell = gridMap.cellByKey.get(`${hdrRow}:${filterPopover.col}`);
            const headerText = formatCellDisplay(headerCell?.raw ?? "", activeEvalMap[`${hdrRow}:${filterPopover.col}`], headerCell?.style).trim();
            const colLabel = headerText ? `${columnName(filterPopover.col)} · ${headerText}` : `${("列")} ${columnName(filterPopover.col)}`;
            return (
              <SheetColumnFilterPopover
                col={filterPopover.col}
                colLabel={colLabel}
                options={activeFilterOptions}
                activeRule={effectiveFilter?.rules?.[String(filterPopover.col)]}
                anchorRect={filterPopover.anchorRect}
                canSort={canEdit}
                onSort={(asc) => void handleSort(asc, filterPopover.col)}
                onApply={(vals) => handleApplyColumnFilter(filterPopover.col, vals)}
                onClose={() => setFilterPopover(null)}
              />
            );
          })()}</DialogPresence>

          {/* Visible Rows (Fenwick-virtualized for large sheets; sticky frozen rows stay mounted) */}
          {(() => {
            const renderRow = (rowIdx: number) => {
              const rowAxis = activeSheet.rows[rowIdx];
              const rh = rowHeights[rowIdx];
              const isFrozenRow = rowIdx < activeSheet.frozenRows;
              const b = selectionBoundsMemo;
              const rowOutlineAnchors = getOutlineGroupsAtAnchor(activeSheet.outlineGroups, "row", rowIdx);
              const rowInExpandedOutline = isIndexInExpandedOutlineGroup(activeSheet.outlineGroups, "row", rowIdx);
              return (
                <div
                  key={rowAxis.id}
                  role="row"
                  style={{
                    height: rh,
                    ...(isFrozenRow ? { position: "sticky", top: rowTopOffsets[rowIdx], zIndex: 25 } : {}),
                  }}
                  className={`relative flex ${gpuActive && !isFrozenRow ? "bg-transparent" : "bg-white"} ${rowIdx === activeSheet.frozenRows - 1 ? "shadow-[0_2px_0_#9eb7f5]" : ""}`}
              >
                {rowIdx >= b.top && rowIdx <= b.bottom && !editing && !(
                  selection.anchor.row === selection.focus.row &&
                  selection.anchor.col === selection.focus.col &&
                  mergeLookup.get(pointKey(selection.focus))?.kind === "master"
                ) && (
                  <span
                    aria-hidden="true"
                    data-sheet-range-outline
                    className="pointer-events-none absolute top-0 z-[4]"
                    style={{
                      left: colLeftOffsets[b.left],
                      width: colWidths.slice(b.left, b.right + 1).reduce((sum, width) => sum + width, 0),
                      height: rh,
                      borderTop: rowIdx === b.top ? "2px solid #1677ff" : undefined,
                      borderBottom: rowIdx === b.bottom ? "2px solid #1677ff" : undefined,
                      borderLeft: "2px solid #1677ff",
                      borderRight: "2px solid #1677ff",
                    }}
                  />
                )}
                {/* Row Header */}
                <div
                  role="rowheader"
                  data-sheet-row-header={rowIdx}
                  onPointerDown={event=>{if(event.button!==0)return;event.preventDefault();if(editing)void commitActiveEdit();selectHeaderAxis("row",rowIdx,event.shiftKey);}}
                  onContextMenu={event=>{event.preventDefault();event.stopPropagation();void openAxisMenu("row",rowIdx,event.clientX,event.clientY);}}
                  style={{ width: ROW_HEADER_WIDTH, height: rh }}
                  className={`sticky left-0 z-20 flex shrink-0 items-center justify-center border-b border-r border-[#dfe2e6] text-[11px] ${
                    selection.focus.row === rowIdx
                      ? "bg-ui-accent-soft font-medium text-ui-accent-strong shadow-[inset_2px_0_0_#1677ff]"
                      : "bg-[#f5f6f7] text-[#8f959e]"
                  }`}
                >
                  {rowInExpandedOutline && (
                    <span aria-hidden="true" className="pointer-events-none absolute bottom-0 left-0 top-0 w-[2px] bg-[#1677ff]/45" />
                  )}
                  {rowOutlineAnchors.length > 0 && (
                    <div className="absolute left-1 top-1/2 z-10 flex -translate-y-1/2 items-center gap-0.5">
                      {rowOutlineAnchors.map((grp) => (
                        <button
                          key={grp.id}
                          type="button"
                          data-outline-toggle={grp.id}
                          data-outline-axis="row"
                          data-outline-collapsed={grp.collapsed ? "true" : "false"}
                          title={grp.collapsed ? ("展开行分组") : ("折叠行分组")}
                          aria-label={grp.collapsed ? ("展开行分组") : ("折叠行分组")}
                          onPointerDown={(e) => e.stopPropagation()}
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleToggleOutlineGroup(grp.id);
                          }}
                          className="grid size-3.5 place-items-center rounded-[2px] border border-[#c9cdd4] bg-white text-[10px] font-bold leading-none text-[#4b5058] shadow-2xs hover:border-[#1677ff] hover:text-[#1677ff]"
                        >
                          {grp.collapsed ? <Plus size={11} /> : <Minus size={11} />}
                        </button>
                      ))}
                    </div>
                  )}
                  <span className={rowOutlineAnchors.length > 0 ? "pl-3" : undefined}>{rowIdx + 1}</span>
                  <span
                    role="separator"
                    aria-orientation="horizontal"
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      startResizeRow(rowIdx, e.clientY);
                    }}
                    className="absolute bottom-0 left-0 h-1 w-full cursor-row-resize hover:bg-[#1677ff]/50"
                  />
                </div>

                {/* Cells */}
                {activeSheet.columns.map((colAxis, colIdx) => {
                  if (hiddenOutlineCols.has(colIdx)) return null;
                  const cw = colWidths[colIdx];
                  const isFrozenCol = colIdx < activeSheet.frozenCols;
                  const point: SheetPoint = { row: rowIdx, col: colIdx };
                  const key = pointKey(point);
                  const mergeInfo = mergeLookup.get(key);

                  if (mergeInfo?.kind === "covered") {
                    return (
                      <div
                        key={colAxis.id}
                        aria-hidden="true"
                        style={{
                          width: cw,
                          height: rh,
                          ...(isFrozenCol ? { position: "sticky", left: colLeftOffsets[colIdx], zIndex: 12 } : {}),
                        }}
                        onPointerDown={() => {
                          const master = { row: mergeInfo.masterRow, col: mergeInfo.masterCol };
                          if (insertFormulaRefAtClick(master)) return;
                          setSelection({ anchor: master, focus: master });
                          gridRef.current?.focus();
                        }}
                        className="shrink-0"
                      />
                    );
                  }

                  const mergedW = mergeInfo?.kind === "master"
                    ? colWidths.slice(colIdx, colIdx + mergeInfo.colSpan).reduce((acc, x) => acc + x, 0)
                    : cw;
                  const mergedH = mergeInfo?.kind === "master"
                    ? rowHeights.slice(rowIdx, rowIdx + mergeInfo.rowSpan).reduce((acc, x) => acc + x, 0)
                    : rh;

                  const cell = gridMap.cellByKey.get(key);
                  const style = cell?.style ?? {};
                  const ev = activeEvalMap[key];
                  const cellSparkline = sparklineByCellKey.get(key);
                  const cellImage =
                    ev?.kind === "image" && isSafeSheetImageUrl(ev.url)
                      ? { url: ev.url, alt: ev.alt, mode: ev.mode ?? 1 }
                      : null;
                  const condStyle = evaluateSheetConditionalFormat(cell?.raw ?? "", ev, activeSheet.conditionalFormats, rowIdx, colIdx);
                  const visualCond = evaluateSheetVisualCondFormat(cell?.raw ?? "", ev, activeSheet.conditionalFormats, rowIdx, colIdx, visualCondBounds);
                  const dropdownRule = canEdit ? findSheetDropdown(activeSheet.validations, rowIdx, colIdx) : null;
                  const valState = evaluateSheetValidation(cell?.raw ?? "", activeSheet.validations, rowIdx, colIdx);
                  const protState = isSheetCellProtected(activeSheet.protectedRanges, rowIdx, colIdx, userId, role);
                  const cellUnresolvedComments = unresolvedCommentsByCellKey.get(key);
                  const isDropdownOpen =
                    dropdownCell?.sheetId === activeSheet.id && dropdownCell.row === rowIdx && dropdownCell.col === colIdx;
                  const isSel = rowIdx >= b.top && rowIdx <= b.bottom && colIdx >= b.left && colIdx <= b.right;
                  const isFocus = selection.focus.row === rowIdx && selection.focus.col === colIdx;
                  const isEditingCell = editing?.sheetId === activeSheet.id && editing.source === "cell" && editing.point.row === rowIdx && editing.point.col === colIdx;
                  const refHighlight = formulaHighlights.find((h) => rowIdx >= h.top && rowIdx <= h.bottom && colIdx >= h.left && colIdx <= h.right);
                  const remoteMatches = remoteSelections
                    .filter(({ bounds: rb }) => rowIdx >= rb.top && rowIdx <= rb.bottom && colIdx >= rb.left && colIdx <= rb.right);
                  const primaryRemote = remoteMatches[0] ?? null;
                  const remoteBadgeOwner = remoteMatches.find(({ bounds: rb }) => rowIdx === rb.top && colIdx === rb.left) ?? null;
                  const remoteBadgeTop = (() => {
                    const viewportTop = rowTopOffsets[rowIdx] - (isFrozenRow ? 0 : (gridRef.current?.scrollTop ?? 0) / Math.max(0.25, zoom / 100));
                    const headerBottom = isFrozenRow ? COL_HEADER_HEIGHT : (rowTopOffsets[activeSheet.frozenRows] ?? COL_HEADER_HEIGHT);
                    return viewportTop - headerBottom < 18 ? Math.max(2, headerBottom - viewportTop + 2) : -16;
                  })();

                  const cellBottom = rowIdx + (mergeInfo?.kind === "master" ? mergeInfo.rowSpan : 1) - 1;
                  const cellRight = colIdx + (mergeInfo?.kind === "master" ? mergeInfo.colSpan : 1) - 1;

                  const displayValue = formattedCellDisplays.get(key) ?? "";
                  const alignClass = style.align === "center"
                    ? "text-center"
                    : style.align === "right" || (!style.align && ev?.kind === "number")
                      ? "text-right"
                      : "text-left";
                  const showFillHandle = canEdit && !editing && rowIdx === b.bottom && colIdx === b.right;

                  const effectiveBg = condStyle?.bg || style.bg;
                  const rawColor = condStyle?.color || style.color || "#1f2329";
                  const selectedDarkCell = darkAppearance && isSel && !isFocus;
                  const effectiveColor = darkAppearance && (!effectiveBg || selectedDarkCell)
                    ? (["#1f2329", "#000000", "#000", "black"].includes(rawColor)
                      ? "#e8eaed" : `color-mix(in srgb, ${rawColor} 65%, #ffffff)`)
                    : rawColor;
                  const effectiveBold = !!(condStyle?.bold || style.bold);

                  const cellBg = refHighlight
                    ? `${refHighlight.color}12`
                    : isSel && !isFocus && mergeInfo?.kind !== "master"
                      ? (darkAppearance ? "#172f4a" : "#e6f4ff")
                      : effectiveBg || (darkAppearance ? "#18191b" : protState.blocked ? "#fafbfc" : "#ffffff");

                  // Sticky panes are composited independently from the fixed GPU
                  // canvas. Keep fills and outlines with their DOM text whenever
                  // freezing is enabled, including cells in the scrolling pane.
                  const gpuCell = gpuActive && activeSheet.frozenRows === 0 && activeSheet.frozenCols === 0 && !isEditingCell && mergeInfo?.kind !== "master";
                  return (
                    <div
                      key={colAxis.id}
                      role="gridcell"
                      aria-label={sheetAddress(point)}
                      aria-selected={isSel}
                      data-sheet-cell={key}
                      data-sheet-cond-bg={condStyle?.bg || visualCond?.colorScaleBg || undefined}
                      data-sheet-protected={protState.protected ? (protState.blocked ? "blocked" : "allowed") : undefined}
                      style={{
                        width: cw,
                        height: rh,
                        ...(isFrozenCol ? { position: "sticky", left: colLeftOffsets[colIdx], zIndex: 15 } : {}),
                      }}
                      className={`relative shrink-0 ${colIdx === activeSheet.frozenCols - 1 ? "border-r-2 border-r-[#9eb7f5]" : ""}`}
                    >
                      {!gpuCell && !isEditingCell && isFocus && (
                        <span
                          aria-hidden="true"
                          data-sheet-selection-outline
                          className="pointer-events-none absolute left-0 top-0 z-[4]"
                          style={{
                            width: mergedW,
                            height: mergedH,
                            borderTop: isFocus || rowIdx === b.top ? "2px solid #1677ff" : undefined,
                            borderBottom: isFocus || cellBottom === b.bottom ? "2px solid #1677ff" : undefined,
                            borderLeft: isFocus || colIdx === b.left ? "2px solid #1677ff" : undefined,
                            borderRight: isFocus || cellRight === b.right ? "2px solid #1677ff" : undefined,
                          }}
                        />
                      )}
                      <div
                        style={{
                          width: mergedW,
                          height: mergedH,
                          backgroundColor: gpuCell ? "transparent" : cellBg,
                          color: effectiveColor,
                          fontFamily: style.fontFamily || undefined,
                          fontSize: style.fontSize ? `${style.fontSize}px` : "12px",
                          fontWeight: effectiveBold ? 600 : undefined,
                          fontStyle: style.italic ? "italic" : undefined,
                          textDecoration: [style.underline ? "underline" : "", style.strike ? "line-through" : ""].filter(Boolean).join(" ") || undefined,
                          borderTop: !gpuCell && style.borders?.top ? `1px solid ${style.borders.color || "#9aa0a6"}` : undefined,
                          borderRight: !gpuCell && style.borders?.right ? `1px solid ${style.borders.color || "#9aa0a6"}` : undefined,
                          borderBottom: !gpuCell && style.borders?.bottom ? `1px solid ${style.borders.color || "#9aa0a6"}` : undefined,
                          borderLeft: !gpuCell && style.borders?.left ? `1px solid ${style.borders.color || "#9aa0a6"}` : undefined,
                          zIndex: isDropdownOpen ? 30 : mergeInfo?.kind === "master" ? 3 : isFocus ? 2 : refHighlight || primaryRemote ? 1 : undefined,
                        }}
                        onPointerDown={(e) => {
                          if (e.button !== 0 || isEditingCell) return;
                          setDropdownCell(null);
                          setSelectedChartId(null);
                          if (insertFormulaRefAtClick(point)) {
                            e.preventDefault();
                            return;
                          }
                          if (e.pointerType !== "touch") e.preventDefault();
                          if (editing) {
                            void commitActiveEdit();
                          }
                          if (formatBrush && canEdit) {
                            const brush = formatBrush;
                            setFormatBrush(null);
                            void commitCellEdits([{ row: rowIdx, col: colIdx, style: brush }]);
                            setSelection({ anchor: point, focus: point });
                            gridRef.current?.focus();
                            return;
                          }
                          setStatusMessage("");
                          selectingRef.current = true;
                          setSelection(e.shiftKey ? { ...selection, focus: point } : { anchor: point, focus: point });
                          gridRef.current?.focus({ preventScroll: true });
                        }}
                        onPointerEnter={(e) => {
                          if (fillingRef.current) {
                            setFillTarget(point);
                          } else if (selectingRef.current && e.buttons) {
                            queueSelectionPoint(point);
                          }
                        }}
                        onDoubleClick={() => {
                          if (canEdit) beginEdit(point, undefined, "cell");
                        }}
                        onContextMenu={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          if (!selected(selection, point)) {
                            setSelection({ anchor: point, focus: point });
                          }
                          const menuW = 208;
                          const menuH = 264;
                          const vw = typeof window !== "undefined" ? window.innerWidth : 1280;
                          const vh = typeof window !== "undefined" ? window.innerHeight : 800;
                          setCellContextMenu({
                            x: Math.max(8, Math.min(e.clientX, vw - menuW - 8)),
                            y: Math.max(8, Math.min(e.clientY, vh - menuH - 8)),
                            row: rowIdx,
                            col: colIdx,
                          });
                        }}
                        className={`absolute left-0 top-0 flex items-center border-b border-r px-1.5 ${
                          isEditingCell ? "border-transparent" : "border-[#dee0e3]"
                        }`}
                      >
                        {mergeInfo?.kind === "master" && !isFocus && !isEditingCell && !refHighlight &&
                          rowIdx <= b.bottom && cellBottom >= b.top && colIdx <= b.right && cellRight >= b.left && (
                          <span
                            aria-hidden="true"
                            data-sheet-merged-selection-fill
                            className="pointer-events-none absolute z-0 bg-[#1677ff]/10"
                            style={{
                              left: colWidths.slice(colIdx, Math.max(colIdx, b.left)).reduce((sum, width) => sum + width, 0),
                              top: rowHeights.slice(rowIdx, Math.max(rowIdx, b.top)).reduce((sum, height) => sum + height, 0),
                              width: colWidths.slice(Math.max(colIdx, b.left), Math.min(cellRight, b.right) + 1).reduce((sum, width) => sum + width, 0),
                              height: rowHeights.slice(Math.max(rowIdx, b.top), Math.min(cellBottom, b.bottom) + 1).reduce((sum, height) => sum + height, 0),
                            }}
                          />
                        )}
                        {!gpuCell && remoteMatches.map(({collab, bounds: rb}) => {
                          const edge = "1.5px dashed " + colorFor(collab.userId - 1);
                          return <span key={collab.userId} data-remote-collab-outline={collab.userId} aria-hidden="true" className="pointer-events-none absolute inset-0 z-[2]" style={{
                            borderTop: rowIdx === rb.top ? edge : undefined,
                            borderBottom: rowIdx === rb.bottom ? edge : undefined,
                            borderLeft: colIdx === rb.left ? edge : undefined,
                            borderRight: colIdx === rb.right ? edge : undefined,
                          }}/>;
                        })}
                        {!gpuCell && refHighlight && (
                          <span
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-0"
                            style={{
                              borderTop: rowIdx === refHighlight.top ? `1.5px dashed ${refHighlight.color}` : undefined,
                              borderBottom: rowIdx === refHighlight.bottom ? `1.5px dashed ${refHighlight.color}` : undefined,
                              borderLeft: colIdx === refHighlight.left ? `1.5px dashed ${refHighlight.color}` : undefined,
                              borderRight: colIdx === refHighlight.right ? `1.5px dashed ${refHighlight.color}` : undefined,
                            }}
                          />
                        )}
                        {visualCond?.colorScaleBg && !isEditingCell && !(isSel && !isFocus) && !refHighlight && (
                          <span
                            aria-hidden="true"
                            data-sheet-cond-colorscale={visualCond.colorScaleBg}
                            className={`pointer-events-none absolute z-0 ${isFocus ? "inset-[2px]" : "inset-[1px]"}`}
                            style={{ backgroundColor: visualCond.colorScaleBg }}
                          />
                        )}
                        {visualCond?.dataBar && visualCond.dataBar.percent > 0 && !isEditingCell && (
                          <span
                            aria-hidden="true"
                            data-sheet-cond-databar={String(visualCond.dataBar.percent)}
                            className="pointer-events-none absolute bottom-[3px] left-[2px] top-[3px] z-0 rounded-[2px]"
                            style={{
                              width: `calc(${visualCond.dataBar.percent}% - 4px)`,
                              backgroundColor: visualCond.dataBar.fillColor,
                              borderLeft: `2px solid ${visualCond.dataBar.barColor}`,
                            }}
                          />
                        )}
                        {isEditingCell ? (
                          <input
                            ref={cellInputRef}
                            aria-label={("编辑 " + String(sheetAddress(point)))}
                            value={editing.value}
                            onCopy={(evCopy) => { if (!canCopy) { evCopy.preventDefault(); setStatusMessage(("该表格已禁止复制内容")); } }}
                            onCut={(evCut) => { if (!canCopy) { evCut.preventDefault(); setStatusMessage(("该表格已禁止复制内容")); } }}
                            onChange={(evChange) => {
                              setFormulaDismissed(false);
                              setEditing({ ...editing, value: evChange.target.value });
                              syncFormulaCaretFromInput(evChange.currentTarget, "cell", evChange.target.value.length);
                            }}
                            onClick={(evClick) => syncFormulaCaretFromInput(evClick.currentTarget, "cell")}
                            onSelect={(evSel) => syncFormulaCaretFromInput(evSel.currentTarget, "cell")}
                            onKeyUp={(evUp) => syncFormulaCaretFromInput(evUp.currentTarget, "cell")}
                            onKeyDown={(evKey) => {
                              evKey.stopPropagation();
                              if (evKey.nativeEvent.isComposing) return;
                              if (handleFormulaPopupKeyDown(evKey)) return;
                              if (evKey.key === "Escape") {
                                evKey.preventDefault();
                                setEditing(null);
                                gridRef.current?.focus();
                              } else if (evKey.key === "Enter" || evKey.key === "Tab") {
                                evKey.preventDefault();
                                void commitActiveEdit().then((ok) => {
                                  if (ok) {
                                    moveSelection(evKey.key === "Enter" ? (evKey.shiftKey ? -1 : 1) : 0, evKey.key === "Tab" ? (evKey.shiftKey ? -1 : 1) : 0, false);
                                    gridRef.current?.focus();
                                  }
                                });
                              }
                            }}
                            onBlur={() => {
                              if (editing?.source === "cell") void commitActiveEdit();
                            }}
                            style={{ width: mergedW, height: mergedH }}
                            className="absolute left-0 top-0 z-[2] select-text border-2 border-[#1677ff] bg-white px-1 text-[12px] text-[#1f2329] outline-none"
                          />
                        ) : visualCond?.component ? (
                          <SheetCellComponent
                            kind={visualCond.component.kind}
                            value={visualCond.component.value}
                            onSelect={() => setSelection({ anchor: point, focus: point })}
                            onChange={canEdit && !protState.blocked && !cell?.raw.startsWith("=") ? (value) => {
                              void commitCellEdits([{ row: rowIdx, col: colIdx, raw: String(value), expectedRevision: cell?.revision ?? 0 }]);
                            } : undefined}
                          />
                        ) : cellSparkline ? (
                          <div className="relative z-[1] flex h-full w-full items-center py-0.5">
                            <SheetSparklineSvg
                              sparklineId={cellSparkline.id}
                              type={cellSparkline.type}
                              values={extractSparklineValues(activeEvalMap, gridMap.cellByKey, cellSparkline)}
                              color={cellSparkline.color}
                              negativeColor={cellSparkline.negativeColor}
                              showMarkers={cellSparkline.showMarkers}
                            />
                          </div>
                        ) : cellImage ? (
                          <div className="relative z-[1] flex h-full w-full items-center justify-center overflow-hidden py-0.5">
                            <img
                              src={cellImage.url}
                              alt={cellImage.alt || ""}
                              data-sheet-cell-image={key}
                              draggable={false}
                              onClick={(evImg) => {
                                evImg.stopPropagation();
                                setPreviewCellImage({ url: cellImage.url, alt: cellImage.alt, point });
                              }}
                              className={`max-h-full max-w-full cursor-zoom-in rounded-[2px] ${
                                cellImage.mode === 2
                                  ? "h-full w-full object-fill"
                                  : cellImage.mode === 3
                                    ? "object-none"
                                    : "h-full w-full object-contain"
                              }`}
                            />
                          </div>
                        ) : (
                          <span
                            className={`relative z-[1] block w-full ${dropdownRule && !protState.blocked ? "pr-7" : ""} ${style.wrap ? "whitespace-normal break-words leading-tight" : "truncate"} ${alignClass} ${ev?.kind === "error" ? "text-[#d83931]" : ""}`}
                          >
                            {dropdownRule && (dropdownRule.multiple || dropdownRule.showColors !== false) && dropdownValues(cell?.raw ?? "", dropdownRule).length > 0 && dropdownValues(cell?.raw ?? "", dropdownRule).every(value => dropdownRule.options?.includes(value)) ? (
                              <span className="flex min-w-0 items-center gap-1 overflow-hidden">
                                {dropdownValues(cell?.raw ?? "", dropdownRule).map((value, index) => <span key={`${value}-${index}`} className="max-w-full shrink-0 truncate rounded-full px-1.5 py-0.5 text-[11px] leading-3 text-[#1c2024]" style={{ backgroundColor: dropdownColor(dropdownRule, value) ?? "var(--slate-3)" }}>{value}</span>)}
                              </span>
                            ) : displayValue}
                          </span>
                        )}
                        {!valState.valid && !isEditingCell && (
                          <span
                            data-sheet-cell-invalid={key}
                            title={valState.message}
                            className="pointer-events-none absolute left-0 top-0 z-10 size-0 border-r-[7px] border-t-[7px] border-r-transparent border-t-[#d83931]"
                          />
                        )}
                        {protState.protected && isFocus && !isEditingCell && (
                          <span
                            data-sheet-cell-lock={key}
                            title={protState.rule?.description || ("受保护区域")}
                            className="pointer-events-none absolute left-0.5 top-0.5 z-10 text-[#d46b08]/80"
                          >
                            <Lock size={9} />
                          </span>
                        )}
                        {cellUnresolvedComments && cellUnresolvedComments.length > 0 && !isEditingCell && (
                          <button
                            type="button"
                            title={(String(cellUnresolvedComments.length) + " 条单元格评论")}
                            aria-label={("查看 " + String(sheetAddress(point)) + " 评论")}
                            data-sheet-cell-comment-badge={key}
                            onPointerDown={(evBtn) => evBtn.stopPropagation()}
                            onClick={(evBtn) => {
                              evBtn.stopPropagation();
                              setSelection({ anchor: point, focus: point });
                              setActivePanel("comments");
                            }}
                            className="absolute right-0 top-0 z-10 size-0 border-l-[8px] border-t-[8px] border-l-transparent border-t-[#ff8800]"
                          />
                        )}
                        {dropdownRule && !protState.blocked && !isEditingCell && (
                          <>
                            <ChevronDown
                              size={16}
                              role="button"
                              tabIndex={0}
                              aria-hidden={false}
                              aria-label="选择下拉选项"
                              aria-haspopup="listbox"
                              aria-expanded={isDropdownOpen}
                              data-sheet-cell-dropdown-btn={key}
                              data-sheet-cell-dropdown-trigger
                              onKeyDown={event => {
                                if (event.key === "Enter" || event.key === " ") {
                                  event.preventDefault();
                                  event.stopPropagation();
                                  event.currentTarget.dispatchEvent(new MouseEvent("click", { bubbles: true }));
                                }
                              }}
                              onPointerDown={event => event.stopPropagation()}
                              onClick={event => {
                                event.stopPropagation();
                                setSelection({ anchor: point, focus: point });
                                setDropdownCell(current => current && current.sheetId === activeSheet.id && current.row === rowIdx && current.col === colIdx ? null : { sheetId: activeSheet.id, row: rowIdx, col: colIdx });
                              }}
                              className={`absolute right-0.5 top-1/2 z-10 size-5 -translate-y-1/2 cursor-pointer p-0.5 outline-none transition-colors duration-100 hover:text-[#4096ff] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ui-ring ${isDropdownOpen ? "rotate-180 text-[#4096ff]" : "text-[#8f959e]"}`}
                            />
                            <MenuPresence>{isDropdownOpen && (
                              <div
                                role="listbox"
                                aria-multiselectable={dropdownRule.multiple || undefined}
                                aria-label="下拉选项"
                                data-sheet-dropdown-menu={key}
                                onPointerDown={(evMenu) => evMenu.stopPropagation()}
                                className="folio-menu absolute left-0 top-full z-50 mt-0.5 max-h-48 min-w-[120px] overflow-y-auto bg-ui-panel"
                              >
                                {(dropdownRule.options ?? []).map((opt) => {
                                  const isSelected = dropdownValues(cell?.raw ?? "", dropdownRule).includes(opt);
                                  const color = dropdownColor(dropdownRule, opt);
                                  return (
                                    <button
                                      key={opt}
                                      type="button"
                                      role="option"
                                      aria-selected={isSelected}
                                      data-sheet-dropdown-option={opt}
                                      disabled={dropdownSaving}
                                      onClick={async () => {
                                        if (!dropdownRule.multiple) setDropdownCell(null);
                                        const current = dropdownValues(cell?.raw ?? "", dropdownRule).filter(value => dropdownRule.options?.includes(value));
                                        const raw = dropdownRule.multiple ? (current.includes(opt) ? current.filter(value => value !== opt) : [...current, opt]).join("\n") : opt;
                                        setDropdownSaving(true);
                                        try { await commitCellEdits([{ row: rowIdx, col: colIdx, raw }]); }
                                        finally { setDropdownSaving(false); }
                                      }}
                                      className={`${menuItem} text-left`}
                                    >
                                      {dropdownRule.multiple && (
                                        <span aria-hidden className={`grid size-3.5 shrink-0 place-items-center rounded border ${isSelected ? "border-ui-accent bg-ui-accent text-white" : "border-ui-border-strong"}`}>
                                          {isSelected && <Check size={12} />}
                                        </span>
                                      )}
                                      <span className={color ? "truncate rounded-full px-1.5" : "truncate"} style={{ backgroundColor: color }}>
                                        {opt}
                                      </span>
                                    </button>
                                  );
                                })}
                              </div>
                            )}</MenuPresence>
                          </>
                        )}
                        {remoteBadgeOwner && (
                          <span
                            data-remote-collab-badge={remoteBadgeOwner.collab.userId}
                            data-remote-collab-editing={remoteBadgeOwner.collab.editing ? "true" : undefined}
                            className="pointer-events-none absolute left-0 z-30 whitespace-nowrap rounded px-1 text-[10px] text-white"
                            style={{ top: remoteBadgeTop, backgroundColor: colorFor(remoteBadgeOwner.collab.userId - 1) }}
                          >
                            {remoteBadgeOwner.collab.editing
                              ? `${remoteBadgeOwner.collab.name} · ${("编辑中")}`
                              : remoteBadgeOwner.collab.name}
                          </span>
                        )}
                        {showFillHandle && (
                          <span
                            data-sheet-fill-handle
                            title={("向下或向右拖拽填充")}
                            onPointerDown={(evHandle) => {
                              evHandle.stopPropagation();
                              evHandle.preventDefault();
                              fillingRef.current = true;
                              setFillTarget(point);
                            }}
                            className="absolute -bottom-[3px] -right-[3px] z-20 size-2 cursor-crosshair border border-white bg-[#1677ff]"
                          />
                        )}
                      </div>
                    </div>
                  );
                })}
                </div>
              );
            };
            return (
              <>
                <SheetVirtualRows gridRef={gridRef} visibleRows={visibleRows} rowHeights={rowHeights} frozenRows={activeSheet.frozenRows} zoom={zoom} renderRow={renderRow} />
              </>
            );
          })()}
          <SheetChartOverlay
            sheet={activeSheet}
            evalMap={activeEvalMap}
            canEdit={canEdit}
            selectedChartId={selectedChartId}
            onSelectChart={(chart) => setSelectedChartId(chart.id)}
            onEditChart={(chart) => {
              setSelectedChartId(chart.id);
              setActivePanel("charts");
            }}
            onUpdateChart={async (updated) => {
              const cur = activeSheet.charts ?? [];
              const saved = await handleWorksheetPatch(activeSheet.id, { charts: cur.map((c) => (c.id === updated.id ? updated : c)) });
              if (!saved) return false;
              return qc.getQueryData<SheetSnapshot>(workbookQueryKey)?.sheets.find(sheet => sheet.id === activeSheet.id)?.charts?.find(chart => chart.id === updated.id) ?? false;
            }}
            onDeleteChart={(chartId) => {
              const cur = activeSheet.charts ?? [];
              if (selectedChartId === chartId) setSelectedChartId(null);
              void handleUpdateCharts(cur.filter((c) => c.id !== chartId));
            }}
          />
        </div>
      </div>
      </div>

      <SheetPanelDrawer open={!!activePanel} wide={activePanel === "pivot"} onClose={() => setActivePanel(null)}>
        {activePanel && (
            <SheetSidePanel
              sheetId={sheetId}
              mode={activePanel}
              onChangeMode={setActivePanel}
              onClose={() => setActivePanel(null)}
              sheets={sheets}
              activeSheet={activeSheet}
              evaluatedWorkbook={evaluatedWorkbook}
              selectionBoundsRect={selectionBoundsMemo}
              focusedPoint={selection.focus}
              userId={userId}
              role={role}
              canEdit={canEdit}
              canComment={canComment}
              comments={allComments}
              rowPosById={gridMap.rowPosById}
              colPosById={gridMap.colPosById}
              shareMembers={sharesQuery.data?.members ?? []}
              editingChartId={selectedChartId}
              onSelectEditingChart={setSelectedChartId}
              onSelectRange={(rect) => {
                setSelection({ anchor: { row: rect.top, col: rect.left }, focus: { row: rect.bottom, col: rect.right } });
              }}
              onOpenDropdown={() => {
          const rule = findSheetDropdown(activeSheet.validations, selection.focus.row, selection.focus.col);
          const single = selection.anchor.row === selection.focus.row && selection.anchor.col === selection.focus.col;
          setDropdownEditor({ sheetId: activeSheet.id, range: single && rule ? { top: rule.top, left: rule.left, bottom: rule.bottom, right: rule.right } : selectionBoundsMemo, rule });
        }}
              onUpdateValidations={handleUpdateValidations}
              onEditDropdown={rule => setDropdownEditor({ sheetId: activeSheet.id, range: { top: rule.top, left: rule.left, bottom: rule.bottom, right: rule.right }, rule })}
              onUpdateCondFormats={handleUpdateCondFormats}
              onUpdateProtectedRanges={handleUpdateProtectedRanges}
              onUpdateCharts={handleUpdateCharts}
              onUpdatePivotTables={handleUpdatePivotTables}
              onMaterializePivot={handleMaterializePivot}
              onCreateComment={handleCreateComment}
              onToggleResolveComment={handleToggleResolveComment}
              onDeleteComment={handleDeleteComment}
              definedNames={definedNames}
              onUpdateDefinedNames={handleUpdateDefinedNames}
              onJumpToNamedRange={handleJumpToNamedRange}
              onVersionRestored={handleVersionRestored}
              onVersionSaved={(v) => setStatusMessage(("已保存版本「" + String(v.label) + "」"))}
            />
        )}
      </SheetPanelDrawer>
      </div>

      {/* Empty-sheet Floating Feishu Template Gallery */}
      {canEdit && !hasAnyContent && !templateHidden && (() => {
        const q = templateQuery.trim().toLowerCase();
        const filteredTemplates = q
          ? SHEET_STARTER_TEMPLATES.filter((tpl) => (tpl.name).toLowerCase().includes(q) || (tpl.tag).toLowerCase().includes(q))
          : SHEET_STARTER_TEMPLATES;
        return (
          <div
            className="pointer-events-none absolute inset-x-0 bottom-12 z-20 flex justify-center px-3 sm:px-4"
            data-sheet-templates
          >
            <div className="pointer-events-auto max-h-[55dvh] w-full max-w-[660px] overflow-y-auto rounded-xl bg-white/95 p-3 shadow-sm backdrop-blur-[2px] sm:max-h-none sm:overflow-visible sm:bg-white/90 sm:shadow-none">
              <div className="mb-3 flex items-center justify-between gap-2 sm:gap-3">
                <div className="flex h-8 min-w-0 flex-1 items-center gap-1.5 rounded-md border border-[#dee0e3] bg-white px-2.5 text-[12px] text-[#8f959e] focus-within:border-[#1677ff] sm:w-64 sm:flex-none">
                  <Search size={13} className="shrink-0" />
                  <input
                    value={templateQuery}
                    onChange={(e) => setTemplateQuery(e.target.value)}
                    placeholder={("输入关键词搜索模板")}
                    aria-label={("输入关键词搜索模板")}
                    className="w-full bg-transparent text-[#1f2329] outline-none placeholder:text-[#8f959e]"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setTemplateHidden(true)}
                  className="shrink-0 rounded px-2 py-1 text-[12px] text-[#646a73] hover:bg-[#f2f3f5] hover:text-[#1f2329]"
                >
                  {("隐藏")}
                </button>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                {filteredTemplates.map((tpl, idx) => {
                  const accent = idx === 0 ? "#4e83fd" : idx === 1 ? "#f7b500" : "#34c759";
                  const headers = tpl.cells.filter((c) => c.row === 0).slice(0, 3);
                  const previewRows = [1, 2, 3];
                  return (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => void handleApplyTemplate(tpl)}
                      className="group flex flex-col rounded-xl border border-[#e5e6eb] bg-white p-3 text-left shadow-[0_4px_16px_rgba(31,35,41,0.06)] transition-all hover:-translate-y-0.5 hover:border-[#1677ff] hover:shadow-[0_6px_20px_rgba(51,112,255,0.12)]"
                    >
                      <div className="mb-2 flex items-center justify-between gap-2">
                        <span className="truncate text-[13px] font-medium text-[#1f2329] group-hover:text-[#1677ff]">{(tpl.name)}</span>
                        <span className="shrink-0 rounded bg-[#f2f3f5] px-1.5 py-0.5 text-[10px] text-[#646a73]">{(tpl.tag)}</span>
                      </div>
                      <div className="overflow-hidden rounded-md border border-[#eceef2] bg-[#fafbfc]">
                        <div className="grid grid-cols-3 gap-px px-1.5 py-1 text-[8px] font-medium text-white" style={{ backgroundColor: accent }}>
                          {headers.map((h, hi) => (
                            <span key={hi} className="truncate">{h.raw}</span>
                          ))}
                        </div>
                        {previewRows.map((r) => (
                          <div key={r} className="grid grid-cols-3 gap-1 border-t border-[#eff0f1] bg-white px-1.5 py-1">
                            {[0, 1, 2].map((c) => (
                              <span
                                key={c}
                                className="h-1.5 rounded-full"
                                style={{
                                  width: c === 0 ? "85%" : c === 1 ? "62%" : "70%",
                                  backgroundColor: r === 1 && c === 0 ? "#d0d7e2" : "#e5e6eb",
                                }}
                              />
                            ))}
                          </div>
                        ))}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        );
      })()}

      {/* Bottom Status & Aggregation Bar */}
      <footer data-sheet-footer className="flex h-8 min-w-0 shrink-0 items-center justify-between gap-2 border-t border-ui-border bg-ui-panel px-3 text-[11px] text-ui-muted">
        <span role={errorMessage ? "alert" : undefined} className={`min-w-0 truncate ${errorMessage ? "text-[#d83931]" : statusMessage ? "text-[#1677ff]" : ""}`}>
          {errorMessage || statusMessage || `${activeSheet.title} · ${activeSheet.rows.length} 行 × ${activeSheet.columns.length} 列`}
        </span>
        <div className="flex min-w-0 items-center gap-2">
          {selectionSummary && <div className="mobile-scroll-x min-w-0"><SheetSelectionStatsBar stats={selectionSummary} /></div>}
          <Select
            ariaLabel="外观"
            value={appearance}
            onChange={setAppearance}
            options={[{ value: "light", label: "浅色" }, { value: "dark", label: "深色" }, { value: "system", label: "跟随系统" }]}
            className="h-6 min-w-0 shrink-0 gap-1 border-transparent bg-transparent px-1 text-[11px]"
          />
          <div className="flex shrink-0 items-center gap-0.5 border-l border-ui-border pl-1">
            <PanelIconButton aria-label="缩小" disabled={zoom <= 75} onClick={() => setZoom(z => Math.max(75, z - 25))}><Minus /></PanelIconButton>
            <button type="button" aria-label="恢复到 100% 缩放" title="恢复到 100% 缩放" onClick={() => setZoom(100)} className="h-6 min-w-10 rounded px-1 tabular-nums hover:bg-ui-hover focus-visible:outline-2 focus-visible:outline-ui-ring">{zoom}%</button>
            <PanelIconButton aria-label="放大" disabled={zoom >= 150} onClick={() => setZoom(z => Math.min(150, z + 25))}><Plus /></PanelIconButton>
          </div>
        </div>
      </footer>

      {/* Find & Replace Dialog */}
      <DialogPresence>{findOpen && (
        <DialogSurface className="fixed right-2 top-28 z-50 w-[min(18rem,calc(100vw-16px))] rounded-lg border border-[#dee0e3] bg-white p-3.5 shadow-xl sm:right-6 sm:top-36 sm:w-72" role="dialog" aria-label={("查找和替换")}>
          <div className="flex items-center justify-between text-[13px] font-medium">
            <span>{("查找和替换")}</span>
            <button type="button" onClick={() => setFindOpen(false)}><X size={15} /></button>
          </div>
          <div className="mt-2.5 grid gap-2">
            <input
              autoFocus
              placeholder={("查找内容")}
              value={findQuery}
              onChange={(e) => setFindQuery(e.target.value)}
              className={`${inputControl} `}
            />
            {canEdit && (
              <input
                placeholder={("替换为")}
                value={replaceText}
                onChange={(e) => setReplaceText(e.target.value)}
                className={`${inputControl} `}
              />
            )}
          </div>
          <div className="mt-3 flex justify-end gap-2 text-[12px]">
            <button
              type="button"
              onClick={() => {
                if (!findQuery) return;
                for (let r = 0; r < activeSheet.rows.length; r++) {
                  for (let c = 0; c < activeSheet.columns.length; c++) {
                    if ((gridMap.cellByKey.get(`${r}:${c}`)?.raw ?? "").includes(findQuery)) {
                      setSelection({ anchor: { row: r, col: c }, focus: { row: r, col: c } });
                      return;
                    }
                  }
                }
                setStatusMessage(("未找到匹配的单元格内容"));
              }}
              className="rounded border px-2.5 py-1 hover:bg-[#f2f3f5]"
            >
              {("查找下一个")}
            </button>
            {canEdit && (
              <button type="button" onClick={() => void handleFindReplaceAll()} className={`${formButton} ${primaryButton} `}>
                {("全部替换")}
              </button>
            )}
          </div>
        </DialogSurface>
      )}</DialogPresence>

      {/* Multi-sheet XLSX Import Preview Dialog */}
      <DialogPresence>{pendingImport && (
        <DialogBackdrop className="fixed inset-0 z-50 grid place-items-center bg-black/35 p-4" role="presentation">
          <DialogSurface role="dialog" aria-modal="true" aria-labelledby="sheet-import-confirm-title" className="w-full max-w-md rounded-lg bg-white p-5 shadow-xl">
            <h2 id="sheet-import-confirm-title" className="text-[16px] font-semibold">{("确认导入 XLSX 到当前工作簿")}</h2>
            <p className="mt-2 break-all text-[13px] text-[#646a73]">{pendingImport.filename}</p>
            <p className="mt-2 text-[13px] text-[#1f2329]">
              {("共解析 " + String(pendingImport.sheets.sheets.length) + " 个工作表、" + String(pendingImport.sheets.cellCount) + " 个非空单元格，导入将替换当前工作簿全部工作表并自动保存。")}
            </p>
            {pendingImport.sheets.warnings.length > 0 && (
              <div className="mt-3 rounded bg-[#fff7e6] p-2.5 text-[12px] text-[#8a5a00]">
                {pendingImport.sheets.warnings.map((w) => <p key={w}>{w}</p>)}
              </div>
            )}
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" onClick={() => setPendingImport(null)} className="rounded border px-3 py-1.5 text-[13px]">{("取消")}</button>
              <button type="button" onClick={() => void handleConfirmXlsxImport()} className={`${formButton} ${primaryButton} `}>{("确认导入")}</button>
            </div>
          </DialogSurface>
        </DialogBackdrop>
      )}</DialogPresence>

      <SheetAxisMenu target={axisContextMenu} canEdit={canEdit} totalCount={axisContextMenu?.axis==="row"?activeSheet.rows.length:activeSheet.columns.length} frozen={axisContextMenu?.axis==="row"?activeSheet.frozenRows:activeSheet.frozenCols} grouped={axisContextMenu?.axis==="row"?hasRowGroupInSelection:hasColGroupInSelection} onClose={restore=>{setAxisContextMenu(null);if(restore)gridRef.current?.focus({preventScroll:true});}} onAction={(action,target)=>void handleAxisMenuAction(action,target)} />
      <MenuPortal>{cellContextMenu && typeof document !== "undefined" && <div
          ref={cellContextMenuRef}
          role="menu"
          data-sheet-cell-context-menu
          style={{ left: cellContextMenu.x, top: cellContextMenu.y }}
          className="folio-menu fixed z-[130] w-52 rounded-lg border border-[#dee0e3] bg-white py-1 text-[13px] text-[#1f2329] shadow-[0_8px_28px_rgba(31,35,41,0.16)]"
        >
          <button
            type="button"
            role="menuitem"
            data-ctx-cell-history
            onClick={() => {
              const target = { row: cellContextMenu.row, col: cellContextMenu.col };
              setCellContextMenu(null);
              setSelection({ anchor: target, focus: target });
              setActivePanel("cell-history");
            }}
            className="flex h-8 w-full items-center gap-2 px-3 text-left hover:bg-[#f2f3f5]"
          >
            <Clock size={14} className="text-[#1677ff]" />
            <span>{("查看单元格修改记录")}</span>
          </button>
          {canComment && (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                const target = { row: cellContextMenu.row, col: cellContextMenu.col };
                setCellContextMenu(null);
                setSelection({ anchor: target, focus: target });
                setActivePanel("comments");
              }}
              className="flex h-8 w-full items-center gap-2 px-3 text-left hover:bg-[#f2f3f5]"
            >
              <MessageSquare size={14} className="text-[#646a73]" />
              <span>{("添加单元格评论")}</span>
            </button>
          )}
          {canEdit && (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setCellContextMenu(null);
                setActivePanel("names");
              }}
              className="flex h-8 w-full items-center gap-2 px-3 text-left hover:bg-[#f2f3f5]"
            >
              <Tag size={14} className="text-[#646a73]" />
              <span>{("定义名称")}</span>
            </button>
          )}
          {canEdit && (
            <>
              <div className="my-1 border-t border-[#eceef2]" />
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  const row = cellContextMenu.row;
                  setCellContextMenu(null);
                  void handleAxisOp({ op: "insert_row", index: row, count: 1 });
                }}
                className="flex h-8 w-full items-center gap-2 px-3 text-left hover:bg-[#f2f3f5]"
              >
                <Rows3 size={14} className="text-[#646a73]" />
                <span>{("上方插入行")}</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  const row = cellContextMenu.row;
                  setCellContextMenu(null);
                  void handleAxisOp({ op: "insert_row", index: row + 1, count: 1 });
                }}
                className="flex h-8 w-full items-center gap-2 px-3 text-left hover:bg-[#f2f3f5]"
              >
                <Rows3 size={14} className="text-[#646a73]" />
                <span>{("下方插入行")}</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  const col = cellContextMenu.col;
                  setCellContextMenu(null);
                  void handleAxisOp({ op: "insert_col", index: col, count: 1 });
                }}
                className="flex h-8 w-full items-center gap-2 px-3 text-left hover:bg-[#f2f3f5]"
              >
                <Columns3 size={14} className="text-[#646a73]" />
                <span>{("左侧插入列")}</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  const col = cellContextMenu.col;
                  setCellContextMenu(null);
                  void handleAxisOp({ op: "insert_col", index: col + 1, count: 1 });
                }}
                className="flex h-8 w-full items-center gap-2 px-3 text-left hover:bg-[#f2f3f5]"
              >
                <Columns3 size={14} className="text-[#646a73]" />
                <span>{("右侧插入列")}</span>
              </button>
              <div className="my-1 border-t border-[#eceef2]" />
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setCellContextMenu(null);
                  void handleClearSelectedCells();
                }}
                className="flex h-8 w-full items-center gap-2 px-3 text-left text-[#d83931] hover:bg-[#fff2f0]"
              >
                <Eraser size={14} />
                <span>{("清除内容")}</span>
              </button>
            </>
          )}
        </div>}</MenuPortal>

      <DialogPresence>{sparklinePopover && activeSheet && (
        <SheetSparklinePopover
          sheet={activeSheet}
          selection={selection}
          evalMap={activeEvalMap}
          cellByKey={gridMap.cellByKey}
          anchorRect={sparklinePopover}
          onSaveSparklines={handleSaveSparklines}
          onClose={() => setSparklinePopover(null)}
        />
      )}</DialogPresence>

      <DialogPresence>{dropdownEditor && (
        <SheetDropdownDialog
          rule={dropdownEditor.rule}
          range={dropdownEditor.range}
          onClose={() => setDropdownEditor(null)}
          onSave={async rule => {
            const sheet = workbook.data?.sheets.find(item => item.id === dropdownEditor.sheetId);
            if (!sheet) return false;
            return handleWorksheetPatch(sheet.id, { validations: replaceValidationRange(sheet.validations ?? [], dropdownEditor.range, rule) });
          }}
          onRemove={async () => {
            const sheet = workbook.data?.sheets.find(item => item.id === dropdownEditor.sheetId);
            if (!sheet) return false;
            return handleWorksheetPatch(sheet.id, { validations: replaceValidationRange(sheet.validations ?? [], dropdownEditor.range) });
          }}
        />
      )}</DialogPresence>

      <DialogPresence>{cellImagePopover && activeSheet && (
        <SheetCellImagePopover
          userId={userId}
          targetAddress={sheetAddress(selection.focus)}
          initialUrl={(() => {
            const ev = activeEvalMap[pointKey(selection.focus)];
            return ev?.kind === "image" ? ev.url : "";
          })()}
          initialAlt={(() => {
            const ev = activeEvalMap[pointKey(selection.focus)];
            return ev?.kind === "image" ? (ev.alt ?? "") : "";
          })()}
          initialMode={(() => {
            const ev = activeEvalMap[pointKey(selection.focus)];
            return ev?.kind === "image" ? (ev.mode ?? 1) : 1;
          })()}
          anchorRect={cellImagePopover}
          onInsertFormula={handleInsertCellImageFormula}
          onClose={() => setCellImagePopover(null)}
        />
      )}</DialogPresence>

      {aiPopover && activeSheet && (() => {
        const aiCtx = extractSheetAiContext(activeSheet, activeEvalMap, gridMap.cellByKey);
        return (
          <SheetAiPopover
            sheetTitle={activeSheet.title}
            activeCell={sheetAddress(selection.focus)}
            headers={aiCtx.headers}
            sampleRows={aiCtx.sampleRows}
            canEdit={canEdit}
            anchorRect={aiPopover}
            onApplyFormula={async (formula) => {
              if (!activeSheet || !canEdit) return;
              await commitCellEdits([{ row: selection.focus.row, col: selection.focus.col, raw: formula }]);
            }}
            onClose={() => setAiPopover(null)}
          />
        );
      })()}

      <DialogPresence>{previewCellImage && activeSheet && (
        <SheetCellImagePreviewModal
          url={previewCellImage.url}
          alt={previewCellImage.alt}
          address={sheetAddress(previewCellImage.point)}
          canEdit={canEdit}
          onEditFormula={() => beginEdit(previewCellImage.point, undefined, "cell")}
          onClose={() => setPreviewCellImage(null)}
        />
      )}</DialogPresence>

      <DialogPresence>{printOpen && activeSheet && (
        <SheetPrintDialog
          workbookTitle={titleText}
          sheet={activeSheet}
          evalMap={activeEvalMap}
          selectionRect={selectionBoundsMemo}
          onClose={() => setPrintOpen(false)}
        />
      )}</DialogPresence>

      <DialogPresence>{shareOpen && meta.data && (
        <ShareDialog meta={meta.data as DocMeta} userId={userId} anchorRef={shareBtnRef} onClose={() => setShareOpen(false)} />
      )}</DialogPresence>
      <DocumentWatermark
        workspaceId={meta.data?.workspaceId}
        userName={me.user.name}
        userEmail={me.user.email}
        copyProtected={!!meta.data?.copyProtected}
      />
    </div>
  );
}


import { SegmentedControl } from "@folio/components/segmented-control";
import { dropdownColor, replaceValidationRange } from "./sheet-dropdown-model";
import { IconButton } from "@folio/components/icon-button";
import {
  panelSection,
  panelRuleCard,
  subtleButton,
  formButton,
  inputControl,
  primaryButton,
} from "@folio/components/styles";
import { useState } from "react";
import type {
  Role,
  Share,
  SheetChart,
  SheetComment,
  SheetCondFormatOp,
  SheetConditionalFormat,
  SheetDataValidation,
  SheetPivotTable,
  SheetProtectedRange,
  SheetSnapshot,
  SheetWorksheet,
} from "../../lib/api";
import type { SheetDefinedName } from "@zseven-w/sheet-sdk/types";
import type { SheetVersionMeta } from "../../lib/sheet-history-api";

import { Select } from "@folio/components/select";
import { sheetAddress, type SheetPoint } from "@zseven-w/sheet-sdk/grid";
import {
  BarChart3,
  Check,
  Clock,
  History,
  Lock,
  MessageSquare,
  Pencil,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  TableProperties,
  Tag,
  Trash2,
  X,
  ListChecks,
} from "@folio/components/icons";
import {
  buildColorScaleRule,
  buildDataBarRule,
  buildCellComponentRule,
  CELL_COMPONENT_LABELS,
  COLOR_SCALE_PRESETS,
  COND_FMT_OPS,
  COND_FMT_PRESETS,
  DATA_BAR_PRESETS,
  formatSheetRectA1,
  makeRuleId,
  parseVisualCondFormat,
  type ColorScalePresetId,
  type DataBarPresetId,
  type SheetRect,
  type SheetCellComponentKind,
} from "./sheet-rules";
import { SheetCellComponent } from "./sheet-cell-component";
import type { EvaluatedSheetMap } from "./workbook-engine";
import { SheetChartsPanel, SheetPivotPanel } from "./sheet-analytics-panels";
import {
  SheetCellHistoryPanel,
  SheetDefinedNamesPanel,
  SheetVersionsPanel,
} from "./sheet-history-panel";

export type SheetPanelMode =
  | "validation"
  | "condfmt"
  | "protect"
  | "comments"
  | "charts"
  | "pivot"
  | "versions"
  | "cell-history"
  | "names";

export interface SheetSidePanelProps {
  sheetId: number;
  mode: SheetPanelMode;
  onChangeMode: (mode: SheetPanelMode) => void;
  onClose: () => void;
  sheets: SheetWorksheet[];
  activeSheet: SheetWorksheet;
  evaluatedWorkbook: Map<number, EvaluatedSheetMap>;
  selectionBoundsRect: SheetRect;
  focusedPoint: SheetPoint;
  userId: number;
  role: Role;
  canEdit: boolean;
  canComment: boolean;
  comments: SheetComment[];
  rowPosById: Map<number, number>;
  colPosById: Map<number, number>;
  shareMembers: Share[];
  editingChartId: string | null;
  onSelectEditingChart: (id: string | null) => void;
  onSelectRange: (rect: SheetRect) => void;
  onUpdateValidations: (next: SheetDataValidation[]) => Promise<void>;
  onEditDropdown?: (rule: SheetDataValidation) => void;
  onOpenDropdown?: () => void;
  onUpdateCondFormats: (next: SheetConditionalFormat[]) => Promise<void>;
  onUpdateProtectedRanges: (next: SheetProtectedRange[]) => Promise<void>;
  onUpdateCharts: (next: SheetChart[]) => Promise<void>;
  onUpdatePivotTables: (next: SheetPivotTable[]) => Promise<void>;
  onMaterializePivot: (
    pivot: SheetPivotTable,
    sourceSheet: SheetWorksheet,
    sourceEvalMap: EvaluatedSheetMap,
  ) => Promise<void>;
  onCreateComment: (body: string) => Promise<boolean>;
  onToggleResolveComment: (comment: SheetComment) => Promise<void>;
  onDeleteComment: (commentId: number) => Promise<void>;
  definedNames: SheetDefinedName[];
  onUpdateDefinedNames: (next: SheetDefinedName[]) => void;
  onJumpToNamedRange?: (dn: SheetDefinedName) => void;
  onVersionRestored: (snapshot: SheetSnapshot) => void;
  onVersionSaved?: (version: SheetVersionMeta) => void;
}

const VALIDATION_TYPE_LABEL: Record<SheetDataValidation["type"], string> = {
  list: "下拉选项",
  number: "数字范围",
  date: "日期范围",
};

function formatRuleSummary(r: SheetDataValidation): string {
  if (r.type === "list") return (r.options ?? []).join(" / ");
  if (r.min && r.max) return `${r.min} ~ ${r.max}`;
  if (r.min) return `>= ${r.min}`;
  if (r.max) return `<= ${r.max}`;
  return r.type === "date" ? "YYYY-MM-DD" : "有效数字";
}

function formatCondOpLabel(op: SheetCondFormatOp): string {
  return COND_FMT_OPS.find((item) => item.op === op)?.label ?? op;
}

function formatCommentTime(iso: string): string {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    return `${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  } catch {
    return "";
  }
}

export function SheetSidePanel({
  sheetId,
  mode,
  onChangeMode,
  onClose,
  sheets,
  activeSheet,
  evaluatedWorkbook,
  selectionBoundsRect,
  focusedPoint,
  userId,
  role,
  canEdit,
  canComment,
  comments,
  rowPosById,
  colPosById,
  shareMembers,
  editingChartId,
  onSelectEditingChart,
  onSelectRange,
  onUpdateValidations,
  onEditDropdown,
  onOpenDropdown,
  onUpdateCondFormats,
  onUpdateProtectedRanges,
  onUpdateCharts,
  onUpdatePivotTables,
  onMaterializePivot,
  onCreateComment,
  onToggleResolveComment,
  onDeleteComment,
  definedNames,
  onUpdateDefinedNames,
  onJumpToNamedRange,
  onVersionRestored,
  onVersionSaved,
}: SheetSidePanelProps) {
  const isManager = role === "manage";
  const rangeLabel = formatSheetRectA1(selectionBoundsRect);
  const focusAddr = sheetAddress(focusedPoint);

  // Data Validation form state
  const [valType, setValType] = useState<SheetDataValidation["type"]>("list");
  const [valMin, setValMin] = useState("");
  const [valMax, setValMax] = useState("");
  const [valStrict, setValStrict] = useState(true);
  const [valHint, setValHint] = useState("");
  const [valFormError, setValFormError] = useState("");

  // Conditional Format form state
  const [cfMode, setCfMode] = useState<
    "highlight" | "dataBar" | "colorScale" | SheetCellComponentKind
  >("highlight");
  const [cfOp, setCfOp] = useState<SheetCondFormatOp>("gt");
  const [cfVal1, setCfVal1] = useState("100");
  const [cfVal2, setCfVal2] = useState("");
  const [cfPresetId, setCfPresetId] = useState("green");
  const [cfBold, setCfBold] = useState(true);
  const [cfDataBarPreset, setCfDataBarPreset] = useState<DataBarPresetId>("blue");
  const [cfColorScalePreset, setCfColorScalePreset] = useState<ColorScalePresetId>("gyr");
  const [cfFormError, setCfFormError] = useState("");

  // Protected Range form state
  const [prDesc, setPrDesc] = useState("");
  const [prAllowedIds, setPrAllowedIds] = useState<number[]>([]);

  // Comments panel state
  const [commentScope, setCommentScope] = useState<"all" | "cell">("all");
  const [showResolved, setShowResolved] = useState(true);
  const [commentDraft, setCommentDraft] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const validations = activeSheet.validations ?? [];
  const condFormats = activeSheet.conditionalFormats ?? [];
  const protectedRanges = activeSheet.protectedRanges ?? [];

  const activeSheetComments = comments.filter((c) => c.worksheetId === activeSheet.id);
  const focusedRowId = activeSheet.rows[focusedPoint.row]?.id;
  const focusedColId = activeSheet.columns[focusedPoint.col]?.id;
  const focusedCellComments = activeSheetComments.filter(
    (c) => c.rowId === focusedRowId && c.columnId === focusedColId,
  );
  const visibleComments = (
    commentScope === "cell" ? focusedCellComments : activeSheetComments
  ).filter((c) => showResolved || !c.resolved);

  const editorCandidates = shareMembers.filter((m) => m.role === "edit" && m.userId !== userId);

  const handleAddValidation = async (e: React.FormEvent) => {
    e.preventDefault();
    setValFormError("");
    if (valType === "list") {
      onOpenDropdown?.();
      return;
    }
    const rule: SheetDataValidation = {
      id: makeRuleId("val"),
      top: selectionBoundsRect.top,
      left: selectionBoundsRect.left,
      bottom: selectionBoundsRect.bottom,
      right: selectionBoundsRect.right,
      type: valType,
      strict: valStrict,
      hint: valHint.trim() || undefined,
    };
    if (valType === "number") {
      const minS = valMin.trim();
      const maxS = valMax.trim();
      if (minS && !Number.isFinite(Number(minS))) {
        setValFormError("最小值必须是有效数字");
        return;
      }
      if (maxS && !Number.isFinite(Number(maxS))) {
        setValFormError("最大值必须是有效数字");
        return;
      }
      if (minS && maxS && Number(minS) > Number(maxS)) {
        setValFormError("最小值不能大于最大值");
        return;
      }
      if (minS) rule.min = minS;
      if (maxS) rule.max = maxS;
    } else if (valType === "date") {
      const minS = valMin.trim();
      const maxS = valMax.trim();
      const iso = /^\d{4}-\d{2}-\d{2}$/;
      if ((minS && !iso.test(minS)) || (maxS && !iso.test(maxS))) {
        setValFormError("日期格式需为 YYYY-MM-DD");
        return;
      }
      if (minS && maxS && minS > maxS) {
        setValFormError("开始日期不能晚于结束日期");
        return;
      }
      if (minS) rule.min = minS;
      if (maxS) rule.max = maxS;
    }
    setSubmitting(true);
    try {
      await onUpdateValidations(replaceValidationRange(validations, selectionBoundsRect, rule));
      setValHint("");
    } finally {
      setSubmitting(false);
    }
  };

  const handleAddCondFormat = async (e: React.FormEvent) => {
    e.preventDefault();
    setCfFormError("");
    let rule: SheetConditionalFormat;
    if (cfMode === "progress" || cfMode === "rating" || cfMode === "checkbox") {
      rule = buildCellComponentRule(selectionBoundsRect, cfMode);
    } else if (cfMode === "dataBar") {
      rule = buildDataBarRule(selectionBoundsRect, cfDataBarPreset);
    } else if (cfMode === "colorScale") {
      rule = buildColorScaleRule(selectionBoundsRect, cfColorScalePreset);
    } else {
      const opMeta = COND_FMT_OPS.find((item) => item.op === cfOp);
      if (opMeta?.needsValue1 && !cfVal1.trim()) {
        setCfFormError("请输入条件比较值");
        return;
      }
      if (opMeta?.needsValue2 && !cfVal2.trim()) {
        setCfFormError("请输入区间上限值");
        return;
      }
      const preset = COND_FMT_PRESETS.find((p) => p.id === cfPresetId) ?? COND_FMT_PRESETS[0];
      rule = {
        id: makeRuleId("cf"),
        top: selectionBoundsRect.top,
        left: selectionBoundsRect.left,
        bottom: selectionBoundsRect.bottom,
        right: selectionBoundsRect.right,
        op: cfOp,
        value1: opMeta?.needsValue1 ? cfVal1.trim() : undefined,
        value2: opMeta?.needsValue2 ? cfVal2.trim() : undefined,
        bg: preset.bg,
        color: preset.color,
        bold: cfBold,
      };
    }
    setSubmitting(true);
    try {
      await onUpdateCondFormats([...condFormats, rule]);
    } finally {
      setSubmitting(false);
    }
  };

  const handleAddProtected = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isManager) return;
    const rule: SheetProtectedRange = {
      id: makeRuleId("pr"),
      top: selectionBoundsRect.top,
      left: selectionBoundsRect.left,
      bottom: selectionBoundsRect.bottom,
      right: selectionBoundsRect.right,
      description: prDesc.trim() || `${rangeLabel} ${"保护区域"}`,
      allowedUserIds: prAllowedIds.length > 0 ? prAllowedIds : undefined,
    };
    setSubmitting(true);
    try {
      await onUpdateProtectedRanges([...protectedRanges, rule]);
      setPrDesc("");
      setPrAllowedIds([]);
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitComment = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = commentDraft.trim();
    if (!text || !canComment) return;
    setSubmitting(true);
    try {
      const ok = await onCreateComment(text);
      if (ok) setCommentDraft("");
    } finally {
      setSubmitting(false);
    }
  };

  const opMeta = COND_FMT_OPS.find((item) => item.op === cfOp);

  const activeEvalMap = evaluatedWorkbook.get(activeSheet.id) ?? {};

  return (
    <aside
      data-sheet-panel={mode}
      aria-label={"表格侧边栏"}
      className="flex min-h-0 min-w-0 flex-1 flex-col border-l border-ui-border bg-white"
    >
      {/* Header + panel mode switcher */}
      <div className="flex shrink-0 items-center justify-between gap-3 border-b border-ui-border px-4 py-2.5">
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <h2 className="shrink-0 text-[13px] font-semibold text-ui-text">
            {
              {
                charts: "图表设置",
                pivot: "数据透视表",
                validation: "数据验证",
                condfmt: "条件格式",
                protect: "区域保护",
                comments: "单元格评论",
                names: "名称管理",
                versions: "历史版本",
                "cell-history": "编辑记录",
              }[mode]
            }
          </h2>
          <p className="min-w-0 truncate text-[11px] text-ui-muted">
            {activeSheet.title} · {rangeLabel}
          </p>
        </div>
        <IconButton aria-label="关闭侧边栏" data-sheet-panel-close onClick={onClose}>
          <X size={18} />
        </IconButton>
      </div>
      <div className="shrink-0 border-b border-ui-border bg-ui-canvas/60 px-3 py-1.5">
        <SegmentedControl
          label="侧栏功能"
          value={mode}
          onChange={onChangeMode}
          columns={5}
          idPrefix="sheet-panel"
          panelId="sheet-panel-content"
          options={[
            { value: "charts", label: "图表", icon: <BarChart3 size={14} /> },
            { value: "pivot", label: "透视", icon: <TableProperties size={14} /> },
            { value: "validation", label: "验证", icon: <ListChecks size={14} /> },
            { value: "condfmt", label: "条件", icon: <Sparkles size={14} /> },
            { value: "protect", label: "保护", icon: <Lock size={14} /> },
            { value: "comments", label: "评论", icon: <MessageSquare size={14} /> },
            { value: "names", label: "名称", icon: <Tag size={14} /> },
            { value: "versions", label: "版本", icon: <History size={14} /> },
            { value: "cell-history", label: "记录", icon: <Clock size={14} /> },
          ].map((option) => ({
            ...option,
            value: option.value as SheetPanelMode,
            dataAttr: { "data-sheet-panel-tab": option.value },
          }))}
        />
      </div>

      {/* Body */}
      <div
        key={mode}
        id="sheet-panel-content"
        role="tabpanel"
        aria-labelledby={`sheet-panel-${mode}-tab`}
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 text-[12px] [scrollbar-width:thin]"
      >
        {mode === "charts" && (
          <SheetChartsPanel
            activeSheet={activeSheet}
            evalMap={activeEvalMap}
            selectionBoundsRect={selectionBoundsRect}
            canEdit={canEdit}
            editingChartId={editingChartId}
            onSelectEditingChart={onSelectEditingChart}
            onSelectRange={onSelectRange}
            onUpdateCharts={onUpdateCharts}
          />
        )}

        {mode === "pivot" && (
          <SheetPivotPanel
            sheets={sheets}
            activeSheet={activeSheet}
            evaluatedWorkbook={evaluatedWorkbook}
            selectionBoundsRect={selectionBoundsRect}
            canEdit={canEdit}
            onUpdatePivotTables={onUpdatePivotTables}
            onMaterializePivot={onMaterializePivot}
          />
        )}
        {mode === "validation" && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <span className="font-medium text-ui-text">设置验证规则</span>
              <span className="rounded bg-[#f2f3f5] px-1.5 py-0.5 font-mono text-[11px] text-ui-accent">
                {rangeLabel}
              </span>
            </div>

            {canEdit && (
              <form onSubmit={(e) => void handleAddValidation(e)} className={panelSection}>
                <div className="grid gap-1">
                  <span className="text-[11px] text-[#646a73]">{"验证类型"}</span>
                  <Select
                    ariaLabel={"验证类型"}
                    dataAttr={{ "data-sheet-val-type": true }}
                    value={valType}
                    options={[
                      { value: "list", label: "下拉选项" },
                      { value: "number", label: "数字范围" },
                      { value: "date", label: "日期范围" },
                    ]}
                    onChange={(val) => {
                      setValType(val as SheetDataValidation["type"]);
                      setValFormError("");
                    }}
                    className="h-7 w-full border border-ui-border bg-white px-2 text-xs"
                    menuMinWidth={160}
                  />
                </div>

                {valType !== "list" && (
                  <div className="grid grid-cols-2 gap-2">
                    <label className="grid gap-1">
                      <span className="text-[11px] text-[#646a73]">
                        {valType === "date" ? "最早日期" : "最小值"}
                      </span>
                      <input
                        type={valType === "date" ? "date" : "text"}
                        data-sheet-val-min
                        value={valMin}
                        onChange={(e) => setValMin(e.target.value)}
                        placeholder={valType === "date" ? "2026-01-01" : "0"}
                        className={`${inputControl} `}
                      />
                    </label>
                    <label className="grid gap-1">
                      <span className="text-[11px] text-[#646a73]">
                        {valType === "date" ? "最晚日期" : "最大值"}
                      </span>
                      <input
                        type={valType === "date" ? "date" : "text"}
                        data-sheet-val-max
                        value={valMax}
                        onChange={(e) => setValMax(e.target.value)}
                        placeholder={valType === "date" ? "2026-12-31" : "100"}
                        className={`${inputControl} `}
                      />
                    </label>
                  </div>
                )}

                {valType !== "list" && (
                  <>
                    <label className="grid gap-1">
                      <span className="text-[11px] text-[#646a73]">{"校验提示（可选）"}</span>
                      <input
                        value={valHint}
                        onChange={(e) => setValHint(e.target.value)}
                        placeholder={"输入不符合规则时的提示文案"}
                        className={`${inputControl} `}
                      />
                    </label>

                    <label className="flex cursor-pointer items-center gap-2 text-[12px] text-[#1f2329]">
                      <input
                        type="checkbox"
                        data-sheet-val-strict
                        checked={valStrict}
                        onChange={(e) => setValStrict(e.target.checked)}
                        className="size-3.5 shrink-0 accent-ui-accent"
                      />
                      <span>{"严格校验（拒绝非法输入）"}</span>
                    </label>
                  </>
                )}
                {valFormError && <p className="text-[11px] text-[#d83931]">{valFormError}</p>}

                <button
                  type="submit"
                  disabled={submitting}
                  data-sheet-add-validation
                  className={`${formButton} ${primaryButton} w-full`}
                >
                  {valType === "list" ? (
                    <>
                      <ListChecks size={18} />
                      设置下拉选项
                    </>
                  ) : (
                    <>应用到所选区域 ({rangeLabel})</>
                  )}
                </button>
              </form>
            )}

            <div className="space-y-2">
              <div className="text-[11px] font-medium text-[#646a73]">
                {"已有验证规则"} ({validations.length})
              </div>
              {validations.length === 0 ? (
                <p className="rounded border border-dashed border-[#dee0e3] py-6 text-center text-[#8f959e]">
                  {"暂无数据验证规则"}
                </p>
              ) : (
                validations.map((r) => (
                  <div key={r.id} data-sheet-validation-item={r.id} className={panelRuleCard}>
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onSelectRange(r)}
                        className={`${formButton} ${subtleButton} font-mono`}
                      >
                        {formatSheetRectA1(r)}
                      </button>
                      <div className="flex items-center gap-1">
                        {canEdit && r.type === "list" && onEditDropdown && (
                          <IconButton aria-label="编辑下拉选项" onClick={() => onEditDropdown(r)}>
                            <Pencil />
                          </IconButton>
                        )}
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] ${r.strict ? "bg-[#fff1f0] text-[#cf1322]" : "bg-[#fff7e6] text-[#d46b08]"}`}
                        >
                          {r.strict ? "严格" : "警告"}
                        </span>
                        {canEdit && (
                          <IconButton
                            danger
                            type="button"
                            aria-label={"删除规则"}
                            onClick={() =>
                              void onUpdateValidations(
                                validations.filter((item) => item.id !== r.id),
                              )
                            }
                          >
                            <Trash2 size={18} />
                          </IconButton>
                        )}
                      </div>
                    </div>
                    <div className="mt-1.5 text-[12px] text-[#1f2329]">
                      <span className="font-medium">{VALIDATION_TYPE_LABEL[r.type]}：</span>
                      {r.type === "list" ? (
                        <div className="mt-1.5 flex flex-wrap gap-1">
                          {(r.options ?? []).map((option) => (
                            <span
                              key={option}
                              className="max-w-full truncate rounded-full px-2 py-0.5 text-[12px] text-ui-text"
                              style={{
                                backgroundColor: dropdownColor(r, option) ?? "var(--slate-3)",
                              }}
                            >
                              {option}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <span className="break-words text-[#646a73]">{formatRuleSummary(r)}</span>
                      )}
                    </div>
                    {r.hint && <p className="mt-1 text-[11px] text-[#8f959e]">{r.hint}</p>}
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {mode === "condfmt" && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <span className="font-medium text-ui-text">新建条件规则</span>
              <span className="rounded bg-[#f2f3f5] px-1.5 py-0.5 font-mono text-[11px] text-ui-accent">
                {rangeLabel}
              </span>
            </div>

            {canEdit && (
              <form onSubmit={(e) => void handleAddCondFormat(e)} className={panelSection}>
                <div className="ui-inset-group grid grid-cols-3 gap-1 bg-[#eff0f1] text-[11px] [--inset-border:0px]">
                  {(
                    [
                      { id: "highlight", label: "规则高亮" },
                      { id: "dataBar", label: "数据条" },
                      { id: "colorScale", label: "色阶" },
                      { id: "progress", label: "进度条" },
                      { id: "rating", label: "星级评分" },
                      { id: "checkbox", label: "复选框" },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      data-sheet-cf-mode={item.id}
                      onClick={() => {
                        setCfMode(item.id);
                        setCfFormError("");
                      }}
                      className={`ui-inset-option h-7 font-medium transition-colors ${
                        cfMode === item.id
                          ? "bg-white text-ui-accent shadow-sm"
                          : "text-[#646a73] hover:text-[#1f2329]"
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>

                {cfMode === "highlight" && (
                  <>
                    <div className="grid gap-1">
                      <span className="text-[11px] text-[#646a73]">{"满足条件"}</span>
                      <Select
                        ariaLabel={"满足条件"}
                        dataAttr={{ "data-sheet-cf-op": true }}
                        value={cfOp}
                        options={COND_FMT_OPS.map((item) => ({
                          value: item.op,
                          label: item.label,
                        }))}
                        onChange={(val) => {
                          setCfOp(val as SheetCondFormatOp);
                          setCfFormError("");
                        }}
                        className="h-7 w-full border border-ui-border bg-white px-2 text-xs"
                        menuMinWidth={180}
                      />
                    </div>

                    {opMeta?.needsValue1 && (
                      <div className={opMeta.needsValue2 ? "grid grid-cols-2 gap-2" : ""}>
                        <input
                          data-sheet-cf-val1
                          value={cfVal1}
                          onChange={(e) => setCfVal1(e.target.value)}
                          placeholder={opMeta.needsValue2 ? "下限值" : "比较值，例如 100"}
                          className={`${inputControl} w-full`}
                        />
                        {opMeta.needsValue2 && (
                          <input
                            data-sheet-cf-val2
                            value={cfVal2}
                            onChange={(e) => setCfVal2(e.target.value)}
                            placeholder={"上限值"}
                            className={`${inputControl} w-full`}
                          />
                        )}
                      </div>
                    )}

                    <div className="space-y-1.5">
                      <span className="block text-[11px] text-[#646a73]">{"高亮样式"}</span>
                      <div
                        role="radiogroup"
                        aria-label="高亮样式"
                        className="grid grid-cols-2 gap-1.5"
                      >
                        {COND_FMT_PRESETS.map((preset, index) => {
                          const selected = cfPresetId === preset.id;
                          return (
                            <button
                              key={preset.id}
                              type="button"
                              role="radio"
                              aria-checked={selected}
                              aria-label={preset.label}
                              tabIndex={selected ? 0 : -1}
                              data-sheet-cf-preset={preset.id}
                              onClick={() => {
                                setCfPresetId(preset.id);
                                setCfBold(!!preset.bold);
                              }}
                              onKeyDown={(event) => {
                                const offsets: Record<string, number> = {
                                  ArrowRight: 1,
                                  ArrowLeft: -1,
                                  ArrowDown: 2,
                                  ArrowUp: -2,
                                };
                                let next = index;
                                if (event.key === "Home") next = 0;
                                else if (event.key === "End") next = COND_FMT_PRESETS.length - 1;
                                else if (event.key in offsets)
                                  next =
                                    (index + offsets[event.key] + COND_FMT_PRESETS.length) %
                                    COND_FMT_PRESETS.length;
                                else return;
                                event.preventDefault();
                                const option =
                                  event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>(
                                    '[role="radio"]',
                                  )[next];
                                option?.focus({ preventScroll: true });
                                option?.click();
                              }}
                              className={`flex min-w-0 items-center gap-2 rounded-md border p-2 text-left text-[11px] outline-none transition-colors focus-visible:outline-2 focus-visible:outline-ui-ring ${selected ? "border-ui-accent/50 bg-ui-accent-soft/40 text-ui-accent-strong" : "border-ui-border bg-ui-panel text-ui-muted hover:border-ui-accent/30 hover:bg-ui-hover"}`}
                            >
                              <span
                                aria-hidden="true"
                                className="grid h-7 w-9 shrink-0 place-items-center rounded border border-black/5 text-[13px]"
                                style={{
                                  backgroundColor: preset.bg,
                                  color: preset.color,
                                  fontWeight: (selected ? cfBold : preset.bold) ? 600 : 400,
                                }}
                              >
                                Aa
                              </span>
                              <span className="min-w-0 flex-1 truncate">{preset.label}</span>
                              <Check
                                size={13}
                                aria-hidden
                                className={`shrink-0 text-ui-accent ${selected ? "opacity-100" : "opacity-0"}`}
                              />
                            </button>
                          );
                        })}
                      </div>
                      <label className="flex cursor-pointer items-center gap-2 pt-1 text-[12px] text-[#1f2329]">
                        <input
                          type="checkbox"
                          checked={cfBold}
                          onChange={(e) => setCfBold(e.target.checked)}
                          className="size-3.5 shrink-0 accent-ui-accent"
                        />
                        <span>{"文字加粗"}</span>
                      </label>
                    </div>
                  </>
                )}

                {(cfMode === "progress" || cfMode === "rating" || cfMode === "checkbox") && (
                  <div className="space-y-2">
                    <div className="h-8 rounded-md border border-ui-border bg-ui-panel px-2">
                      <SheetCellComponent
                        kind={cfMode}
                        value={cfMode === "rating" ? 3 : 0.65}
                        onSelect={() => {}}
                      />
                    </div>
                    <p className="text-xs text-ui-muted">
                      {cfMode === "progress"
                        ? "输入 0～1 或百分比，例如 0.65 或 65%；支持公式结果。"
                        : cfMode === "rating"
                          ? "数值范围为 0～5。点击星星修改评分，再次点击当前评分可清空。"
                          : "使用 0/1 或 TRUE/FALSE 表示完成状态，点击方框切换。"}
                    </p>
                  </div>
                )}

                {cfMode === "dataBar" && (
                  <div className="space-y-2">
                    <span className="block text-[11px] text-[#646a73]">{"数据条配色"}</span>
                    <div className="grid grid-cols-2 gap-1.5">
                      {DATA_BAR_PRESETS.map((preset) => (
                        <button
                          key={preset.id}
                          type="button"
                          data-sheet-cf-databar-preset={preset.id}
                          onClick={() => setCfDataBarPreset(preset.id)}
                          className={`flex flex-col gap-1 rounded-md border bg-white p-2 text-left transition-colors ${
                            cfDataBarPreset === preset.id
                              ? "border-ui-border-strong ring-2 ring-ui-accent/25"
                              : "border-[#dee0e3] hover:border-[#bbbfc4]"
                          }`}
                        >
                          <div className="flex h-3.5 w-full items-center overflow-hidden rounded-[2px] bg-[#f5f6f7]">
                            <span
                              className="h-full rounded-[2px]"
                              style={{
                                width: "72%",
                                backgroundColor: preset.fillColor,
                                borderLeft: `2px solid ${preset.barColor}`,
                              }}
                            />
                          </div>
                          <span className="text-[11px] text-[#1f2329]">{preset.label}</span>
                        </button>
                      ))}
                    </div>
                    <p className="text-[11px] text-[#8f959e]">
                      {"按所选区域内数值比例自动绘制横向数据条"}
                    </p>
                  </div>
                )}

                {cfMode === "colorScale" && (
                  <div className="space-y-2">
                    <span className="block text-[11px] text-[#646a73]">{"色阶方案"}</span>
                    <div className="space-y-1.5">
                      {COLOR_SCALE_PRESETS.map((preset) => (
                        <button
                          key={preset.id}
                          type="button"
                          data-sheet-cf-scale-preset={preset.id}
                          onClick={() => setCfColorScalePreset(preset.id)}
                          className={`flex w-full items-center justify-between gap-2 rounded-md border bg-white px-2.5 py-2 text-left transition-colors ${
                            cfColorScalePreset === preset.id
                              ? "border-ui-border-strong ring-2 ring-ui-accent/25"
                              : "border-[#dee0e3] hover:border-[#bbbfc4]"
                          }`}
                        >
                          <span className="text-[11.5px] text-[#1f2329]">{preset.label}</span>
                          <span
                            className="h-3.5 w-24 shrink-0 rounded border border-black/10"
                            style={{
                              background: `linear-gradient(90deg, ${preset.low}, ${preset.mid}, ${preset.high})`,
                            }}
                          />
                        </button>
                      ))}
                    </div>
                    <p className="text-[11px] text-[#8f959e]">
                      {"按所选区域内数值高低自动渲染渐变背景色"}
                    </p>
                  </div>
                )}

                {cfFormError && <p className="text-[11px] text-[#d83931]">{cfFormError}</p>}

                <button
                  type="submit"
                  disabled={submitting}
                  data-sheet-add-condfmt
                  className={`${formButton} ${primaryButton} w-full`}
                >
                  {"添加条件格式"} ({rangeLabel})
                </button>
              </form>
            )}

            <div className="space-y-2">
              <div className="text-[11px] font-medium text-[#646a73]">
                {"已有条件格式"} ({condFormats.length})
              </div>
              {condFormats.length === 0 ? (
                <p className="rounded border border-dashed border-[#dee0e3] py-6 text-center text-[#8f959e]">
                  {"暂无条件格式规则"}
                </p>
              ) : (
                condFormats.map((r) => {
                  const visual = parseVisualCondFormat(r);
                  return (
                    <div key={r.id} data-sheet-condfmt-item={r.id} className={panelRuleCard}>
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => onSelectRange(r)}
                          className={`${formButton} ${subtleButton} font-mono`}
                        >
                          {formatSheetRectA1(r)}
                        </button>
                        <div className="flex items-center gap-1.5">
                          {visual?.kind === "dataBar" ? (
                            <span
                              className="inline-flex h-4 w-10 items-center overflow-hidden rounded-[2px] border border-[#dee0e3] bg-[#f5f6f7]"
                              title={visual.preset.label}
                            >
                              <span
                                className="h-full"
                                style={{
                                  width: "70%",
                                  backgroundColor: visual.preset.fillColor,
                                  borderLeft: `2px solid ${visual.preset.barColor}`,
                                }}
                              />
                            </span>
                          ) : visual?.kind === "colorScale" ? (
                            <span
                              className="inline-block h-4 w-10 rounded-[2px] border border-black/10"
                              title={visual.preset.label}
                              style={{
                                background: `linear-gradient(90deg, ${visual.preset.low}, ${visual.preset.mid}, ${visual.preset.high})`,
                              }}
                            />
                          ) : (
                            <span
                              className="rounded border border-black/10 px-1.5 py-0.5 text-[11px]"
                              style={{
                                backgroundColor: r.bg || "#ffffff",
                                color: r.color || "#1f2329",
                                fontWeight: r.bold ? 600 : 400,
                              }}
                            >
                              Aa
                            </span>
                          )}
                          {canEdit && (
                            <IconButton
                              danger
                              type="button"
                              aria-label={"删除规则"}
                              onClick={() =>
                                void onUpdateCondFormats(
                                  condFormats.filter((item) => item.id !== r.id),
                                )
                              }
                            >
                              <Trash2 size={18} />
                            </IconButton>
                          )}
                        </div>
                      </div>
                      <div className="mt-1.5 text-[12px] text-[#4b5058]">
                        {visual?.kind === "component" ? (
                          CELL_COMPONENT_LABELS[visual.component]
                        ) : visual?.kind === "dataBar" ? (
                          `${"数据条"} · ${visual.preset.label}`
                        ) : visual?.kind === "colorScale" ? (
                          `${"色阶"} · ${visual.preset.label}`
                        ) : (
                          <>
                            {formatCondOpLabel(r.op)}
                            {r.value1 ? ` ${r.value1}` : ""}
                            {r.op === "between" && r.value2 ? ` ~ ${r.value2}` : ""}
                          </>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {mode === "protect" && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <span className="font-medium text-ui-text">新增保护区域</span>
              <span className="rounded bg-[#f2f3f5] px-1.5 py-0.5 font-mono text-[11px] text-ui-accent">
                {rangeLabel}
              </span>
            </div>

            {isManager ? (
              <form onSubmit={(e) => void handleAddProtected(e)} className={panelSection}>
                <label className="grid gap-1">
                  <span className="text-[11px] text-[#646a73]">{"保护说明"}</span>
                  <input
                    data-sheet-protect-desc
                    value={prDesc}
                    onChange={(e) => setPrDesc(e.target.value)}
                    placeholder={"例如：财务汇总公式区，禁止修改"}
                    className={`${inputControl} `}
                  />
                </label>

                <div className="space-y-1">
                  <span className="block text-[11px] text-[#646a73]">
                    {"允许编辑的协作者（管理员默认可编辑）"}
                  </span>
                  {editorCandidates.length === 0 ? (
                    <p className="text-[11px] text-[#8f959e]">{"当前仅管理员可编辑此保护区域"}</p>
                  ) : (
                    <div className="max-h-28 space-y-1 overflow-y-auto rounded border border-[#dee0e3] bg-white p-2">
                      {editorCandidates.map((m) => {
                        const checked = prAllowedIds.includes(m.userId);
                        return (
                          <label
                            key={m.userId}
                            className="flex cursor-pointer items-center gap-2 text-[12px]"
                          >
                            <input
                              className="size-3.5 shrink-0 accent-ui-accent"
                              type="checkbox"
                              checked={checked}
                              onChange={() =>
                                setPrAllowedIds((prev) =>
                                  checked
                                    ? prev.filter((id) => id !== m.userId)
                                    : [...prev, m.userId],
                                )
                              }
                            />
                            <span className="truncate">{m.name}</span>
                          </label>
                        );
                      })}
                    </div>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  data-sheet-add-protect
                  className={`${formButton} ${primaryButton} w-full`}
                >
                  {"保护所选区域"} ({rangeLabel})
                </button>
              </form>
            ) : (
              <div className="flex items-start gap-2 rounded-md border border-[#e5e6eb] bg-[#f7f8fa] p-2.5 text-[12px] text-[#646a73]">
                <ShieldCheck size={15} className="mt-0.5 shrink-0 text-ui-accent" />
                <span>{"仅表格管理员可创建或移除保护区域。"}</span>
              </div>
            )}

            <div className="space-y-2">
              <div className="text-[11px] font-medium text-[#646a73]">
                {"已保护范围"} ({protectedRanges.length})
              </div>
              {protectedRanges.length === 0 ? (
                <p className="rounded border border-dashed border-[#dee0e3] py-6 text-center text-[#8f959e]">
                  {"暂无保护区域"}
                </p>
              ) : (
                protectedRanges.map((r) => (
                  <div key={r.id} data-sheet-protect-item={r.id} className={panelRuleCard}>
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onSelectRange(r)}
                        className={`${formButton} ${subtleButton} inline-flex items-center gap-1 font-mono`}
                      >
                        <Lock size={16} />
                        <span>{formatSheetRectA1(r)}</span>
                      </button>
                      {isManager && (
                        <IconButton
                          danger
                          type="button"
                          aria-label={"解除保护"}
                          onClick={() =>
                            void onUpdateProtectedRanges(
                              protectedRanges.filter((item) => item.id !== r.id),
                            )
                          }
                        >
                          <Trash2 size={18} />
                        </IconButton>
                      )}
                    </div>
                    <p className="mt-1.5 text-[12px] text-[#1f2329]">
                      {r.description || "受保护区域"}
                    </p>
                    <p className="mt-0.5 text-[11px] text-[#8f959e]">
                      {(r.allowedUserIds?.length ?? 0) > 0
                        ? "管理员及 " + String(r.allowedUserIds!.length) + " 位授权编辑者可修改"
                        : "仅管理员可修改"}
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {mode === "comments" && (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-1">
              <SegmentedControl
                label="评论范围"
                semantics="filter"
                value={commentScope}
                onChange={setCommentScope}
                options={[
                  { value: "all", label: `全部 (${activeSheetComments.length})` },
                  { value: "cell", label: `${focusAddr} (${focusedCellComments.length})` },
                ]}
              />
              <label className="flex cursor-pointer items-center gap-1 text-[11px] text-[#646a73]">
                <input
                  className="size-3.5 shrink-0 accent-ui-accent"
                  type="checkbox"
                  checked={showResolved}
                  onChange={(e) => setShowResolved(e.target.checked)}
                />
                <span>{"已解决"}</span>
              </label>
            </div>

            {canComment ? (
              <form
                onSubmit={(e) => void handleSubmitComment(e)}
                className="space-y-2 rounded-lg border border-[#e5e6eb] bg-[#fafbfc] p-2.5"
              >
                <div className="flex items-center justify-between text-[11px] text-[#646a73]">
                  <span>{"评论单元格"}</span>
                  <span className="rounded bg-[#fff7e6] px-1.5 py-0.5 font-mono font-medium text-[#d46b08]">
                    {focusAddr}
                  </span>
                </div>
                <textarea
                  rows={2}
                  data-sheet-comment-input
                  value={commentDraft}
                  onChange={(e) => setCommentDraft(e.target.value)}
                  placeholder={"输入单元格评论，按按钮发送…"}
                  className={`${inputControl} w-full`}
                />
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={submitting || !commentDraft.trim()}
                    data-sheet-comment-submit
                    className={`${formButton} ${primaryButton} `}
                  >
                    {"发送评论"}
                  </button>
                </div>
              </form>
            ) : (
              <p className="rounded bg-[#f7f8fa] p-2.5 text-[11px] text-[#8f959e]">
                {"当前权限下仅支持查看评论。"}
              </p>
            )}

            <div className="space-y-2">
              {visibleComments.length === 0 ? (
                <p className="rounded border border-dashed border-[#dee0e3] py-6 text-center text-[#8f959e]">
                  {"暂无单元格评论"}
                </p>
              ) : (
                visibleComments.map((cm) => {
                  const rPos = rowPosById.get(cm.rowId);
                  const cPos = colPosById.get(cm.columnId);
                  const addr =
                    rPos !== undefined && cPos !== undefined
                      ? sheetAddress({ row: rPos, col: cPos })
                      : "?";
                  const canDelete = cm.authorId === userId || isManager;
                  const canResolve = canComment || cm.authorId === userId || isManager;
                  return (
                    <div
                      key={cm.id}
                      data-sheet-comment-item={cm.id}
                      data-sheet-comment-resolved={cm.resolved ? "true" : "false"}
                      className={`rounded-md border p-2.5 ${cm.resolved ? "border-[#eceef2] bg-[#fafbfc] opacity-75" : "border-[#e5e6eb] bg-white"}`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-1.5">
                          <button
                            type="button"
                            disabled={rPos === undefined || cPos === undefined}
                            onClick={() => {
                              if (rPos !== undefined && cPos !== undefined) {
                                onSelectRange({ top: rPos, left: cPos, bottom: rPos, right: cPos });
                              }
                            }}
                            className={`${formButton} ${subtleButton} shrink-0 font-mono`}
                          >
                            {addr}
                          </button>
                          <span className="truncate font-medium text-[#1f2329]">
                            {cm.authorName || `#${cm.authorId}`}
                          </span>
                          <span className="shrink-0 text-[10px] text-[#8f959e]">
                            {formatCommentTime(cm.createdAt)}
                          </span>
                        </div>
                        <div className="flex shrink-0 items-center gap-0.5">
                          {canResolve && (
                            <IconButton
                              type="button"

                              aria-label={cm.resolved ? "重新打开" : "标记已解决"}
                              data-sheet-comment-resolve={cm.id}
                              onClick={() => void onToggleResolveComment(cm)}
                            >
                              {cm.resolved ? <RotateCcw size={18} /> : <Check size={18} />}
                            </IconButton>
                          )}
                          {canDelete && (
                            <IconButton
                              danger
                              type="button"

                              aria-label={"删除评论"}
                              data-sheet-comment-delete={cm.id}
                              onClick={() => void onDeleteComment(cm.id)}
                            >
                              <Trash2 size={18} />
                            </IconButton>
                          )}
                        </div>
                      </div>
                      <p
                        className={`mt-1.5 whitespace-pre-wrap break-words text-[12px] ${cm.resolved ? "text-[#8f959e] line-through" : "text-[#1f2329]"}`}
                      >
                        {cm.body}
                      </p>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {mode === "versions" && (
          <SheetVersionsPanel
            sheetId={sheetId}
            userId={userId}
            canEdit={canEdit}
            onVersionRestored={onVersionRestored}
            onVersionSaved={onVersionSaved}
          />
        )}

        {mode === "cell-history" && (
          <SheetCellHistoryPanel
            sheetId={sheetId}
            userId={userId}
            activeSheet={activeSheet}
            focusedPoint={focusedPoint}
          />
        )}

        {mode === "names" && (
          <SheetDefinedNamesPanel
            sheets={sheets}
            activeSheet={activeSheet}
            selectionBoundsRect={selectionBoundsRect}
            definedNames={definedNames}
            canEdit={canEdit}
            onUpdateDefinedNames={onUpdateDefinedNames}
            onJumpToNamedRange={onJumpToNamedRange}
          />
        )}
      </div>
    </aside>
  );
}

import { AlertTriangle, Check, GitMerge, X } from "@folio/components/icons";
import type { SheetCellConflict } from "../../lib/api";

import { formatSheetCellAddress, formatSheetRect, type PendingMergeConflict } from "./sheet-collab";

export function SheetConflictBar({
  cellConflicts,
  mergeConflict,
  busy,
  onResolveCell,
  onResolveAllCells,
  onResolveMerge,
}: {
  cellConflicts: SheetCellConflict[];
  mergeConflict: PendingMergeConflict | null;
  busy: boolean;
  onResolveCell: (conflict: SheetCellConflict, choice: "mine" | "theirs" | "anchor") => void;
  onResolveAllCells: (choice: "mine" | "theirs") => void;
  onResolveMerge: (force: boolean) => void;
}) {
  
  if (cellConflicts.length === 0 && !mergeConflict) return null;

  return (
    <div
      data-sheet-conflict-bar
      role="region"
      aria-label={("协作冲突消解")}
      className="shrink-0 border-b border-amber-300/80 bg-amber-50/95 px-3 py-2 text-[12px] text-[#1f2329]"
    >
      {mergeConflict && (
        <div
          data-sheet-merge-conflict
          className="flex flex-wrap items-center justify-between gap-2"
        >
          <div className="flex min-w-0 items-center gap-2">
            <GitMerge size={14} className="shrink-0 text-amber-600" />
            <span className="font-medium text-amber-900">
              {("区域合并冲突")} ({formatSheetRect(mergeConflict.attemptedRect)})
            </span>
            <span className="truncate text-amber-800">
              {("与协作者新合并的 " + String(mergeConflict.conflictingMerges.map(formatSheetRect).join("、")) + " 存在重叠")}
            </span>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-1.5">
            <button
              type="button"
              disabled={busy}
              data-merge-conflict-force
              onClick={() => onResolveMerge(true)}
              className="inline-flex h-7 items-center gap-1 rounded bg-ui-accent px-2.5 text-[12px] font-medium text-white hover:bg-[var(--app-primary-hover)] disabled:opacity-50"
            >
              <Check size={12} />
              {("强制覆盖合并")}
            </button>
            <button
              type="button"
              disabled={busy}
              data-merge-conflict-keep-theirs
              onClick={() => onResolveMerge(false)}
              className="inline-flex h-7 items-center gap-1 rounded border border-amber-300 bg-white px-2.5 text-[12px] text-[#1f2329] hover:bg-amber-100/60 disabled:opacity-50"
            >
              <X size={12} />
              {("保留协作者合并")}
            </button>
          </div>
        </div>
      )}

      {cellConflicts.length > 0 && (
        <div className={mergeConflict ? "mt-2 border-t border-amber-200/80 pt-2" : ""}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-1.5 font-medium text-amber-900">
              <AlertTriangle size={14} className="shrink-0 text-amber-600" />
              <span>
                {("检测到 " + String(cellConflicts.length) + " 处单元格协同冲突（其他非冲突单元格已自动保存）")}
              </span>
            </div>
            {cellConflicts.length > 1 && (
              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  disabled={busy}
                  data-conflict-keep-all-mine
                  onClick={() => onResolveAllCells("mine")}
                  className="h-6 rounded bg-ui-accent px-2 text-[11px] font-medium text-white hover:bg-[var(--app-primary-hover)] disabled:opacity-50"
                >
                  {("全部保留我的")}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  data-conflict-keep-all-theirs
                  onClick={() => onResolveAllCells("theirs")}
                  className="h-6 rounded border border-amber-300 bg-white px-2 text-[11px] text-[#1f2329] hover:bg-amber-100/60 disabled:opacity-50"
                >
                  {("全部采用对方")}
                </button>
              </div>
            )}
          </div>
          <div className="mt-1.5 space-y-1.5">
            {cellConflicts.slice(0, 5).map((cf) => {
              const addr = formatSheetCellAddress(cf.row, cf.col);
              const isSlave = cf.reason === "merge_slave_conflict";
              const reasonLabel = isSlave
                ? ("已并入合并区域")
                : cf.reason === "style_conflict"
                  ? ("样式冲突")
                  : ("内容冲突");
              return (
                <div
                  key={`${cf.rowId}:${cf.columnId}`}
                  data-sheet-conflict-item={addr}
                  className="flex flex-wrap items-center justify-between gap-2 rounded border border-amber-200/90 bg-white px-2.5 py-1.5"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded bg-amber-100 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-amber-900">
                        {addr}
                      </span>
                      <span className="text-[11px] font-medium text-amber-800">{reasonLabel}</span>
                      {cf.updatedByName && (
                        <span className="text-[11px] text-[#646a73]">
                          · {("协作者：" + String(cf.updatedByName))}
                        </span>
                      )}
                      {isSlave && cf.mergeRect && (
                        <span className="text-[11px] text-[#646a73]">
                          · {formatSheetRect(cf.mergeRect)}
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 truncate text-[11px] text-[#646a73]">
                      {isSlave ? (
                        <>
                          {("你尝试写入")} <code className="rounded bg-[#f2f3f5] px-1 text-[#1f2329]">{cf.attemptedRaw || "（空）"}</code>
                          {" · "}
                          {("合并主格当前值")} <code className="rounded bg-[#f2f3f5] px-1 text-[#1f2329]">{cf.anchorRaw || "（空）"}</code>
                        </>
                      ) : cf.reason === "style_conflict" ? (
                        <>
                          {("冲突样式项")}：{cf.conflictingFields?.join(", ") || ("单元格格式")}
                        </>
                      ) : (
                        <>
                          {("我的版本")} <code className="rounded bg-ui-accent-soft px-1 text-[#1f2329]">{cf.attemptedRaw ?? "（空）"}</code>
                          {" vs "}
                          {("对方版本")} <code className="rounded bg-amber-100/70 px-1 text-[#1f2329]">{cf.currentRaw || "（空）"}</code>
                        </>
                      )}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-1">
                    {isSlave ? (
                      <button
                        type="button"
                        disabled={busy}
                        data-conflict-write-anchor={addr}
                        onClick={() => onResolveCell(cf, "anchor")}
                        className="h-6 rounded bg-ui-accent px-2 text-[11px] font-medium text-white hover:bg-[var(--app-primary-hover)] disabled:opacity-50"
                      >
                        {("写入合并主格")}
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={busy}
                        data-conflict-keep-mine={addr}
                        onClick={() => onResolveCell(cf, "mine")}
                        className="h-6 rounded bg-ui-accent px-2 text-[11px] font-medium text-white hover:bg-[var(--app-primary-hover)] disabled:opacity-50"
                      >
                        {("保留我的")}
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={busy}
                      data-conflict-keep-theirs={addr}
                      onClick={() => onResolveCell(cf, "theirs")}
                      className="h-6 rounded border px-2 text-[11px] text-[#1f2329] hover:bg-[#f2f3f5] disabled:opacity-50"
                    >
                      {("采用对方")}
                    </button>
                  </div>
                </div>
              );
            })}
            {cellConflicts.length > 5 && (
              <p className="text-[11px] text-amber-800">
                {("还有 " + String(cellConflicts.length - 5) + " 处冲突，可使用上方「全部保留我的」或「全部采用对方」批量处理")}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

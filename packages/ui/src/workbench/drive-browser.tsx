import { useEffect, useMemo, useState } from "react";
import type { DriveItem, DriveKind } from "@folio/core";
import {
  Folder,
  FolderTree,
  Pencil,
  Link2,
  Star,
  Trash2,
  RotateCcw,
  Plus,
  X,
  ChevronRight,
} from "@folio/components/icons";
import { DocColorIcon, SheetColorIcon } from "@folio/components/resource-icons";
import { Tooltip } from "@folio/components/tooltip";
import { Drawer } from "@folio/components/drawer";
import { ViewState } from "@folio/components/view-state";
import {
  controlFocus,
  formButton,
  secondaryButton,
  primaryButton,
  inputControl,
} from "@folio/components/styles";

export interface DriveHomeView {
  view: "all" | "starred" | "trash";
  query: string;
  kind: "all" | "doc" | "sheet";
}
export function driveHref(item: Pick<DriveItem, "id" | "kind">) {
  return `/${item.kind === "folder" ? "folders" : item.kind === "doc" ? "docs" : "sheets"}/${encodeURIComponent(item.id)}`;
}
function ancestry(id: string | null, items: DriveItem[]) {
  const result: DriveItem[] = [],
    seen = new Set<string>();
  while (id && !seen.has(id)) {
    seen.add(id);
    const folder = items.find((item) => item.id === id);
    if (!folder) break;
    result.unshift(folder);
    id = folder.parentId;
  }
  return result;
}
export function DriveBrowser({
  items,
  folderId,
  state,
  loading,
  error,
  busy,
  recent = false,
  onRetry,
  onCreate,
  onRename,
  onMove,
  onStar,
  onTrash,
  onRestore,
}: {
  items: DriveItem[];
  folderId: string | null;
  state: DriveHomeView;
  loading: boolean;
  error: string;
  busy: boolean;
  recent?: boolean;
  onRetry: () => void;
  onCreate: (kind: DriveKind) => void;
  onRename: (item: DriveItem) => void;
  onMove: (item: DriveItem, parentId: string | null) => Promise<boolean>;
  onStar: (item: DriveItem) => void;
  onTrash: (item: DriveItem) => void;
  onRestore: (item: DriveItem) => void;
}) {
  const [page, setPage] = useState(0);
  const [copyStatus, setCopyStatus] = useState("");
  const copyLink = async (item: DriveItem) => {
    try {
      const url = new URL(driveHref(item), location.origin).href;
      if (navigator.clipboard) await navigator.clipboard.writeText(url);
      else {
        const field = document.createElement("textarea");
        field.value = url;
        field.style.position = "fixed";
        field.style.opacity = "0";
        document.body.append(field);
        field.select();
        try {
          if (!document.execCommand("copy")) throw new Error("copy failed");
        } finally {
          field.remove();
        }
      }
      setCopyStatus("链接已复制");
    } catch {
      setCopyStatus("复制失败，请打开文件后复制地址栏链接");
    }
  };
  const [moving, setMoving] = useState<DriveItem | null>(null),
    [destination, setDestination] = useState<string | null>(null);
  const breadcrumbs = ancestry(folderId, items);
  const folder = folderId ? items.find((item) => item.id === folderId) : null;
  const visible = useMemo(
    () =>
      items
        .filter((item) => {
          if (state.view === "trash" ? !item.deletedAt : !!item.deletedAt) return false;
          if (state.view === "starred" && !item.starred) return false;
          if (recent && state.view === "all" && (!item.lastOpenedAt || item.kind === "folder"))
            return false;
          if (state.kind !== "all" && item.kind !== state.kind) return false;
          if (state.query.trim())
            return item.name.toLocaleLowerCase().includes(state.query.trim().toLocaleLowerCase());
          return state.view !== "all" || recent || item.parentId === folderId;
        })
        .sort((a, b) =>
          recent
            ? (b.lastOpenedAt ?? "").localeCompare(a.lastOpenedAt ?? "")
            : Number(b.kind === "folder") - Number(a.kind === "folder") ||
              b.updatedAt.localeCompare(a.updatedAt),
        ),
    [items, folderId, state.view, state.query, state.kind, recent],
  );
  useEffect(() => setPage(0), [folderId, state.view, state.query, state.kind, recent]);
  const pageSize = 50,
    safePage = Math.min(page, Math.max(0, Math.ceil(visible.length / pageSize) - 1));
  const pickerFolders = items.filter(
    (item) =>
      item.kind === "folder" &&
      !item.deletedAt &&
      !ancestry(item.id, items).some((entry) => entry.id === moving?.id),
  );
  const rowButton = (
    label: string,
    icon: React.ReactNode,
    action: () => void,
    disabled = false,
    active = false,
  ) => (
    <Tooltip title={label}>
      <button
        type="button"
        aria-label={label}
        disabled={disabled || busy}
        onClick={action}
        className={`grid size-8 place-items-center rounded-md hover:bg-ui-hover disabled:opacity-30 ${controlFocus} ${active ? "text-yellow-500" : "text-ui-muted"}`}
      >
        {icon}
      </button>
    </Tooltip>
  );
  return (
    <main className="workbench-home overflow-y-auto" aria-label="共享空间文件管理">
      <header className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">
            {state.view === "trash" ? "回收站" : state.view === "starred" ? "我的收藏" : "共享空间"}
          </h1>
          <p className="mt-1.5 text-xs text-ui-muted">
            {state.view === "trash"
              ? "已删除内容可以恢复，文件夹按原结构恢复。"
              : "在一个地方整理文档、表格与文件夹。"}
          </p>
        </div>
        {state.view !== "trash" && (
          <div className="flex flex-wrap gap-2">
            {(["doc", "sheet", "folder"] as const).map((kind) => (
              <button
                key={kind}
                type="button"
                disabled={busy}
                onClick={() => onCreate(kind)}
                className={`${formButton} ${kind === "doc" ? primaryButton : secondaryButton} gap-1.5`}
              >
                <Plus size={14} />
                {kind === "doc" ? "新建文档" : kind === "sheet" ? "新建表格" : "新建文件夹"}
              </button>
            ))}
          </div>
        )}
      </header>
      {state.view === "all" && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-ui-border pb-3">
          <nav
            aria-label="文件夹路径"
            className="flex min-w-0 flex-wrap items-center gap-1 text-xs"
          >
            <a href="/" className="rounded px-1.5 py-1 text-ui-muted hover:bg-ui-hover">
              全部文件
            </a>
            {breadcrumbs.map((entry) => (
              <span key={entry.id} className="inline-flex items-center gap-1">
                <ChevronRight size={12} />
                <a
                  href={driveHref(entry)}
                  className="max-w-40 truncate rounded px-1.5 py-1 hover:bg-ui-hover"
                >
                  {entry.name}
                </a>
              </span>
            ))}
          </nav>
          <div className="flex gap-1 text-xs">
            {[false, true].map((value) => (
              <a
                href={value ? "/recent" : folderId ? `/folders/${folderId}` : "/"}
                key={String(value)}
                aria-current={recent === value ? "page" : undefined}
                className={`rounded-md px-2.5 py-1.5 ${controlFocus} ${recent === value ? "bg-ui-accent-soft text-ui-accent" : "text-ui-muted hover:bg-ui-hover"}`}
              >
                {value ? "最近访问" : "全部文件"}
              </a>
            ))}
          </div>
        </div>
      )}
      {copyStatus && (
        <p role="status" className="mb-3 text-xs text-ui-muted">
          {copyStatus}
        </p>
      )}
      {error && (
        <ViewState
          variant="error"
          layout="inline"
          title={error}
          action={
            <button className={`${formButton} ${secondaryButton}`} onClick={onRetry}>
              重试
            </button>
          }
        />
      )}
      {loading && !items.length ? (
        <ViewState variant="loading" title="正在加载共享空间…" />
      ) : folderId && (!folder || folder.deletedAt) && !loading && state.view === "all" ? (
        <ViewState
          variant="error"
          title="文件夹不存在或已删除"
          action={
            <a href="/" className={`${formButton} ${secondaryButton}`}>
              返回共享空间
            </a>
          }
        />
      ) : !visible.length ? (
        <ViewState
          variant="empty"
          illustration={
            state.query
              ? "search"
              : state.view === "trash"
                ? "trash"
                : state.view === "starred"
                  ? "favorites"
                  : "files"
          }
          title={
            state.query
              ? "没有找到匹配的文件"
              : state.view === "trash"
                ? "回收站为空"
                : state.view === "starred"
                  ? "暂无收藏"
                  : recent
                    ? "暂无最近访问"
                    : "这里还没有文件"
          }
          description={
            state.query
              ? "试试其他名称，或切换文件类型。"
              : "创建文档、表格或文件夹，开始整理共享内容。"
          }
        />
      ) : (
        <>
          <div className="mb-2 flex gap-4 px-3 text-[11px] text-ui-muted">
            <span className="flex-1">名称 · {visible.length} 项</span>
            <span className="hidden w-24 md:block">创建者</span>
            <span className="hidden w-28 sm:block">最近更新</span>
            <span className="w-40 text-right">操作</span>
          </div>
          <ul aria-label="空间文件列表" className="divide-y divide-ui-border/60">
            {visible.slice(safePage * pageSize, (safePage + 1) * pageSize).map((item) => (
              <li
                key={item.id}
                className="group flex min-h-14 items-center gap-4 rounded-md px-3 hover:bg-ui-hover/70"
              >
                <a
                  href={item.deletedAt ? undefined : driveHref(item)}
                  aria-disabled={!!item.deletedAt || undefined}
                  className={`flex min-w-0 flex-1 items-center gap-3 py-3 ${controlFocus}`}
                >
                  {item.kind === "folder" ? (
                    <Folder size={23} className="shrink-0 text-amber-600" />
                  ) : item.kind === "doc" ? (
                    <DocColorIcon size={23} />
                  ) : (
                    <SheetColorIcon size={23} />
                  )}
                  <span className="min-w-0">
                    <span className="block truncate text-[13px] font-medium">{item.name}</span>
                    <span className="mt-0.5 block text-[10px] text-ui-muted">
                      {item.kind === "folder"
                        ? "文件夹"
                        : item.kind === "doc"
                          ? "云文档"
                          : "电子表格"}
                    </span>
                  </span>
                </a>
                <span className="hidden w-24 truncate text-xs text-ui-muted md:block">
                  {item.creatorName}
                </span>
                <time
                  className="hidden w-28 text-[11px] text-ui-muted sm:block"
                  dateTime={item.updatedAt}
                >
                  {new Date(item.updatedAt).toLocaleString("zh-CN", {
                    month: "numeric",
                    day: "numeric",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </time>
                <div className="flex w-40 shrink-0 justify-end">
                  {item.deletedAt ? (
                    rowButton(
                      `恢复${item.name}`,
                      <RotateCcw size={15} />,
                      () => onRestore(item),
                      !item.canManage,
                    )
                  ) : (
                    <>
                      {rowButton(
                        `${item.starred ? "取消收藏" : "收藏"}${item.name}`,
                        <Star size={14} fill={item.starred ? "currentColor" : "none"} />,
                        () => onStar(item),
                        false,
                        item.starred,
                      )}
                      {rowButton(`重命名${item.name}`, <Pencil size={14} />, () => onRename(item))}
                      {rowButton(
                        `移动${item.name}`,
                        <FolderTree size={15} />,
                        () => {
                          setMoving(item);
                          setDestination(item.parentId);
                        },
                        !item.canManage,
                      )}
                      {rowButton(`复制${item.name}链接`, <Link2 size={14} />, () => {
                        void copyLink(item);
                      })}
                      {rowButton(
                        `删除${item.name}`,
                        <Trash2 size={14} />,
                        () => onTrash(item),
                        !item.canManage,
                      )}
                    </>
                  )}
                </div>
              </li>
            ))}
          </ul>
          {visible.length > pageSize && (
            <div className="mt-5 flex items-center justify-end gap-3 text-xs text-ui-muted">
              <button
                disabled={!safePage}
                onClick={() => setPage(safePage - 1)}
                className={`${formButton} ${secondaryButton}`}
              >
                上一页
              </button>
              <span>
                {safePage + 1} / {Math.ceil(visible.length / pageSize)}
              </span>
              <button
                disabled={(safePage + 1) * pageSize >= visible.length}
                onClick={() => setPage(safePage + 1)}
                className={`${formButton} ${secondaryButton}`}
              >
                下一页
              </button>
            </div>
          )}
        </>
      )}
      <Drawer open={!!moving} onClose={() => setMoving(null)} label="移动文件">
        <div className="p-5">
          <header className="mb-5 flex items-center justify-between">
            <h2 className="text-sm font-semibold">移动到文件夹</h2>
            <button
              aria-label="关闭移动面板"
              onClick={() => setMoving(null)}
              className={`rounded p-1 ${controlFocus}`}
            >
              <X size={16} />
            </button>
          </header>
          <p className="mb-4 truncate text-xs text-ui-muted">{moving?.name}</p>
          <label className="mb-2 block text-xs" htmlFor="move-folder">
            目标文件夹
          </label>
          <select
            id="move-folder"
            value={destination ?? ""}
            onChange={(event) => setDestination(event.target.value || null)}
            className={`${inputControl} w-full`}
          >
            <option value="">共享空间 / 根目录</option>
            {pickerFolders.map((entry) => (
              <option key={entry.id} value={entry.id}>
                {ancestry(entry.id, items)
                  .map((folder) => folder.name)
                  .join(" / ")}
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              if (moving)
                void onMove(moving, destination).then((success) => {
                  if (success) setMoving(null);
                });
            }}
            className={`${formButton} ${primaryButton} mt-5 w-full`}
          >
            移动到这里
          </button>
        </div>
      </Drawer>
    </main>
  );
}

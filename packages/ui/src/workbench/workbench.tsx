import { ResourceActions } from "./resource-actions";
import { WorkbenchUserMenu } from "./user-menu";
import { motion, useReducedMotion } from "motion/react";
import { SidebarVisibilityContext } from "../components/sidebar-visibility";
import { NewResourceMenu } from "./new-resource-menu";
import { DocColorIcon, SheetColorIcon } from "@folio/components/resource-icons";
import { AnimatedIcon } from "@folio/components/animated-icon";
import { SegmentedControl } from "@folio/components/segmented-control";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Home, Search, Star, Plus, SidebarPanel, RotateCcw } from "@folio/components/icons";
import { controlFocus, formButton, secondaryButton } from "@folio/components/styles";
import { Tooltip } from "@folio/components/tooltip";
import { ViewState } from "@folio/components/view-state";
import {
  filterResources,
  resourceHref,
  resourceKey,
  type ResourceAccessStatus,
  type ResourceKind,
  type WorkbenchResource,
} from "./workbench-library";
export * from "./workbench-library";
export { DriveBrowser, driveHref } from "./drive-browser";
export type { DriveHomeView } from "./drive-browser";
import "./workbench.css";

function SidebarGlyph({ expanded }: { expanded: boolean }) {
  return (
    <span className="workbench-sidebar-glyph" data-expanded={expanded} aria-hidden="true">
      <SidebarPanel size={18} />
    </span>
  );
}

export function Workbench({
  items,
  active,
  home,
  name,
  userId,
  onHome,
  onCreate,
  onStar,
  onEditName,
  children,
  resourceAccess = {},
  onTrash,
  onRestore,
  renderHome,
  initialView = "all",
  counts,
}: {
  items: WorkbenchResource[];
  active: string;
  home: boolean;
  name: string;
  userId: number;
  onHome: (view?: "all" | "starred" | "trash") => void;
  onCreate: (kind: ResourceKind) => void;
  onStar: (key: string) => void;
  onEditName: () => void;
  children: ReactNode;
  resourceAccess?: Record<string, ResourceAccessStatus>;
  onTrash?: (resource: WorkbenchResource) => void;
  onRestore?: (resource: WorkbenchResource) => void;
  renderHome?: (state: import("./drive-browser").DriveHomeView) => ReactNode;
  initialView?: "all" | "starred" | "trash";
  counts?: { starred: number; trashed: number };
}) {
  const reduced = useReducedMotion();
  const navigationId = useId();
  const [open, setOpen] = useState(false),
    [collapsed, setCollapsed] = useState(false);
  const [trashView, setTrashView] = useState(initialView === "trash");
  const [query, setQuery] = useState(""),
    [filter, setFilter] = useState<ResourceKind | "all">("all"),
    [starred, setStarred] = useState(initialView === "starred");
  const input = useRef<HTMLInputElement>(null);
  const sidebar = useRef<HTMLElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const media = window.matchMedia("(max-width: 900px)");
    const changed = () => {
      setNarrow(media.matches);
      if (!media.matches) setOpen(false);
    };
    changed();
    media.addEventListener("change", changed);
    return () => media.removeEventListener("change", changed);
  }, []);
  useEffect(() => {
    if (!narrow || !open) return;
    const previous = document.activeElement as HTMLElement | null;
    input.current?.focus();
    return () => {
      if (previous?.isConnected && previous !== document.body) previous.focus();
      else trigger.current?.focus();
    };
  }, [narrow, open]);
  const liveItems = items.filter((item) => !resourceAccess[resourceKey(item)]?.deletedAt);
  const trashItems = items.filter(
    (item) =>
      resourceAccess[resourceKey(item)]?.deletedAt && resourceAccess[resourceKey(item)]?.canManage,
  );
  const visible = filterResources(liveItems, query, filter, starred);
  const pageItems = trashView ? filterResources(trashItems, query, filter) : visible;
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen(true);
        setCollapsed(false);
        requestAnimationFrame(() => input.current?.focus());
      }
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, []);
  const create = (kind: ResourceKind) => {
    setOpen(false);
    onCreate(kind);
  };
  const resourceIcon = (kind: ResourceKind, size = 17) => (
    <AnimatedIcon effect={kind === "doc" ? "document" : "sheet"}>
      {kind === "doc" ? <DocColorIcon size={size} /> : <SheetColorIcon size={size} />}
    </AnimatedIcon>
  );
  return (
    <SidebarVisibilityContext.Provider value={narrow ? open : !collapsed}>
      <div className={`workbench ${collapsed ? "is-collapsed" : ""}`} data-workbench>
        <Tooltip title={narrow ? "打开侧边栏" : collapsed ? "展开侧边栏" : "收起侧边栏"}>
          <motion.button
            ref={trigger}
            className="workbench-sidebar-trigger"
            type="button"
            initial={false}
            animate={{ x: narrow || collapsed ? 0 : 176, y: narrow || collapsed ? 0 : 3 }}
            transition={{ duration: reduced || narrow ? 0 : 0.28, ease: [0.22, 1, 0.36, 1] }}
            aria-label={narrow ? "打开侧边栏" : collapsed ? "展开侧边栏" : "收起侧边栏"}
            aria-expanded={narrow ? open : !collapsed}
            aria-controls={navigationId}
            inert={narrow && open}
            onClick={() => (narrow ? setOpen(true) : setCollapsed((value) => !value))}
          >
            <SidebarGlyph expanded={!narrow && !collapsed} />
          </motion.button>
        </Tooltip>
        {open && (
          <button
            className="workbench-mask"
            aria-label="关闭工作台导航"
            onClick={() => setOpen(false)}
          />
        )}
        <aside
          ref={sidebar}
          id={navigationId}
          className={`workbench-sidebar ${narrow && open ? "ui-surface" : ""} ${open ? "is-open" : ""}`}
          aria-label="工作台导航"
          role={narrow && open ? "dialog" : undefined}
          aria-modal={narrow && open ? true : undefined}
          inert={narrow ? !open : collapsed}
          onKeyDown={(event) => {
            if (!narrow || !open || event.key !== "Tab") return;
            const controls = [
              ...(sidebar.current?.querySelectorAll<HTMLElement>(
                "button:not(:disabled),input,a[href]",
              ) ?? []),
            ].filter((element) => element.getClientRects().length);
            const first = controls[0],
              last = controls.at(-1);
            if (event.shiftKey && document.activeElement === first) {
              event.preventDefault();
              last?.focus();
            } else if (!event.shiftKey && document.activeElement === last) {
              event.preventDefault();
              first?.focus();
            }
          }}
        >
          <div className="workbench-mobile-close-row">
            <button
              className="workbench-close grid size-7 shrink-0 place-items-center rounded-md text-ui-muted hover:bg-ui-hover"
              aria-label="关闭工作台导航"
              onClick={() => setOpen(false)}
            >
              <SidebarGlyph expanded />
            </button>
          </div>
          <nav className="mt-3 space-y-1 px-2">
            <div className="workbench-home-nav">
              <Tooltip title="工作台首页">
                <button
                  className={`workbench-nav ${home && !starred && !trashView ? "is-active" : ""}`}
                  onClick={() => {
                    setStarred(false);
                    setTrashView(false);
                    onHome();
                  }}
                  aria-label="工作台首页"
                >
                  <AnimatedIcon effect="home">
                    <Home size={18} />
                  </AnimatedIcon>
                  <span className="workbench-hide">工作台首页</span>
                </button>
              </Tooltip>
            </div>
            <Tooltip title="我的收藏">
              <button
                className={`workbench-nav ${starred ? "is-active" : ""}`}
                onClick={() => {
                  if (renderHome) {
                    onHome("starred");
                    return;
                  }
                  setTrashView(false);
                  setStarred(!starred);
                  setCollapsed(false);
                }}
                aria-pressed={starred}
                aria-label="我的收藏"
              >
                <AnimatedIcon effect="star">
                  <Star
                    size={18}
                    fill={starred ? "currentColor" : "none"}
                    className={starred ? "text-yellow-500" : undefined}
                  />
                </AnimatedIcon>
                <span className="workbench-hide">我的收藏</span>
                <span className="workbench-hide ml-auto text-[10px]">
                  {counts?.starred ?? liveItems.filter((item) => item.starred).length}
                </span>
              </button>
            </Tooltip>
          </nav>
          <div className="workbench-hide mt-5 flex items-center justify-between px-4 text-[11px] text-ui-muted">
            <span>{starred ? "收藏资源" : "资源库"}</span>
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] tabular-nums text-ui-muted/60">{liveItems.length}</span>
              <NewResourceMenu onCreate={create} />
            </div>
          </div>
          <div className="mx-3 mt-2">
            <label className="flex h-8 min-w-0 flex-1 items-center gap-2 rounded-md border border-ui-border bg-ui-panel px-2 text-ui-muted">
              <Search size={15} />
              <input
                ref={input}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="搜索文档与表格"
                aria-label="搜索工作台资源"
                className="min-w-0 flex-1 bg-transparent text-xs outline-none"
              />
              <kbd className="text-[10px]">⌘K</kbd>
            </label>
          </div>
          <div className="workbench-hide mx-3 mb-3 mt-2">
            <SegmentedControl
              label="资源类型"
              className="workbench-resource-filter"
              semantics="filter"
              value={filter}
              onChange={setFilter}
              options={[
                { value: "all", label: "全部" },
                { value: "doc", label: "文档" },
                { value: "sheet", label: "表格" },
              ]}
            />
          </div>
          <div className="workbench-resource-list min-h-0 flex-1 overflow-y-auto px-2 pb-3">
            {visible.map((item) => (
              <div
                key={resourceKey(item)}
                className={`group workbench-resource ${active === resourceKey(item) && !home ? "is-active" : ""}`}
              >
                <a
                  href={resourceHref(item.room, item.kind)}
                  title={item.title}
                  aria-current={active === resourceKey(item) && !home ? "page" : undefined}
                  className="flex min-w-0 flex-1 items-center gap-2.5 py-2 pl-2"
                >
                  {resourceIcon(item.kind)}
                  <span className="workbench-hide truncate">{item.title}</span>
                </a>
                <ResourceActions
                  item={item}
                  access={resourceAccess[resourceKey(item)]}
                  onStar={() => onStar(resourceKey(item))}
                  onTrash={onTrash ? () => onTrash(item) : undefined}
                />
              </div>
            ))}
            {!visible.length && (
              <p className="workbench-hide px-2 py-5 text-xs leading-6 text-ui-muted">
                {query
                  ? "没有找到匹配的资源"
                  : starred
                    ? "收藏常用资源，方便下次打开"
                    : "新建或打开的文档与表格会出现在这里"}
              </p>
            )}
          </div>
          <WorkbenchUserMenu
            name={name}
            userId={userId}
            visible={narrow ? open : !collapsed}
            trashCount={counts?.trashed ?? trashItems.length}
            trashActive={trashView}
            onEditName={onEditName}
            onTrash={
              onRestore
                ? () => {
                    if (renderHome) {
                      onHome("trash");
                      return;
                    }
                    setTrashView(true);
                    setStarred(false);
                    setQuery("");
                    setFilter("all");
                    setOpen(false);
                  }
                : undefined
            }
          />
        </aside>
        <div
          className="workbench-content transition-[margin-left] duration-[280ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
          inert={narrow && open}
        >
          {home || trashView ? (
            renderHome ? (
              renderHome({
                view: trashView ? "trash" : starred ? "starred" : "all",
                query,
                kind: filter,
              })
            ) : (
              <main className="workbench-home overflow-y-auto">
                <header className="mb-5">
                  <h1 className="text-xl font-semibold tracking-tight">
                    {trashView ? "回收站" : "工作台"}
                  </h1>
                </header>
                {!trashView && (
                  <div className="mb-7 grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {(["doc", "sheet"] as const).map((kind) => (
                      <button
                        key={kind}
                        type="button"
                        onClick={() => create(kind)}
                        className={`flex min-h-20 items-center gap-3 rounded-lg border border-ui-border bg-ui-panel px-4 py-4 text-left hover:border-ui-accent/35 hover:bg-ui-hover ${controlFocus}`}
                      >
                        <span
                          className={`grid size-10 shrink-0 place-items-center rounded-lg ${kind === "doc" ? "bg-[#edf3ff]" : "bg-ui-accent-soft"}`}
                        >
                          {resourceIcon(kind, 27)}
                        </span>
                        <span className="flex-1 text-[13px] font-medium">
                          {kind === "doc" ? "新建文档" : "新建表格"}
                        </span>
                        <Plus size={16} className="shrink-0 text-ui-muted" />
                      </button>
                    ))}
                  </div>
                )}
                <h2 className="mb-2 text-xs font-medium text-ui-muted">
                  {trashView ? "删除的资源可在这里恢复" : starred ? "我的收藏" : "最近打开"}
                </h2>
                {pageItems.length ? (
                  <ul
                    aria-label={trashView ? "回收站" : starred ? "我的收藏" : "最近打开"}
                    className="-mx-2 space-y-0.5"
                  >
                    {pageItems.map((item) => (
                      <li
                        key={resourceKey(item)}
                        className="group flex min-h-11 items-center gap-3 rounded-md px-2 hover:bg-ui-hover"
                      >
                        <a
                          href={trashView ? undefined : resourceHref(item.room, item.kind)}
                          aria-disabled={trashView || undefined}
                          className={`flex min-w-0 flex-1 items-center gap-2.5 self-stretch rounded py-2 ${controlFocus}`}
                        >
                          {resourceIcon(item.kind, 20)}
                          <span className="truncate text-[13px]">{item.title}</span>
                        </a>
                        <time
                          className="shrink-0 text-[11px] tabular-nums text-ui-muted"
                          dateTime={new Date(item.openedAt).toISOString()}
                        >
                          {new Date(item.openedAt).toLocaleDateString("zh-CN", {
                            month: "short",
                            day: "numeric",
                          })}
                        </time>
                        {trashView ? (
                          <button
                            type="button"
                            aria-label={`恢复${item.title}`}
                            onClick={() => onRestore?.(item)}
                            className={`inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs text-ui-accent hover:bg-ui-accent-soft ${controlFocus}`}
                          >
                            <RotateCcw size={14} />
                            恢复
                          </button>
                        ) : (
                          <ResourceActions
                            item={item}
                            access={resourceAccess[resourceKey(item)]}
                            onStar={() => onStar(resourceKey(item))}
                            onTrash={onTrash ? () => onTrash(item) : undefined}
                          />
                        )}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <ViewState
                    layout="panel"
                    variant="empty"
                    className="min-h-64"
                    illustration={
                      query ? "search" : trashView ? "trash" : starred ? "favorites" : "files"
                    }
                    title={
                      query
                        ? `没有找到“${query}”`
                        : trashView
                          ? "回收站为空"
                          : starred
                            ? "暂无收藏"
                            : "暂无最近打开"
                    }
                    description={
                      query
                        ? "试试其他关键词，或清除搜索和筛选。"
                        : trashView
                          ? "删除的文档与表格会暂存在这里。"
                          : starred
                            ? "点击文件旁的星标，方便下次找到。"
                            : filter !== "all"
                              ? "切换到全部，查看其他类型的文件。"
                              : "新建或打开的文档与表格会显示在这里。"
                    }
                    action={
                      query || filter !== "all" ? (
                        <button
                          type="button"
                          className={`${formButton} ${secondaryButton}`}
                          onClick={() => {
                            setQuery("");
                            setFilter("all");
                          }}
                        >
                          清除筛选
                        </button>
                      ) : starred ? (
                        <button
                          type="button"
                          className={`${formButton} ${secondaryButton}`}
                          onClick={() => setStarred(false)}
                        >
                          查看全部文件
                        </button>
                      ) : undefined
                    }
                  />
                )}
              </main>
            )
          ) : (
            children
          )}
        </div>
      </div>
    </SidebarVisibilityContext.Provider>
  );
}

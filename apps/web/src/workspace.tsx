import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createDriveClient } from "@folio/client";
import type { DriveItem, DriveKind } from "@folio/core";
import {
  Workbench,
  DriveBrowser,
  driveHref,
  resourceKey,
  type WorkbenchResource,
} from "@folio/ui/workbench";
import { SheetPage } from "@folio/ui";
import { ViewState } from "@folio/components/view-state";
import { ConfirmDialogHost, askText, ask } from "@folio/components/confirm-dialog";
import { normalizeGuestName } from "./guest-identity";
import type { WorkspaceSession } from "./workspace-session";
const DocPage = lazy(() => import("@folio/ui/doc").then((module) => ({ default: module.DocPage })));
const ownerStorageKey = (userId: number) => `folio-resource-owner-keys-v1:${userId}`;
function ownerKeys(userId: number): Record<string, string> {
  try {
    const value = JSON.parse(localStorage.getItem(ownerStorageKey(userId)) || "{}");
    return value && typeof value === "object" && !Array.isArray(value) ? value : {};
  } catch {
    return {};
  }
}
async function requestName(session: WorkspaceSession, initial = session.name) {
  const entered = await askText(
    "设置你的显示名称",
    "输入名称，方便协作者认出你（最多 20 字）",
    initial,
  );
  const next = normalizeGuestName(entered || "");
  if (next) {
    session.name = next;
    localStorage.setItem("tongge-name", next);
  }
  return session.name;
}
export function Workspace({ session }: { session: WorkspaceSession }) {
  const [displayName, setDisplayName] = useState(session.name),
    [ready, setReady] = useState(!!session.savedName);
  const [items, setItems] = useState<DriveItem[]>([]),
    [loading, setLoading] = useState(true),
    [error, setError] = useState("");
  const [active, setActive] = useState<DriveItem | null>(null),
    [openingError, setOpeningError] = useState("");
  const [busy, setBusy] = useState(false);
  const changing = useRef(false),
    request = useRef(0),
    mounted = useRef(true),
    renameTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const keys = useMemo(() => ownerKeys(session.userId), [session.userId]);
  const drive = useMemo(
    () =>
      createDriveClient({
        baseUrl: location.origin,
        userId: session.userId,
        name: displayName,
        ownerKeys: keys,
      }),
    [session.userId, displayName, keys],
  );
  const refresh = useCallback(async () => {
    Object.assign(keys, ownerKeys(session.userId));
    const version = ++request.current;
    try {
      const collected: DriveItem[] = [];
      for (let offset = 0; ;) {
        const page = await drive.list({
          recursive: true,
          includeTrashed: true,
          offset,
          limit: 1000,
        });
        collected.push(...page.items);
        offset += page.items.length;
        if (offset >= page.total || !page.items.length) break;
        if (version !== request.current || !mounted.current) return;
      }
      if (version === request.current && mounted.current) {
        setItems([...new Map(collected.map((item) => [item.id, item])).values()]);
        setError("");
      }
    } catch (cause) {
      if (version === request.current && mounted.current)
        setError(cause instanceof Error ? cause.message : "共享空间加载失败");
    } finally {
      if (version === request.current && mounted.current) setLoading(false);
    }
  }, [drive]);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      request.current++;
      clearTimeout(renameTimer.current);
    };
  }, []);
  useEffect(() => {
    if (!session.savedName)
      void requestName(session, "").then((name) => {
        setDisplayName(name);
        setReady(true);
      });
  }, [session]);
  useEffect(() => {
    if (!ready) return;
    void refresh();
    const sync = () => void refresh();
    const interval = setInterval(sync, 5000);
    window.addEventListener("focus", sync);
    window.addEventListener("storage", sync);
    window.addEventListener("folio-resource-status", sync);
    return () => {
      clearInterval(interval);
      window.removeEventListener("focus", sync);
      window.removeEventListener("storage", sync);
      window.removeEventListener("folio-resource-status", sync);
    };
  }, [ready, refresh]);
  useEffect(() => {
    if (session.home || !ready) return;
    let live = true;
    const resolve = async () => {
      try {
        let item: DriveItem;
        if (session.legacy) {
          const response = await fetch(
            `/api/drive/resolve?kind=${session.kind}&id=${encodeURIComponent(session.room)}`,
          );
          const value = await response.json();
          if (!response.ok) throw new Error(value.message || "文档不存在");
          item = value.item;
        } else item = await drive.get(session.room);
        if (item.kind !== session.kind) throw new Error("文档类型不匹配");
        if (!live) return;
        setActive(item);
        history.replaceState(null, "", driveHref(item) + location.search);
        void drive
          .recordVisit(item.id)
          .then(() => refresh())
          .catch(() => {});
      } catch (cause) {
        if (live) setOpeningError(cause instanceof Error ? cause.message : "无法打开文档");
      }
    };
    void resolve();
    return () => {
      live = false;
    };
  }, [drive, session.room, session.kind, session.home, session.legacy, ready, refresh]);
  useEffect(() => {
    if (session.home) document.title = "共享空间 · Folio";
    const icon =
      document.querySelector<HTMLLinkElement>('link[rel="icon"]') || document.createElement("link");
    icon.rel = "icon";
    icon.type = "image/png";
    icon.href = session.home ? "/favicon.png" : `/favicon-${session.kind}.png`;
    if (!icon.isConnected) document.head.append(icon);
  }, [session.home, session.kind]);
  const execute = async (operation: () => Promise<unknown>) => {
    if (changing.current) return false;
    changing.current = true;
    setBusy(true);
    setError("");
    try {
      await operation();
      await refresh();
      return true;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "操作失败，请重试");
      return false;
    } finally {
      changing.current = false;
      setBusy(false);
    }
  };
  const create = async (kind: DriveKind) => {
    const name = await askText(
      kind === "folder" ? "新建文件夹" : kind === "doc" ? "新建文档" : "新建表格",
      "给它起一个便于查找的名称",
      kind === "folder" ? "未命名文件夹" : kind === "doc" ? "未命名文档" : "未命名表格",
    );
    if (!name?.trim()) return;
    await execute(async () => {
      const item = await drive.create({ kind, name: name.trim(), parentId: session.folderId });
      try {
        localStorage.setItem(ownerStorageKey(session.userId), JSON.stringify(keys));
      } catch {
        /* This tab retains its capability. */
      }
      location.href = driveHref(item);
    });
  };
  const initialCreate = useRef(false);
  useEffect(() => {
    if (ready && session.createKind && !initialCreate.current) {
      initialCreate.current = true;
      void create(session.createKind);
    }
  }, [ready, session.createKind]);
  const rename = async (item: DriveItem) => {
    const name = await askText("重命名", "输入新的名称", item.name);
    if (!name?.trim() || name.trim() === item.name) return;
    await execute(() => drive.rename(item.id, name.trim(), item.revision));
  };
  const trash = async (item: DriveItem) => {
    if (
      !(await ask(
        `将「${item.name}」移至回收站？`,
        item.kind === "folder"
          ? "文件夹与其中的内容将一起移入回收站，可恢复到原位置。"
          : "所有协作者将暂时无法访问，所有者可以恢复。",
      ))
    )
      return;
    await execute(async () => {
      await drive.trash(item.id);
      if (active?.id === item.id) location.href = "/";
    });
  };
  const files: WorkbenchResource[] = items
    .filter((item): item is DriveItem & { kind: "doc" | "sheet" } => item.kind !== "folder")
    .map((item) => ({
      room: item.id,
      kind: item.kind,
      title: item.name,
      openedAt: Date.parse(item.lastOpenedAt || item.updatedAt),
      updatedAt: Date.parse(item.updatedAt),
      starred: item.starred,
    }))
    .sort((a, b) => b.openedAt - a.openedAt);
  const access = Object.fromEntries(
    items.map((item) => [
      `${item.kind}:${item.id}`,
      { managed: true, canManage: item.canManage, deletedAt: item.deletedAt },
    ]),
  );
  const fromResource = (item: WorkbenchResource) => items.find((entry) => entry.id === item.room);
  const editName = () => void requestName(session).then(setDisplayName);
  const titleChanged = () => {
    clearTimeout(renameTimer.current);
    renameTimer.current = setTimeout(() => void refresh(), 500);
  };
  const openContent = openingError ? (
    <ViewState
      layout="page"
      variant="error"
      title={openingError}
      action={
        <a href="/" className="text-sm text-ui-accent">
          返回共享空间
        </a>
      }
    />
  ) : !active ? (
    <ViewState layout="page" variant="loading" title="正在打开文档…" />
  ) : session.kind === "doc" ? (
    <Suspense fallback={<ViewState layout="page" variant="loading" title="正在打开文档…" />}>
      <DocPage
        room={session.room}
        me={{ ...session.me, user: { ...session.me.user, name: displayName } }}
        onEditName={editName}
        onOpenWorkspace={() => {
          location.href = "/";
        }}
        onTitleChange={titleChanged}
      />
    </Suspense>
  ) : (
    <SheetPage
      sheetId={session.nodeId}
      me={{ ...session.me, user: { ...session.me.user, name: displayName } }}
      onEditName={editName}
      onOpenWorkspace={() => {
        location.href = "/";
      }}
      onTitleChange={titleChanged}
      canManageResource={items.find((item) => item.id === active.id)?.canManage}
      onTrashResource={() => void trash(active)}
    />
  );
  return (
    <>
      {ready && (
        <Workbench
          items={files}
          active={active ? `${active.kind}:${active.id}` : ""}
          home={session.home}
          name={displayName}
          userId={session.userId}
          initialView={session.homeView === "recent" ? "all" : session.homeView}
          counts={{
            starred: items.filter((item) => item.starred && !item.deletedAt).length,
            trashed: items.filter((item) => item.deletedAt && item.canManage).length,
          }}
          onHome={(view) => {
            location.href = view === "starred" ? "/favorites" : view === "trash" ? "/trash" : "/";
          }}
          onCreate={(kind) => void create(kind)}
          resourceAccess={access}
          onEditName={editName}
          onTrash={(resource) => {
            const item = fromResource(resource);
            if (item) void trash(item);
          }}
          onRestore={(resource) => {
            const item = fromResource(resource);
            if (item) void execute(() => drive.restore(item.id));
          }}
          onStar={(key) => {
            const resource = files.find((item) => resourceKey(item) === key);
            const item = resource && fromResource(resource);
            if (item) void execute(() => drive.setStarred(item.id, !item.starred));
          }}
          renderHome={(state) => (
            <DriveBrowser
              items={items}
              folderId={session.folderId}
              state={state}
              recent={session.homeView === "recent"}
              loading={loading}
              error={error}
              busy={busy}
              onRetry={() => void refresh()}
              onCreate={(kind) => void create(kind)}
              onRename={(item) => void rename(item)}
              onMove={(item, parentId) =>
                execute(() => drive.move(item.id, parentId, item.revision))
              }
              onStar={(item) => void execute(() => drive.setStarred(item.id, !item.starred))}
              onTrash={(item) => void trash(item)}
              onRestore={(item) => void execute(() => drive.restore(item.id))}
            />
          )}
        >
          {openContent}
        </Workbench>
      )}
      {!session.home && error && (
        <div
          role="alert"
          className="fixed bottom-4 left-1/2 z-[150] max-w-[90vw] -translate-x-1/2 rounded-lg border border-ui-border bg-ui-panel px-4 py-3 text-xs text-ui-danger shadow-lg"
        >
          {error}
          <button className="ml-3" onClick={() => setError("")}>
            关闭
          </button>
        </div>
      )}
      <ConfirmDialogHost />
    </>
  );
}

import { registerResource, loadResourceAccess, manageResource } from "./resource-management";
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import {
  Workbench,
  readLibrary,
  libraryKey,
  recordResource,
  resourceKey,
  resourceHref,
  type ResourceAccessStatus,
  type ResourceKind,
  type WorkbenchResource,
} from "@folio/ui/workbench";
import { SheetPage } from "@folio/ui";
import { ViewState } from "@folio/components/view-state";
import { ConfirmDialogHost, askText, ask } from "@folio/components/confirm-dialog";
import { normalizeGuestName } from "./guest-identity";
import type { WorkspaceSession } from "./workspace-session";

const DocPage = lazy(() => import("@folio/ui/doc").then((module) => ({ default: module.DocPage })));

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
  const [displayName, setDisplayName] = useState(session.name);
  const [ready, setReady] = useState(Boolean(session.savedName));
  useEffect(() => {
    if (!session.savedName) {
      void requestName(session, "").then((next) => {
        setDisplayName(next);
        setReady(true);
      });
    }
  }, [session]);
  const [items, setItems] = useState(() => readLibrary(localStorage, session.userId));
  const [resourceAccess, setResourceAccess] = useState<Record<string, ResourceAccessStatus>>({});
  const [resourceError, setResourceError] = useState("");
  const creating = useRef(false);
  useEffect(() => {
    let controller: AbortController | undefined;
    const sync = () => {
      controller?.abort();
      controller = new AbortController();
      void loadResourceAccess(session.userId, items, controller.signal)
        .then(setResourceAccess)
        .catch(() => {});
    };
    sync();
    window.addEventListener("focus", sync);
    window.addEventListener("folio-resource-status", sync);
    return () => {
      controller?.abort();
      window.removeEventListener("focus", sync);
      window.removeEventListener("folio-resource-status", sync);
    };
  }, [items, session.userId]);
  const params = new URLSearchParams(location.search);
  const home = params.get("view") === "home";
  const kind: ResourceKind =
    params.get("tool") === "doc" || location.hash.startsWith("#/d/") ? "doc" : "sheet";
  useEffect(() => {
    const previous = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    const icon = document.createElement("link");
    icon.rel = "icon";
    icon.type = "image/png";
    icon.href = home ? "/favicon.png" : `/favicon-${kind}.png`;
    if (previous) previous.replaceWith(icon);
    else document.head.append(icon);
  }, [home, kind]);
  const save = useCallback(
    (next: WorkbenchResource[]) => {
      setItems(next);
      try {
        localStorage.setItem(libraryKey(session.userId), JSON.stringify(next));
      } catch {
        /* Keep navigation available for this session. */
      }
    },
    [session.userId],
  );
  const titleChanged = useCallback(
    (title: string) => {
      save(recordResource(readLibrary(localStorage, session.userId), session.room, kind, title));
    },
    [session.userId, session.room, kind, save],
  );
  useEffect(() => {
    if (home) document.title = "工作台 · Folio";
    // Bring the previous document-only list into the common resource library once.
    let next = readLibrary(localStorage, session.userId);
    try {
      const old: unknown = JSON.parse(localStorage.getItem("folio-recent-documents-v1") || "[]");
      if (Array.isArray(old))
        for (const item of old) {
          if (
            item &&
            /^[\w-]{1,64}$/.test(item.room) &&
            typeof item.title === "string" &&
            !next.some((resource) => resource.room === item.room && resource.kind === "doc")
          )
            next = recordResource(
              next,
              item.room,
              "doc",
              item.title,
              false,
              Number.isFinite(item.at) ? item.at : Date.now(),
            );
        }
    } catch {
      /* Ignore malformed optional recents. */
    }
    if (!home)
      next = recordResource(
        next,
        session.room,
        kind,
        next.find((item) => item.room === session.room && item.kind === kind)?.title ||
          (kind === "doc" ? "未命名文档" : "未命名表格"),
        true,
      );
    save(next);
    const sync = () => setItems(readLibrary(localStorage, session.userId));
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, [session.room, session.userId, home, kind, save]);
  const goHome = () => {
    location.href = `?room=${encodeURIComponent(session.room)}&view=home`;
  };
  const create = async (type: ResourceKind) => {
    if (creating.current) return;
    creating.current = true;
    setResourceError("");
    try {
      const room = crypto.randomUUID();
      await registerResource(session.userId, room, type);
      save(
        recordResource(
          readLibrary(localStorage, session.userId),
          room,
          type,
          type === "doc" ? "未命名文档" : "未命名表格",
          true,
        ),
      );
      location.href = resourceHref(room, type);
    } catch (error) {
      setResourceError(error instanceof Error ? error.message : "创建失败，请重试");
    } finally {
      creating.current = false;
    }
  };
  const trash = async (item: WorkbenchResource) => {
    if (
      !(await ask(
        `将「${item.title}」移至回收站？`,
        "所有协作者将无法继续访问，只有所有者可以恢复。",
      ))
    )
      return;
    try {
      const result = await manageResource(session.userId, item, "trash");
      setResourceAccess((previous) => ({ ...previous, [resourceKey(item)]: result }));
      if (!home && resourceKey(item) === `${kind}:${session.room}`) goHome();
    } catch (error) {
      setResourceError(error instanceof Error ? error.message : "删除失败");
    }
  };
  const restore = async (item: WorkbenchResource) => {
    try {
      const result = await manageResource(session.userId, item, "restore");
      setResourceAccess((previous) => ({ ...previous, [resourceKey(item)]: result }));
    } catch (error) {
      setResourceError(error instanceof Error ? error.message : "恢复失败");
    }
  };
  const editName = () => {
    void requestName(session).then(setDisplayName);
  };
  return (
    <>
      {ready && (
        <Workbench
          items={items}
          active={`${kind}:${session.room}`}
          home={home}
          name={displayName}
          userId={session.userId}
          onHome={goHome}
          onCreate={create}
          resourceAccess={resourceAccess}
          onTrash={trash}
          onRestore={restore}
          onEditName={editName}
          onStar={(key) => {
            save(
              readLibrary(localStorage, session.userId).map((item) =>
                resourceKey(item) === key ? { ...item, starred: !item.starred } : item,
              ),
            );
          }}
        >
          {kind === "doc" ? (
            <Suspense
              fallback={<ViewState layout="page" variant="loading" title="正在打开文档…" />}
            >
              <DocPage
                room={session.room}
                me={{ ...session.me, user: { ...session.me.user, name: displayName } }}
                onEditName={editName}
                onOpenWorkspace={goHome}
                onTitleChange={titleChanged}
              />
            </Suspense>
          ) : (
            <SheetPage
              sheetId={session.nodeId}
              me={{ ...session.me, user: { ...session.me.user, name: displayName } }}
              onEditName={editName}
              onOpenWorkspace={goHome}
              onTitleChange={titleChanged}
              canManageResource={resourceAccess[`${kind}:${session.room}`]?.canManage}
              onTrashResource={() => {
                const item = items.find(
                  (value) => resourceKey(value) === `${kind}:${session.room}`,
                );
                if (item) void trash(item);
              }}
            />
          )}
        </Workbench>
      )}
      {resourceError && (
        <div
          role="alert"
          className="fixed bottom-4 left-1/2 z-[150] flex max-w-[90vw] -translate-x-1/2 items-center gap-3 rounded-lg border border-ui-border bg-ui-panel px-4 py-3 text-xs text-ui-danger shadow-lg"
        >
          <span>{resourceError}</span>
          <button
            type="button"
            onClick={() => setResourceError("")}
            className="shrink-0 text-ui-muted"
          >
            关闭
          </button>
        </div>
      )}
      <ConfirmDialogHost />
    </>
  );
}

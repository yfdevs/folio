import { createId } from "@folio/core";
import { ViewState } from "@folio/components/view-state";
import { request as httpRequest } from "../../lib/http";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { Editor } from "@tiptap/react";
import { Check, Copy, History, MessageSquare, Plus, X } from "@folio/components/icons";
import { ask, askText } from "@folio/components/confirm-dialog";
import { formButton, inputControl, primaryButton, secondaryButton } from "@folio/components/styles";
import { DialogBackdrop, DialogSurface, SurfacePortal } from "@folio/components/dialog";
import { DocButton } from "./doc-toolbar";
import type { DocSession } from "./doc-session";

export function DocDialog({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    panel.current?.focus();
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        close();
      }
      if (event.key === "Tab") {
        const nodes = [
          ...(panel.current?.querySelectorAll<HTMLElement>(
            'button:not(:disabled),input,textarea,a[href],[tabindex="0"]',
          ) || []),
        ];
        if (!nodes.length) {
          event.preventDefault();
          return;
        }
        const first = nodes[0],
          last = nodes[nodes.length - 1];
        if (
          event.shiftKey &&
          (document.activeElement === first || document.activeElement === panel.current)
        ) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("keydown", key);
      previous?.focus();
    };
  }, []);
  return (
    <SurfacePortal>
      <DialogBackdrop
        className="fixed inset-0 z-[130] flex items-center justify-center p-4"
        onMouseDown={(event) => {
          if (event.target === event.currentTarget) close();
        }}
      >
        <DialogSurface
          ref={panel}
          tabIndex={-1}
          role="dialog"
          aria-modal="true"
          aria-label={title}
          className="max-h-[85dvh] w-full max-w-md overflow-auto rounded-lg p-5 outline-none"
        >
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-semibold">{title}</h2>
            <DocButton label="关闭" icon={<X size={18} />} onClick={close} />
          </div>
          {children}
        </DialogSurface>
      </DialogBackdrop>
    </SurfacePortal>
  );
}

export function DocShare({ room, close }: { room: string; close: () => void }) {
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");
  const url = new URL(
    location.pathname.startsWith("/docs/")
      ? location.pathname
      : `/docs/${encodeURIComponent(room)}`,
    location.origin,
  );
  return (
    <DocDialog title="分享文档" close={close}>
      <p className="mb-4 text-sm leading-6 text-ui-muted">
        获得链接的人可查看和编辑此文档。当前使用访客协作，与电子表格的访问方式一致。
      </p>
      <label className="mb-1 block text-xs text-ui-muted" htmlFor="doc-share-url">
        文档链接
      </label>
      <div className="flex gap-2">
        <input
          id="doc-share-url"
          className={`${inputControl} flex-1`}
          readOnly
          value={url.href}
          onFocus={(event) => event.target.select()}
        />
        <button
          className={`${formButton} ${primaryButton}`}
          onClick={() =>
            void navigator.clipboard
              .writeText(url.href)
              .then(() => setCopied(true))
              .catch(() => setError("复制失败，请选择链接后手动复制"))
          }
        >
          {copied ? <Check size={15} /> : <Copy size={15} />}
          {copied ? "已复制" : "复制链接"}
        </button>
      </div>
      {error && (
        <p role="alert" className="mt-3 text-xs text-ui-danger">
          {error}
        </p>
      )}
    </DocDialog>
  );
}

interface DocComment {
  id: string;
  userId: number;
  name: string;
  body: string;
  quote: string;
  createdAt: string;
  resolved: boolean;
}
interface DocVersion {
  id: string;
  title: string;
  name: string;
  createdAt: string;
}

function request<T>(path: string, method = "GET", data?: unknown): Promise<T> {
  return httpRequest<T>(method, path, data);
}

export function DocSidePanel({
  mode,
  session,
  editor,
  close,
  revision,
}: {
  mode: "comments" | "history";
  session: DocSession;
  editor: Editor;
  close: () => void;
  revision: number;
}) {
  const [draft, setDraft] = useState("");
  const [quote, setQuote] = useState(() =>
    editor.state.doc
      .textBetween(editor.state.selection.from, editor.state.selection.to, " ")
      .slice(0, 500),
  );
  const [versions, setVersions] = useState<DocVersion[]>([]);
  const [loadingVersions, setLoadingVersions] = useState(mode === "history");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const comments = session.doc.getMap<DocComment>("document-comments");
  void revision;
  const refresh = async () => {
    setLoadingVersions(true);
    try {
      const result = await request<{ versions: DocVersion[] }>(
        `/api/documents/${session.room}/versions`,
      );
      setVersions(result.versions);
    } finally {
      setLoadingVersions(false);
    }
  };
  useEffect(() => {
    setError("");
    if (mode === "history") void refresh().catch((error) => setError(error.message));
  }, [mode]);
  const operate = async (operation: () => Promise<void>) => {
    setBusy(true);
    setError("");
    try {
      await operation();
    } catch (error) {
      setError(error instanceof Error ? error.message : "操作失败");
    } finally {
      setBusy(false);
    }
  };
  const list = [...comments.values()].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  return (
    <aside
      className="doc-side-panel flex h-full min-h-0 w-full flex-1 flex-col bg-ui-panel"
      aria-label={mode === "comments" ? "文档评论" : "版本历史"}
    >
      <div className="flex h-14 shrink-0 items-center justify-between border-b border-ui-border px-4">
        <h2 className="flex items-center gap-2 text-sm font-semibold">
          {mode === "comments" ? (
            <>
              <MessageSquare size={17} />
              评论 <span className="text-ui-muted">{list.filter((c) => !c.resolved).length}</span>
            </>
          ) : (
            <>
              <History size={17} />
              版本历史
            </>
          )}
        </h2>
        <DocButton label="关闭侧栏" icon={<X size={17} />} onClick={close} />
      </div>
      {error && (
        <ViewState
          layout="inline"
          variant="error"
          title="操作未完成"
          description={error}
          action={
            mode === "history" ? (
              <button
                type="button"
                className={`${formButton} ${secondaryButton}`}
                disabled={loadingVersions}
                onClick={() => {
                  setError("");
                  void refresh().catch((reason) => setError(reason.message));
                }}
              >
                重新加载
              </button>
            ) : undefined
          }
        />
      )}
      {mode === "comments" ? (
        <>
          <div className="flex-1 space-y-4 overflow-y-auto p-4">
            {list.length === 0 && (
              <ViewState
                variant="empty"
                illustration="comments"
                title="暂无评论"
                description="选中一段正文，或在下方写下想法。"
              />
            )}
            {list.map((comment) => (
              <article
                key={comment.id}
                className={`rounded-lg border border-ui-border p-3 ${comment.resolved ? "opacity-60" : ""}`}
              >
                <div className="flex items-center justify-between text-xs">
                  <strong>{comment.name}</strong>
                  <time className="text-[10px] text-ui-muted">
                    {new Date(comment.createdAt).toLocaleDateString("zh-CN")}
                  </time>
                </div>
                {comment.quote && (
                  <blockquote className="my-2 border-l-2 border-ui-accent pl-2 text-xs text-ui-muted">
                    {comment.quote}
                  </blockquote>
                )}
                <p className="my-2 whitespace-pre-wrap break-words text-sm leading-6">
                  {comment.body}
                </p>
                <div className="flex justify-end gap-2">
                  <button
                    className={`${formButton} text-ui-muted hover:bg-ui-hover`}
                    onClick={() =>
                      comments.set(comment.id, { ...comment, resolved: !comment.resolved })
                    }
                  >
                    {comment.resolved ? "重新打开" : "标记解决"}
                  </button>
                  {comment.userId === session.userId && (
                    <button
                      className={`${formButton} text-ui-danger hover:bg-ui-danger-soft`}
                      onClick={() =>
                        void ask("删除这条评论？").then((ok) => {
                          if (ok) comments.delete(comment.id);
                        })
                      }
                    >
                      删除
                    </button>
                  )}
                </div>
              </article>
            ))}
          </div>
          <form
            className="space-y-2 border-t border-ui-border p-4"
            onSubmit={(event) => {
              event.preventDefault();
              if (!draft.trim()) return;
              const id = createId();
              comments.set(id, {
                id,
                userId: session.userId,
                name: session.name,
                body: draft.trim().slice(0, 5000),
                quote,
                createdAt: new Date().toISOString(),
                resolved: false,
              });
              setDraft("");
              setQuote("");
            }}
          >
            {quote && (
              <div className="flex items-start gap-1 border-l-2 border-ui-accent pl-2 text-xs text-ui-muted">
                <span className="line-clamp-3 flex-1">{quote}</span>
                <button type="button" aria-label="移除引用" onClick={() => setQuote("")}>
                  <X size={14} />
                </button>
              </div>
            )}
            <textarea
              aria-label="评论内容"
              placeholder="写下你的评论…"
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              maxLength={5000}
              className={`${inputControl} min-h-24 w-full resize-none text-sm leading-6`}
            />
            <div className="flex justify-end">
              <button disabled={!draft.trim()} className={`${formButton} ${primaryButton}`}>
                发送评论
              </button>
            </div>
          </form>
        </>
      ) : (
        <div className="flex-1 space-y-3 overflow-y-auto p-4">
          <button
            disabled={busy || session.state.status !== "saved"}
            className={`${formButton} ${secondaryButton} w-full`}
            onClick={() =>
              void operate(async () => {
                const name = await askText("保存一个版本", "例如：初稿、评审版", "手动保存");
                if (name === null) return;
                await request(`/api/documents/${session.room}/versions`, "POST", { name });
                await refresh();
              })
            }
          >
            <Plus size={16} />
            保存当前版本
          </button>
          <p className="text-xs leading-5 text-ui-muted">
            最多保留 30 个版本。恢复前会自动备份当前内容；请先等待同步完成。
          </p>
          {loadingVersions ? (
            <ViewState variant="loading" title="正在加载版本…" />
          ) : !error && versions.length === 0 ? (
            <ViewState
              variant="empty"
              illustration="history"
              title="暂无历史版本"
              description="点击上方「保存当前版本」，记录此刻的内容。"
            />
          ) : null}
          {!loadingVersions &&
            versions.map((version) => (
              <article key={version.id} className="rounded-lg border border-ui-border p-3">
                <h3 className="text-sm font-medium">{version.name}</h3>
                <p className="mt-1 text-xs text-ui-muted">
                  {new Date(version.createdAt).toLocaleString("zh-CN")}
                </p>
                <p className="my-2 truncate text-xs text-ui-muted">
                  {version.title || "未命名文档"}
                </p>
                <button
                  disabled={busy || session.state.status !== "saved"}
                  className={`${formButton} ${secondaryButton}`}
                  onClick={() =>
                    void operate(async () => {
                      if (
                        !(await ask(
                          "恢复此版本？",
                          "当前内容会自动保存为一个备份版本，所有协作者将看到恢复后的内容。",
                        ))
                      )
                        return;
                      await request(
                        `/api/documents/${session.room}/versions/${version.id}/restore`,
                        "POST",
                        {},
                      );
                      await refresh();
                    })
                  }
                >
                  恢复此版本
                </button>
              </article>
            ))}
        </div>
      )}
    </aside>
  );
}

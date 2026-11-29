import { StarterTemplatePicker } from "../../components/starter-template-picker";
import { Drawer } from "@folio/components/drawer";
import { motion, useReducedMotion } from "motion/react";
import { DOC_STARTER_TEMPLATES, applyDocStarterTemplate } from "./doc-templates";
import { DocTemplatePreview } from "./doc-template-preview";
import { ResourceSaveStatus } from "../../components/resource-save-status";
import { ResourceHeader, resourceTitleControl } from "../../components/resource-header";
import { TextStyle, Color, BackgroundColor } from "@tiptap/extension-text-style";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { DocCodeBlock } from "./doc-code-block";
import CollaborationCaret from "@tiptap/extension-collaboration-caret";
import Collaboration from "@tiptap/extension-collaboration";
import Placeholder from "@tiptap/extension-placeholder";
import { TableKit } from "@tiptap/extension-table";
import TaskList from "@tiptap/extension-task-list";
import TaskItem from "@tiptap/extension-task-item";
import ImageExtension from "@tiptap/extension-image";
import TextAlign from "@tiptap/extension-text-align";
import { Avatar } from "../../components/brand";
import {
  ChevronDown,
  Download,
  Eye,
  History,
  ListTree,
  MessageSquare,
  Pencil,
  Printer,
  Search,
  Share2,
  Upload,
  X,
} from "@folio/components/icons";
import { Select } from "@folio/components/select";
import { ask } from "@folio/components/confirm-dialog";
import { formButton, inputControl, primaryButton, secondaryButton } from "@folio/components/styles";
import { ViewState } from "@folio/components/view-state";
import { colorFor } from "../../lib/presence";
import type { Me } from "../../lib/api";
import { DocSession, replaceYText } from "./doc-session";
import { DocOutline } from "./doc-outline";
import { DocButton, DocToolbar } from "./doc-toolbar";
import { DocSlashMenu } from "./doc-slash-menu";
import { DocDialog, DocShare, DocSidePanel } from "./doc-panels";
import { exportDocument, readDocument, type DocExportFormat } from "./doc-format";
import { findDocumentText } from "./doc-search";
import { DiagramNode, DiagramTopicNode } from "./diagram/diagram-extension";
import "./doc.css";

export function DocPage({
  room,
  me,
  onTitleChange,
  onOpenWorkspace,
  onEditName,
}: {
  room: string;
  me: Me;
  onEditName?: () => void;
  onTitleChange?: (title: string) => void;
  onOpenWorkspace?: () => void;
}) {
  const [session, setSession] = useState<DocSession | null>(null);
  useEffect(() => {
    const next = new DocSession(room, me.user.id, me.user.name);
    setSession(next);
    return () => {
      void next.destroy();
      setSession(null);
    };
  }, [room, me.user.id]);
  useEffect(() => {
    session?.rename(me.user.name);
  }, [session, me.user.name]);
  return session ? (
    <DocLoading
      session={session}
      onTitleChange={onTitleChange}
      onOpenWorkspace={onOpenWorkspace}
      onEditName={onEditName}
    />
  ) : (
    <ViewState layout="page" variant="loading" title="正在打开文档…" />
  );
}
function DocLoading({
  session,
  onTitleChange,
  onOpenWorkspace,
  onEditName,
}: {
  session: DocSession;
  onTitleChange?: (title: string) => void;
  onOpenWorkspace?: () => void;
  onEditName?: () => void;
}) {
  const state = useSyncExternalStore(session.subscribe, () => session.state);
  if (state.deleted)
    return (
      <ViewState
        layout="page"
        variant="error"
        title="文档已移至回收站"
        description="所有者恢复后可以重新访问。"
      />
    );
  return state.ready ? (
    <DocumentWorkspace
      session={session}
      onTitleChange={onTitleChange}
      onOpenWorkspace={onOpenWorkspace}
      onEditName={onEditName}
    />
  ) : (
    <ViewState
      layout="page"
      variant={state.status === "offline" || state.status === "error" ? "error" : "loading"}
      title={
        state.status === "offline" || state.status === "error"
          ? "暂时无法打开文档"
          : "正在打开文档…"
      }
      description={
        state.status === "offline" ? "请检查网络连接，连接恢复后将自动重试。" : undefined
      }
      action={
        state.status === "offline" ? (
          <button className={`${formButton} ${secondaryButton}`} onClick={() => location.reload()}>
            重新连接
          </button>
        ) : undefined
      }
    />
  );
}
function DocumentWorkspace({
  session,
  onTitleChange,
  onOpenWorkspace,
  onEditName,
}: {
  session: DocSession;
  onEditName?: () => void;
  onTitleChange?: (title: string) => void;
  onOpenWorkspace?: () => void;
}) {
  const reducedMotion = useReducedMotion();
  const state = useSyncExternalStore(session.subscribe, () => session.state);
  const [revision, setRevision] = useState(0);
  const [editorRevision, setEditorRevision] = useState(0);
  const [outline, setOutline] = useState(() => window.innerWidth >= 1050);
  useEffect(() => {
    const narrow = window.matchMedia("(max-width: 1050px)");
    const changed = () => {
      if (narrow.matches) setOutline(false);
    };
    changed();
    narrow.addEventListener("change", changed);
    return () => narrow.removeEventListener("change", changed);
  }, []);
  const [panel, setPanel] = useState<"comments" | "history" | null>(null);
  const [dialog, setDialog] = useState<"share" | "export" | null>(null);
  const [reading, setReading] = useState(false);
  const [search, setSearch] = useState<string | null>(null);
  const [matchIndex, setMatchIndex] = useState(0);
  const [templatesHidden, setTemplatesHidden] = useState(false);
  const [notice, setNotice] = useState("");
  const [format, setFormat] = useState<DocExportFormat>("md");
  const [exporting, setExporting] = useState(false);
  const titleInput = useRef<HTMLInputElement>(null);
  const imageInput = useRef<HTMLInputElement>(null);
  const importInput = useRef<HTMLInputElement>(null);
  const titleText = session.doc.getText("document-title");
  const title = titleText.toJSON();
  const uploadImage = () => imageInput.current?.click();
  const editor = useEditor(
    {
      extensions: [
        TextStyle,
        Color,
        BackgroundColor,
        DiagramNode,
        DiagramTopicNode,
        StarterKit.configure({
          undoRedo: false,
          codeBlock: false,
          heading: { levels: [1, 2, 3] },
          link: {
            openOnClick: false,
            HTMLAttributes: { rel: "noopener noreferrer", target: "_blank" },
          },
        }),
        DocCodeBlock,
        Collaboration.configure({ document: session.doc, field: "document-body" }),
        CollaborationCaret.configure({
          provider: session,
          user: { name: session.name, color: colorFor(session.userId - 1) },
        }),
        Placeholder.configure({ placeholder: "输入 / 插入内容，开始记录你的想法…" }),
        TableKit.configure({ table: { resizable: true } }),
        TaskList,
        TaskItem.configure({
          nested: true,
          a11y: {
            checkboxLabel: (node, checked) =>
              `${checked ? "已完成" : "待完成"}：${node.firstChild?.textContent || "空白任务"}`,
          },
        }),
        ImageExtension.configure({ allowBase64: true }),
        TextAlign.configure({ types: ["heading", "paragraph"] }),
      ],
      editorProps: {
        attributes: { class: "folio-doc-editor", "aria-label": "文档正文", spellcheck: "false" },
      },
      onUpdate: () => setEditorRevision((value) => value + 1),
    },
    [session],
  );
  useEffect(() => {
    const changed = () => setRevision((value) => value + 1);
    session.doc.on("update", changed);
    return () => session.doc.off("update", changed);
  }, [session]);
  useEffect(() => {
    document.title = `${title || "未命名文档"} · Folio`;
    onTitleChange?.(title);
  }, [title, session.room, onTitleChange]);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(""), 6000);
    return () => clearTimeout(timer);
  }, [notice]);
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "f") {
        event.preventDefault();
        setSearch("");
      }
      if (event.key === "Escape") {
        setSearch(null);
        setPanel(null);
      }
    };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, []);
  useEffect(() => {
    editor?.setEditable(!reading);
  }, [reading, editor]);
  const headings = useMemo(() => {
    const items: { text: string; level: number; pos: number }[] = [];
    editor?.state.doc.descendants((node, pos) => {
      if (node.type.name === "heading")
        items.push({ text: node.textContent || "未命名标题", level: node.attrs.level, pos });
    });
    return items;
  }, [editor, editorRevision]);
  const matches = useMemo(
    () => (editor && search ? findDocumentText(editor.state.doc, search) : []),
    [editor, editorRevision, search],
  );
  const jumpMatch = (index: number) => {
    if (!editor || !matches.length) return;
    const next = (index + matches.length) % matches.length;
    setMatchIndex(next);
    editor.chain().setTextSelection(matches[next]).scrollIntoView().run();
  };
  if (!editor) return <ViewState layout="page" variant="loading" title="正在准备编辑器…" />;
  const status =
    state.status === "saved"
      ? "所有更改已保存"
      : state.status === "saving"
        ? "正在保存…"
        : state.status === "connecting"
          ? "正在连接…"
          : state.durable
            ? "离线暂存，联网后自动同步"
            : "连接中断，更改尚未保存";
  const peers = state.users.filter((peer) => peer.userId !== session.userId);
  const wordCount = editor.getText().replace(/\s/g, "").length;
  return (
    <div
      data-doc-page
      data-reading={reading}
      className="flex h-full min-w-0 overflow-hidden bg-ui-panel text-ui-text"
    >
      <main className="flex min-w-0 flex-1 flex-col">
        <ResourceHeader
          kind="doc"
          profile={
            <button
              type="button"
              aria-label="修改显示名称"
              onClick={onEditName}
              disabled={!onEditName}
              className="shrink-0 rounded-full outline-none focus-visible:outline-2 focus-visible:outline-ui-ring"
            >
              <Avatar
                name={session.name}
                color={colorFor(session.userId - 1)}
                size={28}
                title={session.name}
              />
            </button>
          }
          onHome={() => (onOpenWorkspace ? onOpenWorkspace() : location.assign("#/"))}
          title={
            <button
              type="button"
              aria-label="重命名文档"
              className={resourceTitleControl}
              onClick={() => {
                titleInput.current?.focus();
                titleInput.current?.select();
              }}
            >
              {title || "未命名文档"}
            </button>
          }
          status={
            <ResourceSaveStatus
              state={state.status === "offline" && !state.durable ? "error" : state.status}
              description={status}
            />
          }
        >
          {peers.length > 0 && (
            <div
              className="mr-2 hidden items-center -space-x-1.5 border-r border-ui-border pr-3 lg:flex"
              aria-label={`${peers.length} 人在线`}
            >
              {peers.slice(0, 4).map((peer) => (
                <Avatar
                  key={peer.userId}
                  name={peer.name}
                  color={colorFor(peer.userId - 1)}
                  ring
                  size={24}
                />
              ))}
            </div>
          )}
          <DocButton
            header
            label="查找 ⌘F"
            icon={<Search size={16} />}
            onClick={() => setSearch(search === null ? "" : null)}
          />
          <DocButton
            header
            label="版本历史"
            icon={<History size={16} />}
            active={panel === "history"}
            onClick={() => setPanel(panel === "history" ? null : "history")}
          />
          <DocButton
            header
            label="评论"
            icon={<MessageSquare size={16} />}
            active={panel === "comments"}
            onClick={() => setPanel(panel === "comments" ? null : "comments")}
          />
          {reading && (
            <DocButton
              header
              label={outline ? "隐藏目录" : "显示目录"}
              icon={<ListTree size={16} />}
              active={outline}
              onClick={() => setOutline((value) => !value)}
            />
          )}
          <DocButton
            header
            label={reading ? "切换编辑" : "阅读模式"}
            icon={reading ? <Pencil size={16} /> : <Eye size={16} />}
            active={reading}
            onClick={() => setReading((value) => !value)}
          />
          <button
            className={`${formButton} ${primaryButton} ml-1 px-3`}
            onClick={() => setDialog("share")}
            aria-label="分享文档"
          >
            <Share2 size={14} />
            <span className="hidden sm:inline">分享</span>
          </button>
        </ResourceHeader>
        {!reading && (
          <DocToolbar
            editor={editor}
            uploadImage={uploadImage}
            outlineVisible={outline}
            onToggleOutline={() => setOutline((value) => !value)}
          />
        )}
        <div className="relative flex min-h-0 flex-1 bg-[var(--ui-background,#fff)]">
          <DocOutline editor={editor} headings={headings} open={outline} />
          <div
            className={`relative flex min-w-0 flex-1 flex-col transition-[margin-left] duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none print:ml-0 ${outline ? "ml-[204px] max-[1050px]:ml-[min(180px,40vw)]" : "ml-0"}`}
          >
            {search !== null && (
              <form
                className="doc-find flex shrink-0 items-center gap-2 border-b border-ui-border bg-ui-panel px-4 py-2"
                onSubmit={(event) => {
                  event.preventDefault();
                  jumpMatch(matchIndex + 1);
                }}
              >
                <Search size={15} className="text-ui-muted" />
                <input
                  autoFocus
                  aria-label="查找文档内容"
                  className={`${inputControl} w-48`}
                  value={search}
                  placeholder="查找文档内容"
                  onChange={(event) => {
                    setSearch(event.target.value);
                    setMatchIndex(0);
                  }}
                />
                <span className="whitespace-nowrap text-xs text-ui-muted">
                  {matches.length
                    ? `${(matchIndex % matches.length) + 1} / ${matches.length}`
                    : "0 个结果"}
                </span>
                <DocButton
                  label="上一个结果"
                  icon={<ChevronDown size={16} className="rotate-180" />}
                  disabled={!matches.length}
                  onClick={() => jumpMatch(matchIndex - 1)}
                />
                <DocButton
                  label="下一个结果"
                  icon={<ChevronDown size={16} />}
                  disabled={!matches.length}
                  onClick={() => jumpMatch(matchIndex + 1)}
                />
                <DocButton
                  label="关闭查找"
                  icon={<X size={16} />}
                  onClick={() => setSearch(null)}
                />
              </form>
            )}
            <div className="doc-paper-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain">
              <article className="doc-paper mx-auto w-full">
                <input
                  ref={titleInput}
                  aria-label="文档标题"
                  readOnly={reading}
                  maxLength={200}
                  className="doc-title w-full border-0 bg-transparent outline-none placeholder:text-ui-muted"
                  placeholder="未命名文档"
                  value={title}
                  onChange={(event) => replaceYText(titleText, event.target.value)}
                />
                <div className="doc-byline flex items-center gap-2 text-ui-muted">
                  <Avatar name={session.name} color={colorFor(session.userId - 1)} size={19} />
                  <span>{session.name}</span>
                  <span className="mx-1 text-ui-border">|</span>
                  <span>{reading ? "阅读模式" : "实时协作文档"}</span>
                </div>
                <EditorContent editor={editor} />
              </article>
            </div>
            <StarterTemplatePicker
              open={!templatesHidden && !reading && editor.isEmpty}
              kind="doc"
              templates={DOC_STARTER_TEMPLATES}
              preview={(template) => <DocTemplatePreview template={template} />}
              onApply={(template) => {
                if (!applyDocStarterTemplate(editor, template)) return false;
                if (!title.trim() || title === "未命名文档") replaceYText(titleText, template.name);
                return true;
              }}
              onClose={() => {
                setTemplatesHidden(true);
                editor.commands.focus();
              }}
            />
          </div>
        </div>
        <footer className="relative z-30 flex h-9 shrink-0 items-center justify-between border-t border-ui-border bg-ui-panel px-4 text-[11px] text-ui-muted">
          <div className="flex items-center gap-3">
            <span>{wordCount.toLocaleString()} 字</span>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={() => importInput.current?.click()}
              className="flex items-center gap-1 hover:text-ui-accent"
              disabled={reading}
            >
              <Upload size={13} />
              导入
            </button>
            <button
              onClick={() => setDialog("export")}
              className="flex items-center gap-1 hover:text-ui-accent"
            >
              <Download size={13} />
              导出
            </button>
            <button
              onClick={() => window.print()}
              className="flex items-center gap-1 hover:text-ui-accent"
            >
              <Printer size={13} />
              打印
            </button>
          </div>
        </footer>
      </main>
      <Drawer
        open={!!panel}
        onClose={() => setPanel(null)}
        label={panel === "history" ? "版本历史" : "文档评论"}
        marker="data-doc-panel"
        width={400}
      >
        {panel && (
          <motion.div
            key={panel}
            className="flex min-h-0 flex-1 flex-col"
            initial={reducedMotion ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: reducedMotion ? 0 : 0.12 }}
          >
            <DocSidePanel
              mode={panel}
              session={session}
              editor={editor}
              revision={revision}
              close={() => setPanel(null)}
            />
          </motion.div>
        )}
      </Drawer>
      {!reading && <DocSlashMenu editor={editor} uploadImage={uploadImage} />}
      {dialog === "share" && <DocShare room={session.room} close={() => setDialog(null)} />}
      {dialog === "export" && (
        <DocDialog title="导出文档" close={() => setDialog(null)}>
          <p className="mb-4 text-sm leading-6 text-ui-muted">
            导出当前文档内容。评论和版本记录保留在 Folio 中。复杂排版转换后可能有差异。
          </p>
          <Select
            ariaLabel="导出格式"
            value={format}
            onChange={(value) => setFormat(value as DocExportFormat)}
            className={`${inputControl} w-full`}
            options={[
              { value: "md", label: "Markdown (.md)" },
              { value: "docx", label: "Word 文档 (.docx)" },
              { value: "html", label: "网页 (.html)" },
              { value: "txt", label: "纯文本 (.txt)" },
            ]}
          />
          <button
            disabled={exporting}
            className={`${formButton} ${primaryButton} mt-5 w-full`}
            onClick={() => {
              setExporting(true);
              void exportDocument(editor.getHTML(), title, editor.getText(), format)
                .then((warnings) => {
                  setDialog(null);
                  if (warnings.length)
                    setNotice(`已导出，请留意：${warnings.slice(0, 2).join("；")}`);
                })
                .catch((error) => setNotice(error.message || "导出失败"))
                .finally(() => setExporting(false));
            }}
          >
            <Download size={15} />
            {exporting ? "正在导出…" : "导出文档"}
          </button>
        </DocDialog>
      )}
      <input
        ref={imageInput}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (!file) return;
          if (file.size > 2 * 1024 * 1024) {
            setNotice("请选择 2 MB 以内的图片");
            return;
          }
          const reader = new FileReader();
          reader.onload = () =>
            editor
              .chain()
              .focus()
              .setImage({
                src: typeof reader.result === "string" ? reader.result : "",
                alt: file.name,
              })
              .run();
          reader.onerror = () => setNotice("图片读取失败");
          reader.readAsDataURL(file);
        }}
      />
      <input
        ref={importInput}
        type="file"
        accept=".md,.txt,.html,.htm,.docx"
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (!file) return;
          void (async () => {
            try {
              const imported = await readDocument(file);
              if (
                !(await ask(
                  "导入并替换正文？",
                  "当前正文将被替换，可通过撤销恢复。需要长期保留时，请先保存历史版本。",
                ))
              )
                return;
              editor.commands.setContent(imported.html);
              replaceYText(titleText, imported.title.slice(0, 200));
              setNotice(
                imported.warnings.length
                  ? `文档已导入，部分格式需要检查：${imported.warnings.slice(0, 2).join("；")}`
                  : "文档已导入",
              );
            } catch (error) {
              setNotice(error instanceof Error ? error.message : "导入失败");
            }
          })();
        }}
      />
      {notice && (
        <div
          role="status"
          className="fixed bottom-14 left-1/2 z-[160] flex max-w-[90vw] -translate-x-1/2 items-center gap-4 rounded-lg border border-ui-border bg-ui-panel px-4 py-3 text-sm shadow-lg"
        >
          {notice}
          <button aria-label="关闭提示" onClick={() => setNotice("")}>
            <X size={15} />
          </button>
        </div>
      )}
    </div>
  );
}

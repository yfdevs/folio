import { DocColorButton } from "./doc-color-button";
import { DiagramInsertButton } from "./diagram/diagram-insert";
import { useEditorState, type Editor } from "@tiptap/react";
import { type ReactNode } from "react";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  SheetFormatBold as Bold,
  Code2 as Code,
  Image,
  SheetFormatItalic as Italic,
  Link2,
  List,
  ListOrdered,
  ListTodo,
  ListTree,
  Minus,
  Quote,
  Redo2,
  SheetFormatStrikethrough as Strikethrough,
  Table2,
  SheetFormatUnderline as Underline,
  Undo2,
  Eraser,
} from "@folio/components/icons";
import { Select } from "@folio/components/select";
import { Tooltip } from "@folio/components/tooltip";
import { formButton, secondaryButton, selectedControl } from "@folio/components/styles";
import {
  toolbarIcon,
  toolbarRowButton,
  selectedToolbarControl,
} from "../../components/editor-control-styles";
import { askText } from "@folio/components/confirm-dialog";

export function DocButton({
  label,
  icon,
  onClick,
  active,
  disabled,
  children,
  toolbar = false,
  header = false,
}: {
  label: string;
  icon?: ReactNode;
  onClick: () => void;
  active?: boolean;
  disabled?: boolean;
  children?: ReactNode;
  toolbar?: boolean;
  header?: boolean;
}) {
  const button = (
    <button
      type="button"
      aria-label={label}
      aria-pressed={active}
      disabled={disabled}
      onMouseDown={(event) => event.preventDefault()}
      onClick={onClick}
      className={
        toolbar
          ? `${children ? `${toolbarRowButton} px-1.5` : toolbarIcon} ${active ? selectedToolbarControl : ""}`
          : `${formButton} ${header ? "size-7 !p-0" : ""} ${children ? secondaryButton : "size-7 hover:bg-ui-hover"} ${active ? selectedControl : "text-ui-muted"}`
      }
    >
      {icon}
      {children}
    </button>
  );
  return children ? button : <Tooltip title={label}>{button}</Tooltip>;
}

export async function editLink(editor: Editor) {
  const url = await askText(
    "插入链接",
    "https://example.com（留空移除链接）",
    editor.getAttributes("link").href || "",
  );
  if (url === null) return;
  if (!url.trim()) {
    editor.chain().focus().extendMarkRange("link").unsetLink().run();
    return;
  }
  const href = /^(https?:|mailto:|tel:)/i.test(url) ? url : `https://${url}`;
  editor.chain().focus().extendMarkRange("link").setLink({ href }).run();
}

export function DocToolbar({
  editor,
  uploadImage,
  outlineVisible,
  onToggleOutline,
}: {
  editor: Editor;
  uploadImage: () => void;
  outlineVisible: boolean;
  onToggleOutline: () => void;
}) {
  const state = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      color: e.getAttributes("textStyle").color || "",
      backgroundColor: e.getAttributes("textStyle").backgroundColor || "",
      heading: e.isActive("heading") ? String(e.getAttributes("heading").level) : "0",
      bold: e.isActive("bold"),
      italic: e.isActive("italic"),
      underline: e.isActive("underline"),
      strike: e.isActive("strike"),
      bullet: e.isActive("bulletList"),
      ordered: e.isActive("orderedList"),
      task: e.isActive("taskList"),
      quote: e.isActive("blockquote"),
      code: e.isActive("codeBlock"),
      link: e.isActive("link"),
      table: e.isActive("table"),
      undo: e.can().undo(),
      redo: e.can().redo(),
      left: e.isActive({ textAlign: "left" }),
      center: e.isActive({ textAlign: "center" }),
      right: e.isActive({ textAlign: "right" }),
    }),
  });
  const group = (label: string, children: ReactNode) => (
    <div role="group" aria-label={label} className="sheet-toolbar-group items-center">
      {children}
    </div>
  );
  return (
    <div
      data-doc-toolbar
      className="doc-toolbar relative flex min-w-0 shrink-0 items-center whitespace-nowrap border-b border-ui-border bg-ui-canvas"
      role="toolbar"
      aria-label="文档格式工具栏"
    >
      <div className="sheet-toolbar-strip">
        {group(
          "常用操作",
          <>
            <DocButton
              toolbar
              label={outlineVisible ? "隐藏目录" : "显示目录"}
              icon={<ListTree size={18} />}
              active={outlineVisible}
              onClick={onToggleOutline}
            />
            <DocButton
              toolbar
              label="撤销 ⌘Z"
              icon={<Undo2 size={18} />}
              onClick={() => editor.chain().focus().undo().run()}
              disabled={!state.undo}
            />
            <DocButton
              toolbar
              label="重做 ⇧⌘Z"
              icon={<Redo2 size={18} />}
              onClick={() => editor.chain().focus().redo().run()}
              disabled={!state.redo}
            />
          </>,
        )}
        {group(
          "段落样式",
          <>
            <Select
              ariaLabel="段落样式"
              value={state.heading}
              options={[
                { value: "0", label: "正文" },
                { value: "1", label: "标题 1" },
                { value: "2", label: "标题 2" },
                { value: "3", label: "标题 3" },
              ]}
              onChange={(value) =>
                value === "0"
                  ? editor.chain().focus().setParagraph().run()
                  : editor
                      .chain()
                      .focus()
                      .setHeading({ level: Number(value) as 1 | 2 | 3 })
                      .run()
              }
              chevronSize={12}
              className={`${toolbarRowButton} w-[94px] min-w-0 gap-1 border-0 bg-transparent px-1.5`}
            />
          </>,
        )}
        {group(
          "文字格式",
          <>
            <DocButton
              toolbar
              label="加粗 ⌘B"
              icon={<Bold size={18} />}
              active={state.bold}
              onClick={() => editor.chain().focus().toggleBold().run()}
            />
            <DocButton
              toolbar
              label="斜体 ⌘I"
              icon={<Italic size={18} />}
              active={state.italic}
              onClick={() => editor.chain().focus().toggleItalic().run()}
            />
            <DocButton
              toolbar
              label="下划线 ⌘U"
              icon={<Underline size={18} />}
              active={state.underline}
              onClick={() => editor.chain().focus().toggleUnderline().run()}
            />
            <DocButton
              toolbar
              label="删除线"
              icon={<Strikethrough size={18} />}
              active={state.strike}
              onClick={() => editor.chain().focus().toggleStrike().run()}
            />
            <DocColorButton editor={editor} mode="font" value={state.color} />
            <DocColorButton editor={editor} mode="fill" value={state.backgroundColor} />
            <DocButton
              toolbar
              label="清除文字格式"
              icon={<Eraser size={18} />}
              onClick={() => editor.chain().focus().unsetAllMarks().run()}
            />
          </>,
        )}
        {group(
          "列表与引用",
          <>
            <DocButton
              toolbar
              label="无序列表"
              icon={<List size={18} />}
              active={state.bullet}
              onClick={() => editor.chain().focus().toggleBulletList().run()}
            />
            <DocButton
              toolbar
              label="有序列表"
              icon={<ListOrdered size={18} />}
              active={state.ordered}
              onClick={() => editor.chain().focus().toggleOrderedList().run()}
            />
            <DocButton
              toolbar
              label="任务列表"
              icon={<ListTodo size={18} />}
              active={state.task}
              onClick={() => editor.chain().focus().toggleTaskList().run()}
            />
            <DocButton
              toolbar
              label="引用"
              icon={<Quote size={18} />}
              active={state.quote}
              onClick={() => editor.chain().focus().toggleBlockquote().run()}
            />
          </>,
        )}
        {group(
          "段落对齐",
          <>
            <DocButton
              toolbar
              label="左对齐"
              icon={<AlignLeft size={18} />}
              active={state.left}
              onClick={() => editor.chain().focus().setTextAlign("left").run()}
            />
            <DocButton
              toolbar
              label="居中"
              icon={<AlignCenter size={18} />}
              active={state.center}
              onClick={() => editor.chain().focus().setTextAlign("center").run()}
            />
            <DocButton
              toolbar
              label="右对齐"
              icon={<AlignRight size={18} />}
              active={state.right}
              onClick={() => editor.chain().focus().setTextAlign("right").run()}
            />
          </>,
        )}
        {group(
          "插入内容",
          <>
            <DocButton
              toolbar
              label="链接"
              icon={<Link2 size={18} />}
              active={state.link}
              onClick={() => void editLink(editor)}
            />
            <DocButton toolbar label="插入图片" icon={<Image size={18} />} onClick={uploadImage} />
            <DocButton
              toolbar
              label="插入表格"
              icon={<Table2 size={18} />}
              active={state.table}
              onClick={() =>
                editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()
              }
            />
            <DocButton
              toolbar
              label="代码块"
              icon={<Code size={18} />}
              active={state.code}
              onClick={() => editor.chain().focus().toggleCodeBlock().run()}
            />
            <DocButton
              toolbar
              label="分割线"
              icon={<Minus size={18} />}
              onClick={() => editor.chain().focus().setHorizontalRule().run()}
            />
          </>,
        )}
        {group(
          "图形与结构",
          <>
            <DiagramInsertButton editor={editor} kind="mindmap" />
            <DiagramInsertButton editor={editor} kind="flowchart" />
          </>,
        )}
        {state.table &&
          group(
            "表格编辑",
            <>
              {[
                ["加行", () => editor.chain().focus().addRowAfter().run()],
                ["加列", () => editor.chain().focus().addColumnAfter().run()],
                ["删行", () => editor.chain().focus().deleteRow().run()],
                ["删列", () => editor.chain().focus().deleteColumn().run()],
                ["删除表格", () => editor.chain().focus().deleteTable().run()],
              ].map(([label, action]) => (
                <button
                  key={String(label)}
                  className={`${toolbarRowButton} whitespace-nowrap px-1.5`}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={action as () => void}
                >
                  {String(label)}
                </button>
              ))}
            </>,
          )}
      </div>
    </div>
  );
}

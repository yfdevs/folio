import { insertDiagram } from "./diagram/diagram-document";
import { useEffect, useRef, useState } from "react";
import type { Editor } from "@tiptap/react";
import { MenuPortal } from "@folio/components/menu";
import { menuItem, menuPanel, selectedControl } from "@folio/components/styles";
import {
  Code2 as Code,
  Heading1,
  Image,
  List,
  ListOrdered,
  ListTodo,
  Minus,
  Quote,
  Table2,
  Type,
  Network,
  GitMerge,
} from "@folio/components/icons";

export function DocSlashMenu({ editor, uploadImage }: { editor: Editor; uploadImage: () => void }) {
  const [menu, setMenu] = useState<{
    from: number;
    to: number;
    left: number;
    top: number;
    query: string;
    selected: number;
  } | null>(null);
  const current = useRef(menu);
  current.current = menu;
  const items = [
    {
      label: "思维导图",
      keywords: "mindmap swdt 脑图",
      icon: Network,
      run: () => insertDiagram(editor, "mindmap"),
    },
    {
      label: "流程图",
      keywords: "flowchart lct 架构图",
      icon: GitMerge,
      run: () => insertDiagram(editor, "flowchart"),
    },
    {
      label: "正文",
      keywords: "paragraph text",
      icon: Type,
      run: () => editor.chain().focus().setParagraph().run(),
    },
    ...([1, 2, 3] as const).map((level) => ({
      label: `标题 ${level}`,
      keywords: `heading h${level}`,
      icon: Heading1,
      run: () => editor.chain().focus().setHeading({ level }).run(),
    })),
    {
      label: "无序列表",
      keywords: "bullet list",
      icon: List,
      run: () => editor.chain().focus().toggleBulletList().run(),
    },
    {
      label: "有序列表",
      keywords: "ordered list",
      icon: ListOrdered,
      run: () => editor.chain().focus().toggleOrderedList().run(),
    },
    {
      label: "任务列表",
      keywords: "todo task",
      icon: ListTodo,
      run: () => editor.chain().focus().toggleTaskList().run(),
    },
    {
      label: "引用",
      keywords: "quote",
      icon: Quote,
      run: () => editor.chain().focus().toggleBlockquote().run(),
    },
    {
      label: "代码块",
      keywords: "code",
      icon: Code,
      run: () => editor.chain().focus().toggleCodeBlock().run(),
    },
    {
      label: "表格",
      keywords: "table",
      icon: Table2,
      run: () =>
        editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run(),
    },
    { label: "图片", keywords: "image", icon: Image, run: uploadImage },
    {
      label: "分割线",
      keywords: "divider",
      icon: Minus,
      run: () => editor.chain().focus().setHorizontalRule().run(),
    },
  ];
  const itemsRef = useRef(items);
  itemsRef.current = items;
  const choose = (index: number) => {
    const state = current.current;
    if (!state) return;
    const available = itemsRef.current.filter((item) =>
      `${item.label} ${item.keywords}`.includes(state.query.toLowerCase()),
    );
    const item = available[index];
    if (!item) return;
    editor.chain().focus().deleteRange({ from: state.from, to: state.to }).run();
    item.run();
    setMenu(null);
  };
  const chooseRef = useRef(choose);
  chooseRef.current = choose;
  useEffect(() => {
    const update = () => {
      const { $from, empty } = editor.state.selection;
      const text = $from.parent.textContent.slice(0, $from.parentOffset);
      const match = /^\/([^/\n]{0,20})$/.exec(text);
      if (!empty || !match || editor.isActive("codeBlock")) {
        setMenu(null);
        return;
      }
      const coords = editor.view.coordsAtPos($from.pos);
      setMenu((old) => ({
        from: $from.start(),
        to: $from.pos,
        query: match[1],
        left: Math.min(coords.left, innerWidth - 236),
        top: Math.max(8, Math.min(coords.bottom + 8, innerHeight - 350)),
        selected: old?.query === match[1] ? old.selected : 0,
      }));
    };
    const key = (event: KeyboardEvent) => {
      const state = current.current;
      if (!state || event.isComposing) return;
      const count = itemsRef.current.filter((item) =>
        `${item.label} ${item.keywords}`.includes(state.query.toLowerCase()),
      ).length;
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopImmediatePropagation();
        setMenu(null);
      } else if (count && ["ArrowDown", "ArrowUp", "Enter"].includes(event.key)) {
        event.preventDefault();
        event.stopImmediatePropagation();
        if (event.key === "Enter") chooseRef.current(state.selected);
        else
          setMenu({
            ...state,
            selected: (state.selected + (event.key === "ArrowDown" ? 1 : -1) + count) % count,
          });
      }
    };
    const outside = (event: PointerEvent) => {
      if (!(event.target as HTMLElement).closest("[data-doc-slash]")) setMenu(null);
    };
    editor.on("selectionUpdate", update);
    editor.on("update", update);
    editor.view.dom.addEventListener("keydown", key, true);
    document.addEventListener("pointerdown", outside);
    return () => {
      editor.off("selectionUpdate", update);
      editor.off("update", update);
      editor.view.dom.removeEventListener("keydown", key, true);
      document.removeEventListener("pointerdown", outside);
    };
  }, [editor]);
  const filtered = items.filter((item) =>
    `${item.label} ${item.keywords}`.includes(menu?.query.toLowerCase() || ""),
  );
  return (
    <MenuPortal>
      {menu && (
        <div
          data-doc-slash
          role="listbox"
          aria-label="插入内容"
          className={`${menuPanel} w-[228px]`}
          style={{ left: menu.left, top: menu.top }}
        >
          <div className="px-2 py-1.5 text-[11px] text-ui-muted">
            插入内容 · ↑↓ 选择，Enter 确认
          </div>
          {filtered.length ? (
            filtered.map((item, index) => (
              <button
                role="option"
                aria-selected={index === menu.selected}
                key={item.label}
                className={`${menuItem} ${index === menu.selected ? selectedControl : ""}`}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => choose(index)}
              >
                <item.icon size={16} />
                {item.label}
              </button>
            ))
          ) : (
            <div className="p-3 text-xs text-ui-muted">没有匹配的内容</div>
          )}
        </div>
      )}
    </MenuPortal>
  );
}

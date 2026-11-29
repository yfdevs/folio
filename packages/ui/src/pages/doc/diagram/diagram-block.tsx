import { useEffect, useId, useMemo, useRef, useState } from "react";
import { NodeViewWrapper, NodeViewContent, type NodeViewProps } from "@tiptap/react";
import { exportDiagramXmind, importDiagramXmind } from "./diagram-io";
import {
  Check,
  MessageSquare,
  Maximize2,
  Minus,
  Plus,
  Redo2,
  Trash2,
  Type,
  Undo2,
  X,
  Settings,
  ChevronDown,
  ChevronRight,
} from "@folio/components/icons";
import { Select } from "@folio/components/select";
import { formButton, primaryButton, secondaryButton } from "@folio/components/styles";
import { ask } from "@folio/components/confirm-dialog";
import { DocButton } from "../doc-toolbar";
import { downloadDoc } from "../doc-format";
import {
  addTopic,
  moveTopicOrder,
  changeTopic,
  deleteTopic,
  readDiagramNode,
  reparentTopic,
  resetDiagramLayout,
} from "./diagram-document";
import {
  connectionPath,
  descendantsOf,
  diagramBounds,
  diagramOutline,
  diagramToSvg,
  layoutDiagram,
} from "./diagram-model";

import { DiagramInspector } from "./diagram-inspector";
import { DiagramOutlineEditor } from "./diagram-outline-editor";

export function DiagramBlock({
  node,
  editor,
  getPos,
  updateAttributes,
  deleteNode,
}: NodeViewProps) {
  const data = useMemo(() => readDiagramNode(node), [node]);
  const root = data.topics.find((topic) => topic.parent === null)!;
  const [selected, setSelected] = useState(root.id);
  const [editing, setEditing] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [message, setMessage] = useState("");
  const [outlineEditor, setOutlineEditor] = useState(false);
  const [details, setDetails] = useState(false);
  const [settings, setSettings] = useState(false);
  const [dropTarget, setDropTarget] = useState<string | null>(null);
  const drop = useRef<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [viewportWidth, setViewportWidth] = useState(600);
  const [view, setView] = useState({ x: 0, y: 0, scale: 1 });
  const [preview, setPreview] = useState<{ id: string; x: number; y: number } | null>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const importInput = useRef<HTMLInputElement>(null);
  const editInput = useRef<HTMLInputElement>(null);
  const selectEditText = useRef(true);
  const drag = useRef<{
    id?: string;
    startX: number;
    startY: number;
    x: number;
    y: number;
    moved: boolean;
    nextX: number;
    nextY: number;
  } | null>(null);
  const marker = useId().replaceAll(":", "");
  const [editable, setEditable] = useState(editor.isEditable);
  useEffect(() => {
    const changed = () => setEditable(editor.isEditable);
    editor.on("update", changed);
    editor.on("transaction", changed);
    return () => {
      editor.off("update", changed);
      editor.off("transaction", changed);
    };
  }, [editor]);
  const basePositions = useMemo(() => layoutDiagram(data), [data]);
  const positions = basePositions.map((topic) =>
    preview?.id === topic.topic.id ? { ...topic, x: preview.x, y: preview.y } : topic,
  );
  const byId = new Map(positions.map((topic) => [topic.topic.id, topic]));
  const current = data.topics.find((topic) => topic.id === selected) || root;
  const naturalBounds = diagramBounds(basePositions);
  const height = expanded
    ? Math.max(280, window.innerHeight - (editable ? 132 : 88))
    : editable
      ? 340
      : Math.min(420, Math.max(220, (viewportWidth * naturalBounds.height) / naturalBounds.width));
  const fitPositions = (source: typeof basePositions) => {
    const bounds = diagramBounds(source);
    const scale = Math.min(
      1.15,
      Math.max(0.1, Math.min(viewportWidth / bounds.width, height / bounds.height)),
    );
    setView({
      scale,
      x: (viewportWidth - bounds.width * scale) / 2 - bounds.minX * scale,
      y: (height - bounds.height * scale) / 2 - bounds.minY * scale,
    });
  };
  const fit = () => fitPositions(basePositions);
  useEffect(() => {
    const element = viewport.current;
    if (!element) return;
    const observer = new ResizeObserver((entries) =>
      setViewportWidth(entries[0].contentRect.width),
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    fit();
  }, [viewportWidth, expanded, data.layout, editable]);
  useEffect(() => {
    const target = basePositions.find((item) => item.topic.id === selected);
    if (!target) return;
    setView((old) => {
      const left = target.x * old.scale + old.x,
        top = target.y * old.scale + old.y;
      const right = left + target.w * old.scale,
        bottom = top + target.h * old.scale;
      const dx =
        left < 36 ? 36 - left : right > viewportWidth - 36 ? viewportWidth - 36 - right : 0;
      const dy = top < 36 ? 36 - top : bottom > height - 64 ? height - 64 - bottom : 0;
      return dx || dy ? { ...old, x: old.x + dx, y: old.y + dy } : old;
    });
  }, [selected, basePositions, viewportWidth, height]);
  useEffect(() => {
    if (!editable) {
      setEditing(null);
      setDetails(false);
      setSettings(false);
      setOutlineEditor(false);
      drag.current = null;
      drop.current = null;
      setPreview(null);
      setDropTarget(null);
    }
  }, [editable]);
  useEffect(() => {
    const element = viewport.current;
    if (!element) return;
    const wheel = (event: WheelEvent) => {
      if (!event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      const rect = element.getBoundingClientRect();
      const x = event.clientX - rect.left,
        y = event.clientY - rect.top;
      setView((old) => {
        const scale = Math.max(0.1, Math.min(2, old.scale * Math.exp(-event.deltaY * 0.005)));
        return {
          scale,
          x: x - ((x - old.x) * scale) / old.scale,
          y: y - ((y - old.y) * scale) / old.scale,
        };
      });
    };
    element.addEventListener("wheel", wheel, { passive: false });
    return () => element.removeEventListener("wheel", wheel);
  }, []);
  useEffect(() => {
    if (editing) {
      editInput.current?.focus();
      if (selectEditText.current) editInput.current?.select();
      else if (editInput.current)
        editInput.current.setSelectionRange(
          editInput.current.value.length,
          editInput.current.value.length,
        );
      selectEditText.current = true;
    }
  }, [editing]);
  useEffect(() => {
    if (expanded) viewport.current?.focus();
  }, [expanded]);
  useEffect(() => {
    if (!data.topics.some((topic) => topic.id === selected)) {
      setSelected(root.id);
      setEditing(null);
    }
  }, [node]);
  const select = (id: string) => {
    setSelected(id);
    setEditing(null);
    viewport.current?.focus({ preventScroll: true });
    const position = getPos();
    if (typeof position === "number" && editable) editor.commands.setNodeSelection(position);
  };
  const add = (child: boolean) => {
    const id = addTopic(editor, getPos, current.id, child);
    if (id) {
      setSelected(id);
      setEditing(id);
    } else setMessage("已达到节点或层级上限，请调整结构后重试");
  };
  const remove = async () => {
    const branch = descendantsOf(data.topics, current.id);
    if (
      branch.size > 1 &&
      !(await ask(
        "删除此分支？",
        `这会删除当前主题及 ${branch.size - 1} 个子主题，可通过撤销恢复。`,
      ))
    )
      return;
    const parent = deleteTopic(editor, getPos, current.id);
    if (parent) {
      setSelected(parent);
      setEditing(null);
    }
  };
  const key = (event: React.KeyboardEvent) => {
    if (!(event.target as HTMLElement).closest("[data-diagram-canvas]")) return;
    if (event.nativeEvent.isComposing) return;
    if (
      event.target instanceof HTMLTextAreaElement ||
      (event.target as HTMLElement).closest(".diagram-inspector")
    )
      return;
    const input = event.target instanceof HTMLInputElement;
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      if (editing) {
        setEditing(null);
        viewport.current?.focus();
      } else if (expanded) setExpanded(false);
      return;
    }
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "z") {
      event.preventDefault();
      event.stopPropagation();
      if (editable) {
        if (event.shiftKey) editor.commands.redo();
        else editor.commands.undo();
      }
      return;
    }
    if (!input && editable && event.altKey && ["ArrowUp", "ArrowDown"].includes(event.key)) {
      event.preventDefault();
      event.stopPropagation();
      moveTopicOrder(editor, getPos, current.id, event.key === "ArrowUp" ? -1 : 1);
      return;
    }
    if (!input && editable && event.key === " ") {
      event.preventDefault();
      event.stopPropagation();
      changeTopic(editor, getPos, current.id, { collapsed: !current.collapsed });
      return;
    }
    if (
      !input &&
      editable &&
      event.key.length === 1 &&
      !event.metaKey &&
      !event.ctrlKey &&
      !event.altKey
    ) {
      event.preventDefault();
      event.stopPropagation();
      selectEditText.current = false;
      changeTopic(editor, getPos, current.id, { text: event.key });
      setEditing(current.id);
      return;
    }
    if (!input && editable && (event.key === "Process" || event.keyCode === 229)) {
      setEditing(current.id);
      return;
    }
    if (input && event.key === "Enter") {
      event.preventDefault();
      event.stopPropagation();
      setEditing(null);
      viewport.current?.focus();
      return;
    }
    if (input && event.key !== "Tab") {
      event.stopPropagation();
      return;
    }
    if (editable && ["Enter", "Tab", "Delete", "Backspace", "F2"].includes(event.key)) {
      event.preventDefault();
      event.stopPropagation();
      if (event.key === "Tab" && event.shiftKey) {
        const parent = data.topics.find((topic) => topic.id === current.parent);
        if (parent?.parent) reparentTopic(editor, getPos, current.id, parent.parent);
      } else if (event.key === "Enter" || event.key === "Tab") add(event.key === "Tab");
      else if (event.key === "F2") setEditing(current.id);
      else void remove();
      return;
    }
    if (event.key.startsWith("Arrow")) {
      event.preventDefault();
      event.stopPropagation();
      if (event.key === "ArrowLeft" && current.parent) select(current.parent);
      else if (event.key === "ArrowRight") {
        const child = data.topics
          .filter((topic) => topic.parent === current.id)
          .sort((a, b) => a.order - b.order)[0];
        if (current.collapsed && editable)
          changeTopic(editor, getPos, current.id, { collapsed: false });
        if (child) select(child.id);
      } else {
        const order: string[] = [];
        const walk = (parent: string | null) => {
          for (const topic of data.topics
            .filter((topic) => topic.parent === parent)
            .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id))) {
            if (!byId.has(topic.id)) continue;
            order.push(topic.id);
            walk(topic.id);
          }
        };
        walk(null);
        const index = order.indexOf(current.id),
          target = order[index + (event.key === "ArrowUp" ? -1 : 1)];
        if (target) select(target);
      }
    }
  };
  const zoom = (scale: number) => {
    const next = Math.max(0.1, Math.min(2, scale));
    setView((old) => ({
      scale: next,
      x: viewportWidth / 2 - ((viewportWidth / 2 - old.x) * next) / old.scale,
      y: height / 2 - ((height / 2 - old.y) * next) / old.scale,
    }));
  };
  const exportDiagram = async (exportFormat: string) => {
    setBusy(true);
    setMessage("");
    try {
      const name = (root.text || "思维导图").replace(/[\\/:*?"<>|]/g, "_");
      if (exportFormat === "svg") downloadDoc(diagramToSvg(data), `${name}.svg`, "image/svg+xml");
      else if (exportFormat === "md")
        downloadDoc(diagramOutline(data), `${name}.md`, "text/markdown;charset=utf-8");
      else {
        const bytes = await exportDiagramXmind(data);
        downloadDoc(new Uint8Array(bytes).buffer, `${name}.xmind`, "application/octet-stream");
        if (data.kind === "flowchart")
          setMessage("XMind 保留层级结构，附加连线和流程节点形状不包含在内");
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "导出失败");
    } finally {
      setBusy(false);
    }
  };
  const replaceDiagram = async (file: File) => {
    setBusy(true);
    setMessage("");
    try {
      if (file.size > 8 * 1024 * 1024) throw new Error("XMind 文件不能超过 8 MB");
      const imported = await importDiagramXmind(
        new Uint8Array(await file.arrayBuffer()),
        file.name.replace(/\.xmind$/i, ""),
      );
      const next = imported.data;
      const rootId = next.topics.find((topic) => topic.parent === null)!.id;
      if (!(await ask("导入并替换当前导图？", "当前导图可以通过撤销恢复，其他正文不会改变。")))
        return;
      const position = getPos();
      if (typeof position !== "number") return;
      const content = next.topics.map(({ text, ...attrs }) =>
        editor.schema.nodes.diagramTopic.create(attrs, text ? editor.schema.text(text) : undefined),
      );
      const live = editor.state.doc.nodeAt(position);
      if (!live) return;
      editor.view.dispatch(
        editor.state.tr
          .replaceWith(position + 1, position + live.nodeSize - 1, content)
          .setNodeMarkup(position, undefined, { kind: next.kind, layout: next.layout }),
      );
      setSelected(rootId);
      setMessage(imported.warnings.length ? imported.warnings.join("；") : "导图已导入");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "导入失败");
    } finally {
      setBusy(false);
    }
  };
  const arrange = () => {
    resetDiagramLayout(editor, getPos);
    fitPositions(
      layoutDiagram({
        ...data,
        topics: data.topics.map((topic) => ({ ...topic, x: null, y: null })),
      }),
    );
  };
  const moreAction = (action: string) => {
    if (action === "outline") setOutlineEditor(true);
    else if (action === "import") importInput.current?.click();
    else if (action.startsWith("export:")) void exportDiagram(action.slice(7));
    else if (action === "delete")
      void ask("删除整个导图？", "可通过撤销恢复。").then((ok) => {
        if (ok && editor.isEditable) deleteNode();
      });
  };
  return (
    <NodeViewWrapper
      contentEditable={false}
      className={`doc-diagram rounded-lg ${expanded ? "is-expanded ui-surface fixed inset-4 z-[100] flex flex-col bg-ui-panel shadow-2xl" : "relative bg-ui-panel"}`}
      data-doc-diagram
      data-editable={editable}
      onKeyDown={key}
    >
      <NodeViewContent className="hidden" />
      <img
        className="diagram-print-preview"
        src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(diagramToSvg(data))}`}
        alt={data.kind === "mindmap" ? "思维导图" : "流程图"}
      />
      {(editable || expanded) && (
        <div className="diagram-card-toolbar" role="toolbar" aria-label="导图工具栏">
          <div className="diagram-identity" title={root.text || "未命名导图"}>
            {root.text || "未命名导图"}
          </div>
          <div className="diagram-global-actions">
            {editable && (
              <>
                <div className="diagram-action-group" role="group" aria-label="编辑历史">
                  <DocButton
                    label="撤销导图操作"
                    icon={<Undo2 size={16} />}
                    disabled={!editor.can().undo()}
                    onClick={() => editor.commands.undo()}
                  />
                  <DocButton
                    label="重做导图操作"
                    icon={<Redo2 size={16} />}
                    disabled={!editor.can().redo()}
                    onClick={() => editor.commands.redo()}
                  />
                </div>
                <div className="diagram-action-group" role="group" aria-label="导图管理">
                  <DocButton
                    label="导图设置"
                    icon={<Settings size={16} />}
                    active={settings}
                    onClick={() => {
                      setSettings(!settings);
                      setDetails(false);
                    }}
                  />
                  <Select
                    ariaLabel="导图更多操作"
                    chevronSize={12}
                    value=""
                    className="diagram-more-select"
                    options={[
                      { value: "", label: "更多" },
                      { value: "outline", label: "大纲批量编辑" },
                      { value: "export:svg", label: "导出 SVG 图片", disabled: busy },
                      {
                        value: "export:xmind",
                        label: data.kind === "flowchart" ? "导出 XMind（层级）" : "导出 XMind",
                        disabled: busy,
                      },
                      { value: "export:md", label: "导出文字大纲", disabled: busy },
                      { value: "import", label: "导入 XMind", disabled: busy },
                      { value: "delete", label: "删除整个导图" },
                    ]}
                    onChange={moreAction}
                  />
                </div>
              </>
            )}
            <DocButton
              label={expanded ? "退出全屏" : editable ? "全屏编辑导图" : "全屏查看导图"}
              icon={expanded ? <X size={16} /> : <Maximize2 size={16} />}
              onClick={() => setExpanded((value) => !value)}
            />
          </div>
        </div>
      )}
      {editable && outlineEditor && (
        <DiagramOutlineEditor
          editor={editor}
          getPos={getPos}
          data={data}
          close={() => setOutlineEditor(false)}
        />
      )}
      <div className="diagram-workspace" style={{ height }}>
        <div
          data-diagram-canvas
          ref={viewport}
          tabIndex={0}
          role="tree"
          aria-label={`${data.kind === "mindmap" ? "思维导图" : "流程图"}${editable ? "编辑区" : "阅读区"}`}
          className="diagram-canvas relative overflow-hidden bg-ui-canvas outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ui-ring"
          style={{
            height,
            backgroundImage: editable
              ? "radial-gradient(var(--slate-5) 1px, transparent 1px)"
              : "none",
            backgroundSize: "18px 18px",
          }}
          onDoubleClick={(event) => {
            if (!editable && !(event.target as HTMLElement).closest("button, input"))
              setExpanded(true);
          }}
          onPointerDown={(event) => {
            if (
              event.button !== 0 ||
              (event.target as HTMLElement).closest("[data-diagram-topic-id]")
            )
              return;
            setEditing(null);
            viewport.current?.focus();
            event.currentTarget.setPointerCapture(event.pointerId);
            drag.current = {
              startX: event.clientX,
              startY: event.clientY,
              x: view.x,
              y: view.y,
              moved: false,
              nextX: view.x,
              nextY: view.y,
            };
          }}
          onPointerMove={(event) => {
            const start = drag.current;
            if (!start) return;
            const dx = event.clientX - start.startX,
              dy = event.clientY - start.startY;
            if (Math.abs(dx) + Math.abs(dy) > 4) start.moved = true;
            if (start.id) {
              const hovered = document
                .elementsFromPoint(event.clientX, event.clientY)
                .map(
                  (element) =>
                    element.closest<HTMLElement>("[data-diagram-topic-id]")?.dataset.diagramTopicId,
                )
                .find((id) => id && id !== start.id);
              const target =
                hovered && !descendantsOf(data.topics, start.id).has(hovered) ? hovered : null;
              drop.current = target;
              setDropTarget(target);
              start.nextX = start.x + dx / view.scale;
              start.nextY = start.y + dy / view.scale;
              if (start.moved) setPreview({ id: start.id, x: start.nextX, y: start.nextY });
            } else setView((old) => ({ ...old, x: start.x + dx, y: start.y + dy }));
          }}
          onPointerUp={(event) => {
            const start = drag.current;
            if (start?.id && start.moved && drop.current && !event.altKey)
              reparentTopic(editor, getPos, start.id, drop.current);
            else if (start?.id && start.moved)
              changeTopic(editor, getPos, start.id, {
                x: Math.round(start.nextX),
                y: Math.round(start.nextY),
              });
            drag.current = null;
            drop.current = null;
            setDropTarget(null);
            setPreview(null);
          }}
          onPointerCancel={() => {
            drag.current = null;
            drop.current = null;
            setDropTarget(null);
            setPreview(null);
          }}
        >
          <div
            className="absolute left-0 top-0"
            style={{
              transform: `translate(${view.x}px,${view.y}px) scale(${view.scale})`,
              transformOrigin: "0 0",
            }}
          >
            <svg
              className="pointer-events-none absolute left-0 top-0 overflow-visible"
              width="1"
              height="1"
              aria-hidden="true"
            >
              <defs>
                <marker
                  id={marker}
                  viewBox="0 0 10 10"
                  refX="7"
                  refY="5"
                  markerWidth="8"
                  markerHeight="8"
                  markerUnits="userSpaceOnUse"
                  orient="auto-start-reverse"
                >
                  <path
                    d="M2 2L7 5L2 8"
                    fill="none"
                    stroke="context-stroke"
                    strokeWidth="1.25"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </marker>
              </defs>
              {positions
                .flatMap((topic) => [
                  ...(topic.topic.parent ? [{ from: topic.topic.parent, to: topic.topic.id }] : []),
                  ...topic.topic.links.map((to) => ({ from: topic.topic.id, to })),
                ])
                .map((edge, index) => {
                  const from = byId.get(edge.from),
                    to = byId.get(edge.to);
                  return from && to ? (
                    <path
                      key={`${edge.from}-${edge.to}-${index}`}
                      d={connectionPath(from, to, data.layout === "down")}
                      fill="none"
                      stroke={to.topic.color}
                      strokeWidth={1.5}
                      strokeOpacity={0.8}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      markerEnd={data.kind === "flowchart" ? `url(#${marker})` : undefined}
                    />
                  ) : null;
                })}
              {positions.map((item) => {
                const active = editable && selected === item.topic.id,
                  fill =
                    item.topic.parent === null
                      ? item.topic.color
                      : !editable && data.kind === "mindmap"
                        ? "transparent"
                        : "white";
                const stroke =
                  !editable && data.kind === "mindmap" && item.topic.parent !== null
                    ? "none"
                    : item.topic.color;
                return data.kind === "flowchart" && item.topic.shape === "diamond" ? (
                  <polygon
                    key={item.topic.id}
                    points={`${item.x + item.w / 2},${item.y - 8} ${item.x + item.w + 12},${item.y + item.h / 2} ${item.x + item.w / 2},${item.y + item.h + 8} ${item.x - 12},${item.y + item.h / 2}`}
                    fill={fill}
                    stroke={stroke}
                    strokeWidth={active ? 1.5 : 0.75}
                  />
                ) : (
                  <rect
                    key={item.topic.id}
                    x={item.x}
                    y={item.y}
                    width={item.w}
                    height={item.h}
                    rx={item.topic.shape === "rect" ? 3 : item.topic.parent === null ? 8 : 5}
                    fill={fill}
                    stroke={stroke}
                    strokeWidth={active ? 1.5 : 0.75}
                  />
                );
              })}
            </svg>
            {positions.map((item) => (
              <div
                key={item.topic.id}
                data-diagram-topic-id={item.topic.id}
                className={`absolute ${dropTarget === item.topic.id ? "ring-4 ring-ui-accent/30 rounded-lg" : ""}`}
                style={{ left: item.x, top: item.y, width: item.w, height: item.h }}
              >
                {editing === item.topic.id && editable ? (
                  <input
                    ref={editInput}
                    aria-label="编辑主题名称"
                    maxLength={500}
                    value={item.topic.text}
                    className="h-full w-full rounded-md border-2 border-ui-accent bg-white px-3 text-center text-sm text-[#1f2329] outline-none"
                    onChange={(event) =>
                      changeTopic(editor, getPos, item.topic.id, { text: event.target.value })
                    }
                    onBlur={() => setEditing(null)}
                    onPointerDown={(event) => event.stopPropagation()}
                  />
                ) : (
                  <button
                    role="treeitem"
                    aria-level={item.depth + 1}
                    aria-selected={editable ? selected === item.topic.id : undefined}
                    aria-label={item.topic.text || "空白主题"}
                    className="h-full w-full select-none truncate rounded-md px-3 text-center text-sm outline-none focus-visible:ring-2 focus-visible:ring-ui-ring"
                    style={{
                      color: item.topic.parent === null ? "#ffffff" : "#1f2329",
                      fontWeight: item.topic.parent === null ? 600 : 400,
                    }}
                    onClick={() => {
                      if (!drag.current?.moved) select(item.topic.id);
                    }}
                    onDoubleClick={() => {
                      if (editable) {
                        setSelected(item.topic.id);
                        setEditing(item.topic.id);
                      }
                    }}
                    onPointerDown={(event) => {
                      event.stopPropagation();
                      if (event.button !== 0 || !editable) return;
                      setSelected(item.topic.id);
                      event.currentTarget.setPointerCapture(event.pointerId);
                      drag.current = {
                        id: item.topic.id,
                        startX: event.clientX,
                        startY: event.clientY,
                        x: item.x,
                        y: item.y,
                        nextX: item.x,
                        nextY: item.y,
                        moved: false,
                      };
                    }}
                  >
                    {item.topic.text || "主题"}
                  </button>
                )}
                {(item.topic.priority || item.topic.note || item.topic.done) && (
                  <div className="pointer-events-none absolute -top-3 left-2 flex gap-1 text-[9px]">
                    {!!item.topic.priority && (
                      <span className="rounded bg-ui-panel px-1 text-ui-accent shadow-sm">
                        P{item.topic.priority}
                      </span>
                    )}
                    {item.topic.done && (
                      <span className="rounded bg-ui-panel px-1 text-emerald-700 shadow-sm">
                        已完成
                      </span>
                    )}
                    {item.topic.note && (
                      <span className="rounded bg-ui-panel px-1 text-ui-muted shadow-sm">备注</span>
                    )}
                  </div>
                )}
                {editable && selected === item.topic.id && !editing && (
                  <button
                    type="button"
                    aria-label={`为${item.topic.text}添加子主题`}
                    className="diagram-node-add absolute -bottom-7 left-1/2 grid size-5 -translate-x-1/2 place-items-center rounded-md bg-ui-panel text-ui-accent hover:bg-ui-accent-soft"
                    onPointerDown={(event) => event.stopPropagation()}
                    onClick={(event) => {
                      event.stopPropagation();
                      add(true);
                    }}
                  >
                    <Plus size={12} />
                  </button>
                )}
                {editable && data.topics.some((topic) => topic.parent === item.topic.id) && (
                  <button
                    aria-label={item.topic.collapsed ? "展开分支" : "折叠分支"}
                    disabled={!editable}
                    className="diagram-node-toggle absolute -right-6 top-1/2 grid size-5 -translate-y-1/2 place-items-center rounded-md text-ui-muted hover:bg-ui-panel hover:text-ui-accent"
                    onPointerDown={(event) => event.stopPropagation()}
                    onClick={() => {
                      setSelected(item.topic.id);
                      setEditing(null);
                      changeTopic(editor, getPos, item.topic.id, {
                        collapsed: !item.topic.collapsed,
                      });
                    }}
                  >
                    {item.topic.collapsed ? <ChevronRight size={12} /> : <ChevronDown size={12} />}
                  </button>
                )}
              </div>
            ))}
          </div>
          {(editable || expanded) && (
            <div
              className="diagram-view-controls absolute bottom-3 right-3 flex items-center gap-1 rounded-md p-1"
              onPointerDown={(event) => event.stopPropagation()}
            >
              <DocButton
                label="缩小导图"
                icon={<Minus size={14} />}
                onClick={() => zoom(view.scale - 0.1)}
              />
              <span className="w-10 text-center text-[11px] text-ui-muted">
                {Math.round(view.scale * 100)}%
              </span>
              <DocButton
                label="放大导图"
                icon={<Plus size={14} />}
                onClick={() => zoom(view.scale + 0.1)}
              />
              <button className={`${formButton} text-ui-muted hover:text-ui-accent`} onClick={fit}>
                适应
              </button>
            </div>
          )}
          {dropTarget && (
            <div className="pointer-events-none absolute bottom-3 left-3 rounded-md border border-ui-border bg-ui-panel px-3 py-2 text-xs text-ui-accent">
              松开以移入此主题
            </div>
          )}
        </div>
        {editable && (details || settings) && (
          <DiagramInspector
            mode={settings ? "diagram" : "topic"}
            data={data}
            current={current}
            editor={editor}
            getPos={getPos}
            onLayout={(layout) => {
              updateAttributes({ layout });
              resetDiagramLayout(editor, getPos);
            }}
            onArrange={arrange}
            close={() => {
              setDetails(false);
              setSettings(false);
              viewport.current?.focus({ preventScroll: true });
            }}
          />
        )}
      </div>
      {editable && (
        <div className="diagram-actions">
          <div className="diagram-topic-actions" role="group" aria-label="选中主题操作">
            <button
              className={`${formButton} ${primaryButton}`}
              disabled={busy}
              onClick={() => add(true)}
            >
              <Plus size={15} />
              子主题
            </button>
            <button
              className={`${formButton} ${secondaryButton}`}
              disabled={busy || !current.parent}
              onClick={() => add(false)}
            >
              同级
            </button>
            <DocButton
              label="编辑选中主题 F2"
              icon={<Type size={16} />}
              onClick={() => setEditing(current.id)}
            />
            <DocButton
              label="主题详情"
              icon={<MessageSquare size={16} />}
              active={details}
              onClick={() => {
                setDetails(!details);
                setSettings(false);
              }}
            />
            <DocButton
              label="删除选中分支"
              icon={<Trash2 size={16} />}
              disabled={!current.parent}
              onClick={() => void remove()}
            />
          </div>
        </div>
      )}
      {message && (
        <div className="diagram-hint flex min-h-8 items-center gap-2 px-3 text-[11px] text-ui-muted">
          <span role="status" className="flex items-center gap-1">
            <Check size={12} />
            {message}
          </span>
        </div>
      )}
      <input
        ref={importInput}
        type="file"
        accept=".xmind"
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) void replaceDiagram(file);
        }}
      />
    </NodeViewWrapper>
  );
}

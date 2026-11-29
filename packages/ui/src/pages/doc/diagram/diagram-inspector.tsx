import { useEffect, useRef } from "react";
import type { Editor } from "@tiptap/core";
import { X, RotateCcw } from "@folio/components/icons";
import { Select } from "@folio/components/select";
import { formButton, inputControl, secondaryButton } from "@folio/components/styles";
import { DocButton } from "../doc-toolbar";
import { applyDiagramTheme, changeTopic, reparentTopic } from "./diagram-document";
import {
  descendantsOf,
  DIAGRAM_COLORS,
  type DiagramData,
  type DiagramTopic,
} from "./diagram-model";

const diagramThemes = {
  tea: ["#4c6d3f", "#6f8a58", "#869d6e", "#516e60"],
  colorful: DIAGRAM_COLORS,
  ink: ["#475569", "#64748b", "#78716c"],
};

export function DiagramInspector({
  mode,
  data,
  current,
  editor,
  getPos,
  onLayout,
  onArrange,
  close,
}: {
  mode: "diagram" | "topic";
  data: DiagramData;
  current: DiagramTopic;
  editor: Editor;
  getPos: () => number | undefined;
  onLayout: (layout: string) => void;
  onArrange: () => void;
  close: () => void;
}) {
  const panel = useRef<HTMLElement>(null);
  useEffect(() => {
    panel.current?.focus({ preventScroll: true });
  }, [mode]);
  const forbidden = descendantsOf(data.topics, current.id);
  const field = "diagram-setting-field";
  const theme =
    Object.entries(diagramThemes).find(([, colors]) =>
      data.topics.every((topic) => colors.includes(topic.color.toLowerCase())),
    )?.[0] ?? "custom";
  const colorOptions = DIAGRAM_COLORS.map((color, index) => ({
    value: color,
    label: ["茶绿", "紫色", "蓝色", "橙色", "红色", "灰色"][index],
  }));
  if (!colorOptions.some((option) => option.value === current.color))
    colorOptions.push({ value: current.color, label: `自定义 ${current.color.toUpperCase()}` });
  return (
    <aside
      ref={panel}
      tabIndex={-1}
      className="diagram-inspector"
      aria-label={mode === "diagram" ? "导图设置" : "主题详情"}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key === "Escape") {
          event.preventDefault();
          close();
        }
      }}
    >
      <div className="diagram-inspector-heading">
        <span>{mode === "diagram" ? "导图设置" : "主题详情"}</span>
        <DocButton
          label={mode === "diagram" ? "关闭导图设置" : "关闭主题详情"}
          icon={<X size={15} />}
          onClick={close}
        />
      </div>
      <div className="diagram-inspector-content">
        {mode === "diagram" ? (
          <>
            <label className={field}>
              布局
              <Select
                ariaLabel="导图布局"
                value={data.layout}
                className={`${inputControl} w-full`}
                options={[
                  { value: "balanced", label: "思维导图" },
                  { value: "right", label: "向右展开" },
                  { value: "down", label: "组织结构" },
                ]}
                onChange={onLayout}
              />
            </label>
            <div className={field}>
              配色
              <div className="diagram-color-options" role="radiogroup" aria-label="导图配色">
                {Object.entries(diagramThemes).map(([key, colors]) => (
                  <button
                    key={key}
                    type="button"
                    role="radio"
                    aria-label={{ tea: "茶绿", colorful: "缤纷", ink: "墨色" }[key]}
                    title={{ tea: "茶绿", colorful: "缤纷", ink: "墨色" }[key]}
                    aria-checked={theme === key}
                    className="diagram-color-swatch"
                    style={{
                      background: `conic-gradient(${colors.map((color, index) => `${color} ${(index / colors.length) * 100}% ${((index + 1) / colors.length) * 100}%`).join(",")})`,
                    }}
                    onClick={() => applyDiagramTheme(editor, getPos, colors)}
                  />
                ))}
              </div>
            </div>
            <button className={`${formButton} ${secondaryButton} w-full`} onClick={onArrange}>
              <RotateCcw size={15} />
              自动整理布局
            </button>
          </>
        ) : (
          <>
            <div className="diagram-inspector-topic" title={current.text}>
              {current.text || "空白主题"}
            </div>
            <div className={field}>
              颜色
              <div className="diagram-color-options" role="radiogroup" aria-label="主题颜色">
                {colorOptions.map(({ value, label }) => (
                  <button
                    key={value}
                    type="button"
                    role="radio"
                    aria-label={label}
                    title={label}
                    aria-checked={current.color.toLowerCase() === value.toLowerCase()}
                    className="diagram-color-swatch"
                    style={{ backgroundColor: value }}
                    onClick={() => changeTopic(editor, getPos, current.id, { color: value })}
                  />
                ))}
              </div>
            </div>
            {current.parent && (
              <label className={field}>
                所属主题
                <Select
                  ariaLabel="移动主题到"
                  value={current.parent}
                  className={`${inputControl} w-full`}
                  options={data.topics
                    .filter((topic) => !forbidden.has(topic.id))
                    .map((topic) => ({ value: topic.id, label: topic.text || "空白主题" }))}
                  onChange={(parent) => reparentTopic(editor, getPos, current.id, parent)}
                />
              </label>
            )}
            {data.kind === "flowchart" && (
              <>
                <label className={field}>
                  节点形状
                  <Select
                    ariaLabel="节点形状"
                    value={current.shape}
                    className={`${inputControl} w-full`}
                    options={[
                      { value: "round", label: "圆角" },
                      { value: "rect", label: "矩形" },
                      { value: "diamond", label: "判断" },
                    ]}
                    onChange={(shape) =>
                      changeTopic(editor, getPos, current.id, {
                        shape: shape as DiagramTopic["shape"],
                      })
                    }
                  />
                </label>
                <label className={field}>
                  附加连线
                  <Select
                    ariaLabel="连接到其他节点"
                    value=""
                    className={`${inputControl} w-full`}
                    options={[
                      { value: "", label: "连接到其他节点" },
                      ...data.topics
                        .filter(
                          (topic) => topic.id !== current.id && !current.links.includes(topic.id),
                        )
                        .map((topic) => ({ value: topic.id, label: topic.text || "空白节点" })),
                    ]}
                    onChange={(target) => {
                      if (target)
                        changeTopic(editor, getPos, current.id, {
                          links: [...current.links, target],
                        });
                    }}
                  />
                </label>
                {!!current.links.length && (
                  <button
                    className={`${formButton} ${secondaryButton} w-full`}
                    onClick={() => changeTopic(editor, getPos, current.id, { links: [] })}
                  >
                    清除附加连线
                  </button>
                )}
              </>
            )}
            <label className={field}>
              优先级
              <Select
                ariaLabel="主题优先级"
                value={String(current.priority ?? 0)}
                className={`${inputControl} w-full`}
                options={[
                  { value: "0", label: "无优先级" },
                  { value: "1", label: "P1 · 高" },
                  { value: "2", label: "P2 · 中" },
                  { value: "3", label: "P3 · 低" },
                ]}
                onChange={(value) =>
                  changeTopic(editor, getPos, current.id, { priority: Number(value) })
                }
              />
            </label>
            <label className="diagram-setting-check">
              <input
                type="checkbox"
                checked={!!current.done}
                onChange={(event) =>
                  changeTopic(editor, getPos, current.id, { done: event.target.checked })
                }
              />
              标记完成
            </label>
            <label className={field}>
              备注
              <textarea
                aria-label="主题备注"
                maxLength={2000}
                value={current.note ?? ""}
                className={`${inputControl} min-h-24 w-full resize-y !p-2 text-xs leading-5`}
                placeholder="记录补充信息…"
                onChange={(event) =>
                  changeTopic(editor, getPos, current.id, { note: event.target.value })
                }
              />
            </label>
          </>
        )}
      </div>
    </aside>
  );
}

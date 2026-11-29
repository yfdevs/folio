// @vitest-environment happy-dom
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { EditorContent } from "@tiptap/react";
import { Editor } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import { expect, test, vi } from "vite-plus/test";
import {
  DiagramNode,
  DiagramTopicNode,
} from "../packages/ui/src/pages/doc/diagram/diagram-extension";
import { createDiagram } from "../packages/ui/src/pages/doc/diagram/diagram-model";
import {
  diagramNodeContent,
  readDiagramNode,
} from "../packages/ui/src/pages/doc/diagram/diagram-document";

test("canvas typing preserves the first character and dragging a node onto another branch changes its parent", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const capture = vi.fn();
  Object.defineProperty(HTMLElement.prototype, "setPointerCapture", {
    configurable: true,
    value: capture,
  });
  const host = document.createElement("div");
  document.body.append(host);
  const data = createDiagram("mindmap"),
    child = data.topics[1],
    target = data.topics[2];
  const editor = new Editor({
    element: document.createElement("div"),
    extensions: [StarterKit, DiagramNode, DiagramTopicNode],
    content: { type: "doc", content: [diagramNodeContent(data), { type: "paragraph" }] },
  });
  const root = createRoot(host);
  const pointer = (element: Element, name: string, x = 0, y = 0) =>
    element.dispatchEvent(
      new PointerEvent(name, { bubbles: true, pointerId: 1, clientX: x, clientY: y, button: 0 }),
    );
  try {
    await act(async () => root.render(createElement(EditorContent, { editor })));
    const canvas = host.querySelector("[data-diagram-canvas]")!;
    const source = host.querySelector(`[data-diagram-topic-id="${child.id}"] button`)!;
    const destination = host.querySelector(`[data-diagram-topic-id="${target.id}"] button`)!;
    await act(async () => source.dispatchEvent(new MouseEvent("click", { bubbles: true })));
    await act(async () =>
      canvas.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, key: "A" })),
    );
    const input = host.querySelector<HTMLInputElement>('[aria-label="编辑主题名称"]')!;
    expect(input.value).toBe("A");
    expect(input.selectionStart).toBe(1);
    expect(input.selectionEnd).toBe(1);
    await act(async () =>
      input.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, key: "Enter" })),
    );
    const fresh = host.querySelector(`[data-diagram-topic-id="${child.id}"] button`)!;
    Object.defineProperty(document, "elementsFromPoint", {
      configurable: true,
      value: () => [fresh, destination],
    });
    await act(async () => {
      pointer(fresh, "pointerdown", 10, 10);
      pointer(canvas, "pointermove", 100, 100);
    });
    expect(host.textContent).toContain("松开以移入此主题");
    await act(async () => {
      pointer(canvas, "pointerup", 100, 100);
    });
    expect(
      readDiagramNode(editor.state.doc.nodeAt(0)!).topics.find((topic) => topic.id === child.id)
        ?.parent,
    ).toBe(target.id);
    expect(
      readDiagramNode(editor.state.doc.nodeAt(0)!).topics.find((topic) => topic.id === child.id)
        ?.text,
    ).toBe("A");
  } finally {
    await act(async () => root.unmount());
    editor.destroy();
    host.remove();
    Reflect.deleteProperty(document, "elementsFromPoint");
    Reflect.deleteProperty(HTMLElement.prototype, "setPointerCapture");
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  }
});

test("reading mode removes editing chrome, clears editing state and permits view-only zoom", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  // Use Motion's JS fallback: happy-dom rejects canceled native animation promises.
  const nativeAnimate = Object.getOwnPropertyDescriptor(Element.prototype, "animate");
  Reflect.deleteProperty(Element.prototype, "animate");
  const host = document.createElement("div");
  document.body.append(host);
  const data = createDiagram("mindmap");
  const editor = new Editor({
    extensions: [StarterKit, DiagramNode, DiagramTopicNode],
    content: { type: "doc", content: [diagramNodeContent(data), { type: "paragraph" }] },
  });
  const root = createRoot(host);
  const button = (label: string) =>
    host.querySelector<HTMLButtonElement>(`[aria-label="${label}"]`)!;
  try {
    await act(async () => root.render(createElement(EditorContent, { editor })));
    expect(host.querySelector('[aria-label="导图布局"]')).toBeNull();
    await act(async () => button("导图设置").click());
    expect(host.querySelector('[aria-label="导图布局"]')).not.toBeNull();
    expect(host.querySelector('[aria-label="主题颜色"]')).toBeNull();
    expect(host.querySelector("[data-diagram-canvas] .diagram-inspector")).toBeNull();
    expect(button("缤纷").getAttribute("aria-checked")).toBe("true");
    await act(async () => button("墨色").click());
    expect(button("墨色").getAttribute("aria-checked")).toBe("true");
    await act(async () => button("主题详情").click());
    expect(host.querySelectorAll(".diagram-inspector")).toHaveLength(1);
    expect(host.querySelector('[aria-label="导图布局"]')).toBeNull();
    expect(host.querySelector('[aria-label="主题颜色"]')).not.toBeNull();
    expect(button("自定义 #475569").getAttribute("aria-checked")).toBe("true");
    expect(host.querySelector(".diagram-inspector")).not.toBeNull();
    const original = editor.getJSON();
    await act(async () => editor.setEditable(false));
    expect(host.querySelector('[data-editable="false"]')).not.toBeNull();
    expect(host.querySelector(".diagram-actions")).toBeNull();
    expect(host.querySelector(".diagram-hint")).toBeNull();
    expect(host.querySelector(".diagram-inspector")).toBeNull();
    expect(host.querySelector(".diagram-node-add")).toBeNull();
    expect(host.querySelector('[aria-label="删除整个导图"]')).toBeNull();
    expect(host.querySelector('[aria-label="折叠分支"]')).toBeNull();
    expect(host.querySelector('[role="treeitem"][aria-selected]')).toBeNull();
    expect(host.querySelector(".diagram-card-toolbar")).toBeNull();
    expect(host.querySelector(".diagram-view-controls")).toBeNull();
    const canvas = host.querySelector<HTMLElement>("[data-diagram-canvas]")!;
    expect(canvas.style.backgroundImage).toBe("none");
    const stage = canvas.firstElementChild as HTMLElement;
    const before = stage.style.transform;
    // happy-dom models WheelEvent as UIEvent, so supply MouseEvent modifiers explicitly.
    const wheel = new WheelEvent("wheel", { bubbles: true, cancelable: true, deltaY: -80 });
    Object.defineProperties(wheel, {
      ctrlKey: { value: true },
      clientX: { value: 100 },
      clientY: { value: 100 },
    });
    await act(async () => canvas.dispatchEvent(wheel));
    expect(stage.style.transform).not.toBe(before);
    await act(async () =>
      canvas.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, key: "A" })),
    );
    expect(editor.getJSON()).toEqual(original);
    expect(host.querySelector('[aria-label="编辑主题名称"]')).toBeNull();
    await act(async () => canvas.dispatchEvent(new MouseEvent("dblclick", { bubbles: true })));
    expect(button("退出全屏")).not.toBeNull();
    expect(host.querySelector(".diagram-view-controls")).not.toBeNull();
    await act(async () => button("退出全屏").click());
    expect(host.querySelector(".diagram-card-toolbar")).toBeNull();
    expect(editor.getJSON()).toEqual(original);
    await act(async () => editor.setEditable(true));
    expect(host.querySelector(".diagram-actions")).not.toBeNull();
  } finally {
    await act(async () => {
      root.unmount();
      editor.destroy();
    });
    host.remove();
    if (nativeAnimate) Object.defineProperty(Element.prototype, "animate", nativeAnimate);
    vi.unstubAllGlobals();
  }
});

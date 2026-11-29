// @vitest-environment happy-dom
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { createWorkspaceServer } from "../packages/sdk/src/server";
import { expect, test } from "vite-plus/test";
import { Editor } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import Collaboration from "@tiptap/extension-collaboration";
import * as Y from "yjs";
import {
  DiagramNode,
  DiagramTopicNode,
} from "../packages/ui/src/pages/doc/diagram/diagram-extension";
import {
  addTopic,
  changeTopic,
  deleteTopic,
  diagramNodeContent,
  readDiagramNode,
  reparentTopic,
  insertDiagram,
} from "../packages/ui/src/pages/doc/diagram/diagram-document";
import {
  createDiagram,
  diagramToSvg,
  layoutDiagram,
  normalizeDiagram,
  visibleTopics,
} from "../packages/ui/src/pages/doc/diagram/diagram-model";
import { diagramToHtml } from "../packages/ui/src/pages/doc/diagram/diagram-format";
import {
  importDiagramXmind,
  exportDiagramXmind,
} from "../packages/ui/src/pages/doc/diagram/diagram-io";
import { readDocument, serializeDocument } from "../packages/ui/src/pages/doc/doc-format";

function createEditor(content?: object | string, doc?: Y.Doc) {
  return new Editor({
    element: document.createElement("div"),
    extensions: [
      StarterKit.configure({ undoRedo: doc ? false : undefined }),
      DiagramNode,
      DiagramTopicNode,
      ...(doc ? [Collaboration.configure({ document: doc, field: "document-body" })] : []),
    ],
    content,
  });
}
const current = (editor: Editor) => readDiagramNode(editor.state.doc.nodeAt(0)!);

test("diagram schema edits individual topics, protects cycles and roots, and supports undo", () => {
  const initial = createDiagram("mindmap"),
    editor = createEditor({
      type: "doc",
      content: [diagramNodeContent(initial), { type: "paragraph" }],
    });
  try {
    const id = initial.topics[1].id;
    changeTopic(editor, () => 0, id, { text: "需求分析" });
    expect(current(editor).topics.find((topic) => topic.id === id)?.text).toBe("需求分析");
    expect(editor.commands.undo()).toBe(true);
    expect(current(editor).topics.find((topic) => topic.id === id)?.text).toBe("分支主题 1");
    const child = addTopic(editor, () => 0, id, true)!;
    expect(current(editor).topics.find((topic) => topic.id === child)?.parent).toBe(id);
    expect(reparentTopic(editor, () => 0, id, child)).toBe(false);
    expect(deleteTopic(editor, () => 0, initial.topics[0].id)).toBeNull();
    expect(reparentTopic(editor, () => 0, child, initial.topics[2].id)).toBe(true);
    expect(deleteTopic(editor, () => 0, initial.topics[2].id)).toBe(initial.topics[0].id);
    expect(current(editor).topics.some((topic) => topic.id === child)).toBe(false);
    editor.setEditable(false);
    expect(changeTopic(editor, () => 0, id, { text: "不允许" })).toBe(false);
  } finally {
    editor.destroy();
  }
});

test("mind-map layouts are deterministic, folding retains hidden topics and exported SVG escapes labels", () => {
  const data = createDiagram("mindmap"),
    root = data.topics[0];
  for (const layout of ["balanced", "right", "down"] as const) {
    const one = layoutDiagram({ ...data, layout }),
      two = layoutDiagram({ ...data, layout });
    expect(one).toEqual(two);
    expect(one).toHaveLength(3);
    expect(one.every((topic) => [topic.x, topic.y, topic.w, topic.h].every(Number.isFinite))).toBe(
      true,
    );
  }
  root.collapsed = true;
  expect(visibleTopics(data)).toHaveLength(1);
  expect(data.topics).toHaveLength(3);
  root.text = '<script>alert("x")</script>';
  const svg = diagramToSvg(data);
  expect(svg).not.toContain("<script>");
  expect(svg).toContain("&#60;script&#62;");
  expect(
    normalizeDiagram({
      ...data,
      topics: data.topics.map((topic) =>
        topic.id === root.id ? { ...topic, parent: data.topics[1].id } : topic,
      ),
    }),
  ).toBeNull();
});

test("HTML and Markdown round trips preserve editable diagram structure, colors, links and folded states", async () => {
  const data = createDiagram("flowchart");
  data.topics[1].shape = "diamond";
  data.topics[1].collapsed = true;
  data.topics[1].color = "#10b981";
  data.topics[1].links = [data.topics[0].id];
  const editor = createEditor({
    type: "doc",
    content: [diagramNodeContent(data), { type: "paragraph" }],
  });
  const fromHtml = createEditor(editor.getHTML());
  try {
    expect(current(fromHtml)).toEqual(data);
    const exported = await serializeDocument(editor.getHTML(), "流程图文档", "", "md");
    expect(exported.data).toContain("```folio-diagram");
    const imported = await readDocument(new File([exported.data], "流程图.md"));
    const fromMd = createEditor(imported.html);
    expect(current(fromMd)).toEqual(data);
    fromMd.destroy();
    expect(diagramToHtml(data)).toContain("data-folio-diagram=");
  } finally {
    editor.destroy();
    fromHtml.destroy();
  }
});

test("different clients edit separate diagram topics and merge disconnected text changes without overwriting branches", () => {
  const seed = new Y.Doc(),
    seedEditor = createEditor(undefined, seed);
  seedEditor.commands.setContent({
    type: "doc",
    content: [diagramNodeContent(createDiagram("mindmap")), { type: "paragraph" }],
  });
  const bytes = Y.encodeStateAsUpdate(seed);
  seedEditor.destroy();
  seed.destroy();
  const a = new Y.Doc(),
    b = new Y.Doc();
  Y.applyUpdate(a, bytes);
  Y.applyUpdate(b, bytes);
  const ea = createEditor(undefined, a),
    eb = createEditor(undefined, b);
  try {
    const ids = current(ea).topics.map((topic) => topic.id);
    changeTopic(ea, () => 0, ids[1], { text: "需求设计" });
    changeTopic(eb, () => 0, ids[2], { text: "交付验收" });
    Y.applyUpdate(a, Y.encodeStateAsUpdate(b));
    Y.applyUpdate(b, Y.encodeStateAsUpdate(a));
    expect(current(ea).topics.map((topic) => topic.text)).toEqual(
      current(eb).topics.map((topic) => topic.text),
    );
    expect(current(ea).topics.find((topic) => topic.id === ids[1])?.text).toBe("需求设计");
    expect(current(ea).topics.find((topic) => topic.id === ids[2])?.text).toBe("交付验收");
    const before = current(ea).topics.find((topic) => topic.id === ids[1])!.text;
    changeTopic(ea, () => 0, ids[1], { text: `甲${before}` });
    changeTopic(eb, () => 0, ids[1], { text: `${before}乙` });
    Y.applyUpdate(a, Y.encodeStateAsUpdate(b));
    Y.applyUpdate(b, Y.encodeStateAsUpdate(a));
    expect(current(ea).topics.find((topic) => topic.id === ids[1])?.text).toBe(`甲${before}乙`);
    expect(current(eb).topics.find((topic) => topic.id === ids[1])?.text).toBe(`甲${before}乙`);
    ea.commands.undo();
    Y.applyUpdate(b, Y.encodeStateAsUpdate(a));
    expect(current(ea).topics.find((topic) => topic.id === ids[2])?.text).toBe("交付验收");
    expect(current(ea).topics.find((topic) => topic.id === ids[1])?.text).toContain("乙");
  } finally {
    ea.destroy();
    eb.destroy();
    a.destroy();
    b.destroy();
  }
});

test("XMind exports import back into an editable hierarchy with Chinese labels and fold state", async () => {
  const data = createDiagram("mindmap");
  data.topics[0].text = "知识体系";
  data.topics[0].collapsed = true;
  data.topics[1].color = "#10b981";
  const bytes = await exportDiagramXmind(data);
  const imported = await importDiagramXmind(bytes, "知识体系");
  expect(imported.data.topics.map((topic) => topic.text).sort()).toEqual(
    data.topics.map((topic) => topic.text).sort(),
  );
  expect(imported.data.topics.find((topic) => topic.parent === null)?.collapsed).toBe(true);
  expect(imported.data.topics.find((topic) => topic.text === data.topics[1].text)?.color).toBe(
    "#10b981",
  );
});

test("inserting a second diagram preserves the selected diagram and its topics", () => {
  const first = createDiagram("mindmap");
  const editor = createEditor({
    type: "doc",
    content: [diagramNodeContent(first), { type: "paragraph" }],
  });
  try {
    editor.commands.setNodeSelection(0);
    insertDiagram(editor, "flowchart");
    const diagrams: string[] = [];
    editor.state.doc.forEach((node) => {
      if (node.type.name === "diagram") diagrams.push(node.attrs.kind);
    });
    expect(diagrams).toEqual(["mindmap", "flowchart"]);
    expect(current(editor)).toEqual(first);
  } finally {
    editor.destroy();
  }
});

test("a concurrently added child stays visible when its parent branch was deleted", () => {
  const initial = createDiagram("mindmap"),
    seed = new Y.Doc(),
    seedEditor = createEditor(undefined, seed);
  seedEditor.commands.setContent({
    type: "doc",
    content: [diagramNodeContent(initial), { type: "paragraph" }],
  });
  const bytes = Y.encodeStateAsUpdate(seed);
  seedEditor.destroy();
  seed.destroy();
  const a = new Y.Doc(),
    b = new Y.Doc();
  Y.applyUpdate(a, bytes);
  Y.applyUpdate(b, bytes);
  const ea = createEditor(undefined, a),
    eb = createEditor(undefined, b);
  try {
    deleteTopic(ea, () => 0, initial.topics[1].id);
    const child = addTopic(eb, () => 0, initial.topics[1].id, true)!;
    changeTopic(eb, () => 0, child, { text: "并发新增主题" });
    Y.applyUpdate(a, Y.encodeStateAsUpdate(b));
    Y.applyUpdate(b, Y.encodeStateAsUpdate(a));
    expect(current(ea).topics.find((topic) => topic.id === child)?.text).toBe("并发新增主题");
    expect(current(ea).topics.find((topic) => topic.id === child)?.parent).toBe(
      initial.topics[0].id,
    );
    expect(current(eb)).toEqual(current(ea));
  } finally {
    ea.destroy();
    eb.destroy();
    a.destroy();
    b.destroy();
  }
});

test("server history restores an editable diagram including theme, hierarchy, shape and extra edges", async () => {
  const dir = await mkdtemp(join(tmpdir(), "collab-diagram-history-"));
  const app = createWorkspaceServer({ projectRoot: process.cwd(), dataDir: dir });
  let editor: Editor | undefined;
  try {
    app.server.listen(0, "127.0.0.1");
    await once(app.server, "listening");
    const origin = `http://127.0.0.1:${(app.server.address() as AddressInfo).port}`;
    (window as unknown as { happyDOM: { setURL: (url: string) => void } }).happyDOM.setURL(origin);
    await (await fetch(`${origin}/api/documents/history-diagram`)).json();
    editor = createEditor(undefined, app.roomStore.getRoom("doc.history-diagram").doc);
    const data = createDiagram("flowchart");
    data.topics[1].text = "等待评审";
    data.topics[1].shape = "diamond";
    data.topics[1].color = "#10b981";
    data.topics[1].links = [data.topics[0].id];
    editor.commands.setContent({
      type: "doc",
      content: [diagramNodeContent(data), { type: "paragraph" }],
    });
    const response = await fetch(`${origin}/api/documents/history-diagram/versions`, {
      method: "POST",
      body: JSON.stringify({ name: "导图评审版" }),
    });
    expect(response.status).toBe(201);
    const version = (await response.json()) as { id: string };
    changeTopic(editor, () => 0, data.topics[1].id, {
      text: "已完成",
      shape: "rect",
      color: "#ef4444",
      links: [],
    });
    const restore = await fetch(
      `${origin}/api/documents/history-diagram/versions/${version.id}/restore`,
      { method: "POST", body: "{}" },
    );
    expect(restore.status).toBe(200);
    expect(current(editor)).toEqual(data);
  } finally {
    editor?.destroy();
    await app.close();
    await rm(dir, { recursive: true, force: true });
  }
});

test("templates, bulk outlines, branch themes, metadata and sibling order remain editable and undoable", async () => {
  const { createDiagramTemplate, parseDiagramOutline, DIAGRAM_TEMPLATES } =
    await import("../packages/ui/src/pages/doc/diagram/diagram-templates");
  const { applyDiagramOutline, applyDiagramTheme, moveTopicOrder } =
    await import("../packages/ui/src/pages/doc/diagram/diagram-document");
  for (const template of DIAGRAM_TEMPLATES) {
    const data = createDiagramTemplate(template.id);
    expect(normalizeDiagram(data)).toEqual(data);
    expect(layoutDiagram(data)).toHaveLength(data.topics.length);
  }
  const data = createDiagramTemplate("project");
  const editor = createEditor({
    type: "doc",
    content: [diagramNodeContent(data), { type: "paragraph" }],
  });
  try {
    const first = data.topics[1];
    changeTopic(editor, () => 0, first.id, { note: "负责人甲", priority: 1, done: true });
    const before = current(editor);
    const outline = (
      await import("../packages/ui/src/pages/doc/diagram/diagram-model")
    ).diagramOutline(before);
    const next = parseDiagramOutline(
      outline.replace("项目目标", "交付目标") + "\n  新分支",
      data.kind,
      before,
    );
    expect(applyDiagramOutline(editor, () => 0, next)).toBe(true);
    expect(current(editor).topics.find((topic) => topic.id === first.id)).toMatchObject({
      text: "交付目标",
      note: "负责人甲",
      priority: 1,
      done: true,
    });
    expect(current(editor).topics).toHaveLength(before.topics.length + 1);
    expect(applyDiagramTheme(editor, () => 0, ["#4c6d3f", "#869d6e"])).toBe(true);
    const themed = current(editor);
    const parent = themed.topics.find((topic) => topic.id === first.id)!;
    expect(
      themed.topics
        .filter((topic) => topic.parent === first.id)
        .every((topic) => topic.color === parent.color),
    ).toBe(true);
    expect(moveTopicOrder(editor, () => 0, first.id, 1)).toBe(true);
    expect(current(editor).topics.find((topic) => topic.id === first.id)?.order).toBe(1);
    const restored = createEditor(editor.getHTML());
    expect(current(restored).topics.find((topic) => topic.id === first.id)).toMatchObject({
      note: "负责人甲",
      priority: 1,
      done: true,
    });
    restored.destroy();
    editor.setEditable(false);
    expect(applyDiagramOutline(editor, () => 0, next)).toBe(false);
  } finally {
    editor.destroy();
  }
  for (const invalid of ["", "根\n错误第二个根", "根\n    跳级", "根\n 子主题"])
    expect(() => parseDiagramOutline(invalid, "mindmap")).toThrow();
  expect(parseDiagramOutline("根\n\t分支\n\t\t子主题", "mindmap").topics).toHaveLength(3);
});

test("inserting a bulk-outline line preserves existing topic IDs and notes after that line", async () => {
  const { parseDiagramOutline } =
    await import("../packages/ui/src/pages/doc/diagram/diagram-templates");
  const initial = parseDiagramOutline("项目\n  研发\n  测试", "mindmap");
  initial.topics[2].note = "保留这条备注";
  const next = parseDiagramOutline("项目\n  研发\n  新增分支\n  测试", "mindmap", initial);
  expect(next.topics[3]).toMatchObject({
    id: initial.topics[2].id,
    text: "测试",
    note: "保留这条备注",
  });
  expect(next.topics[2].id).not.toBe(initial.topics[2].id);
});

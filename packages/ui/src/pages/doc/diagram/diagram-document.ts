import { createId, textReplacement } from "@folio/core";
import type { Editor } from "@tiptap/core";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import { NodeSelection } from "@tiptap/pm/state";
import {
  createDiagram,
  DIAGRAM_COLORS,
  descendantsOf,
  normalizeDiagram,
  topicDepth,
  type DiagramData,
  type DiagramKind,
  type DiagramTopic,
} from "./diagram-model";

export function readDiagramNode(node: ProseMirrorNode): DiagramData {
  const topics: DiagramTopic[] = [];
  node.forEach((child) => {
    if (child.type.name === "diagramTopic")
      topics.push({ ...child.attrs, text: child.textContent } as DiagramTopic);
  });
  // A concurrent child addition must stay visible when another peer deletes its parent.
  const root = topics.find((topic) => topic.parent === null);
  if (root) {
    const byId = new Map(topics.map((topic) => [topic.id, topic]));
    for (const topic of topics) {
      if (topic === root) continue;
      let current: DiagramTopic | undefined = topic;
      const visited = new Set<string>();
      while (current?.parent !== null) {
        if (!current || visited.has(current.id) || visited.size > 32) {
          topic.parent = root.id;
          break;
        }
        visited.add(current.id);
        current = byId.get(current.parent);
      }
    }
  }
  return (
    normalizeDiagram({ kind: node.attrs.kind, layout: node.attrs.layout, topics }) ||
    createDiagram(node.attrs.kind === "flowchart" ? "flowchart" : "mindmap")
  );
}
export function diagramNodeContent(data: DiagramData) {
  return {
    type: "diagram",
    attrs: { kind: data.kind, layout: data.layout },
    content: data.topics.map(({ text, ...attrs }) => ({
      type: "diagramTopic",
      attrs,
      ...(text ? { content: [{ type: "text", text }] } : {}),
    })),
  };
}
function liveDiagram(editor: Editor, getPos: () => number | undefined) {
  const pos = getPos(),
    node = typeof pos === "number" ? editor.state.doc.nodeAt(pos) : null;
  return typeof pos === "number" && node?.type.name === "diagram"
    ? { pos, node, data: readDiagramNode(node) }
    : null;
}
export function topicPositions(node: ProseMirrorNode, pos: number) {
  const topics: { node: ProseMirrorNode; pos: number; id: string }[] = [];
  node.forEach((child, offset) => {
    if (child.type.name === "diagramTopic")
      topics.push({ node: child, pos: pos + 1 + offset, id: child.attrs.id });
  });
  return topics;
}
export function changeTopic(
  editor: Editor,
  getPos: () => number | undefined,
  id: string,
  patch: Partial<DiagramTopic>,
) {
  if (!editor.isEditable) return false;
  const live = liveDiagram(editor, getPos);
  if (!live) return false;
  const current = topicPositions(live.node, live.pos).find((topic) => topic.id === id);
  if (!current) return false;
  const { text, ...attrs } = patch;
  const transaction = editor.state.tr;
  if (Object.keys(attrs).length)
    transaction.setNodeMarkup(current.pos, undefined, { ...current.node.attrs, ...attrs });
  if (text !== undefined) {
    const change = textReplacement(current.node.textContent, text.slice(0, 500));
    transaction.insertText(
      change.insert,
      current.pos + 1 + change.start,
      current.pos + 1 + change.start + change.deleteCount,
    );
  }
  editor.view.dispatch(transaction);
  return true;
}
export function addTopic(
  editor: Editor,
  getPos: () => number | undefined,
  selectedId: string,
  child: boolean,
) {
  if (!editor.isEditable) return null;
  const live = liveDiagram(editor, getPos);
  if (!live || live.data.topics.length >= 1000) return null;
  const selected = live.data.topics.find((topic) => topic.id === selectedId);
  if (!selected) return null;
  if (child && topicDepth(live.data.topics, selectedId) >= 31) return null;
  const parent = child || selected.parent === null ? selected.id : selected.parent;
  const siblings = live.data.topics
    .filter((topic) => topic.parent === parent)
    .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
  const index = siblings.findIndex((topic) => topic.id === selected.id),
    next = siblings[index + 1];
  const order =
    !child && index !== -1
      ? next
        ? (selected.order + next.order) / 2
        : selected.order + 1
      : Math.max(-1, ...siblings.map((topic) => topic.order)) + 1;
  const id = createId();
  const transaction = editor.state.tr;
  const parentNode = topicPositions(live.node, live.pos).find((topic) => topic.id === parent);
  if (parentNode?.node.attrs.collapsed)
    transaction.setNodeMarkup(parentNode.pos, undefined, {
      ...parentNode.node.attrs,
      collapsed: false,
    });
  transaction.insert(
    live.pos + live.node.nodeSize - 1,
    editor.schema.nodes.diagramTopic.create(
      {
        id,
        parent,
        order,
        collapsed: false,
        color:
          selected.parent === null
            ? DIAGRAM_COLORS[siblings.length % DIAGRAM_COLORS.length]
            : selected.color,
        shape: "round",
        links: [],
        x: null,
        y: null,
      },
      editor.schema.text("新主题"),
    ),
  );
  editor.view.dispatch(transaction);
  return id;
}
export function deleteTopic(editor: Editor, getPos: () => number | undefined, id: string) {
  if (!editor.isEditable) return null;
  const live = liveDiagram(editor, getPos);
  if (!live) return null;
  const topic = live.data.topics.find((topic) => topic.id === id);
  if (!topic?.parent) return null;
  const removed = descendantsOf(live.data.topics, id),
    transaction = editor.state.tr;
  for (const target of topicPositions(live.node, live.pos)
    .filter((topic) => removed.has(topic.id))
    .reverse())
    transaction.delete(target.pos, target.pos + target.node.nodeSize);
  editor.view.dispatch(transaction);
  return topic.parent;
}
export function reparentTopic(
  editor: Editor,
  getPos: () => number | undefined,
  id: string,
  parent: string,
) {
  const live = liveDiagram(editor, getPos);
  if (!live) return false;
  const topic = live.data.topics.find((topic) => topic.id === id),
    target = live.data.topics.find((topic) => topic.id === parent);
  if (!topic?.parent || !target || descendantsOf(live.data.topics, id).has(parent)) return false;
  const branch = descendantsOf(live.data.topics, id);
  const branchDepth =
    Math.max(
      ...live.data.topics
        .filter((topic) => branch.has(topic.id))
        .map((topic) => topicDepth(live.data.topics, topic.id)),
    ) - topicDepth(live.data.topics, id);
  if (topicDepth(live.data.topics, parent) + branchDepth + 1 > 31) return false;
  const order =
    Math.max(
      -1,
      ...live.data.topics.filter((topic) => topic.parent === parent).map((topic) => topic.order),
    ) + 1;
  if (!editor.isEditable) return false;
  const positions = topicPositions(live.node, live.pos);
  const moved = positions.find((item) => item.id === id),
    destination = positions.find((item) => item.id === parent);
  if (!moved || !destination) return false;
  const transaction = editor.state.tr.setNodeMarkup(moved.pos, undefined, {
    ...moved.node.attrs,
    parent,
    order,
    x: null,
    y: null,
  });
  if (destination.node.attrs.collapsed)
    transaction.setNodeMarkup(destination.pos, undefined, {
      ...destination.node.attrs,
      collapsed: false,
    });
  editor.view.dispatch(transaction);
  return true;
}
export function resetDiagramLayout(editor: Editor, getPos: () => number | undefined) {
  if (!editor.isEditable) return;
  const live = liveDiagram(editor, getPos);
  if (!live) return;
  const transaction = editor.state.tr;
  for (const topic of topicPositions(live.node, live.pos))
    transaction.setNodeMarkup(topic.pos, undefined, { ...topic.node.attrs, x: null, y: null });
  editor.view.dispatch(transaction);
}
export function insertDiagram(editor: Editor, kind: DiagramKind, data = createDiagram(kind)) {
  if (!editor.isEditable) return false;
  if (editor.state.selection instanceof NodeSelection) {
    return editor
      .chain()
      .focus()
      .insertContentAt(editor.state.selection.to, [diagramNodeContent(data), { type: "paragraph" }])
      .run();
  }
  return editor
    .chain()
    .focus()
    .insertContent([diagramNodeContent(data), { type: "paragraph" }])
    .run();
}

/** Apply an explicitly edited outline using per-topic transactions and stable IDs. */
export function applyDiagramOutline(
  editor: Editor,
  getPos: () => number | undefined,
  next: DiagramData,
) {
  if (!editor.isEditable || !normalizeDiagram(next)) return false;
  const live = liveDiagram(editor, getPos);
  if (!live) return false;
  const transaction = editor.state.tr;
  const positions = topicPositions(live.node, live.pos);
  const desired = new Map(next.topics.map((topic) => [topic.id, topic]));
  for (const current of [...positions].reverse()) {
    const replacement = desired.get(current.id);
    if (!replacement) {
      transaction.delete(current.pos, current.pos + current.node.nodeSize);
      continue;
    }
    const { text, ...attrs } = replacement;
    transaction.setNodeMarkup(current.pos, undefined, attrs);
    const change = textReplacement(current.node.textContent, text);
    if (change.deleteCount || change.insert)
      transaction.insertText(
        change.insert,
        current.pos + 1 + change.start,
        current.pos + 1 + change.start + change.deleteCount,
      );
  }
  const existing = new Set(positions.map((topic) => topic.id));
  const added = next.topics
    .filter((topic) => !existing.has(topic.id))
    .map(({ text, ...attrs }) =>
      editor.schema.nodes.diagramTopic.create(attrs, text ? editor.schema.text(text) : undefined),
    );
  const end = transaction.mapping.map(live.pos + live.node.nodeSize - 1);
  if (added.length) transaction.insert(end, added);
  transaction.setNodeMarkup(live.pos, undefined, { ...live.node.attrs, layout: next.layout });
  editor.view.dispatch(transaction);
  return true;
}
export function applyDiagramTheme(
  editor: Editor,
  getPos: () => number | undefined,
  palette: string[],
) {
  if (!editor.isEditable || !palette.length) return false;
  const live = liveDiagram(editor, getPos);
  if (!live) return false;
  const root = live.data.topics.find((topic) => !topic.parent)!;
  const branches = live.data.topics
    .filter((topic) => topic.parent === root.id)
    .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
  const colors = new Map([[root.id, palette[0]]]);
  branches.forEach((branch, index) => {
    for (const id of descendantsOf(live.data.topics, branch.id))
      colors.set(id, palette[index % palette.length]);
  });
  const tr = editor.state.tr;
  for (const topic of topicPositions(live.node, live.pos))
    tr.setNodeMarkup(topic.pos, undefined, {
      ...topic.node.attrs,
      color: colors.get(topic.id) ?? palette[0],
    });
  editor.view.dispatch(tr);
  return true;
}
export function moveTopicOrder(
  editor: Editor,
  getPos: () => number | undefined,
  id: string,
  direction: -1 | 1,
) {
  const live = liveDiagram(editor, getPos);
  if (!live) return false;
  const current = live.data.topics.find((topic) => topic.id === id);
  if (!current?.parent) return false;
  const siblings = live.data.topics
    .filter((topic) => topic.parent === current.parent)
    .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
  const index = siblings.findIndex((topic) => topic.id === id),
    target = index + direction;
  if (!siblings[target]) return false;
  [siblings[index], siblings[target]] = [siblings[target], siblings[index]];
  const rank = new Map(siblings.map((topic, i) => [topic.id, i]));
  return applyDiagramOutline(editor, getPos, {
    ...live.data,
    topics: live.data.topics.map((topic) =>
      rank.has(topic.id) ? { ...topic, order: rank.get(topic.id)! } : topic,
    ),
  });
}

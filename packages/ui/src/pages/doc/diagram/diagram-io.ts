import { createId } from "@folio/core";
import { exportMindMapToXmindAsync, parseXmindToMindMap } from "@zseven-w/whiteboard-sdk";
import {
  createDiagram,
  DIAGRAM_COLORS,
  normalizeDiagram,
  type DiagramData,
  type DiagramTopic,
} from "./diagram-model";

export function exportDiagramXmind(data: DiagramData) {
  return exportMindMapToXmindAsync(
    {
      mind: data.topics.map((topic) => ({
        id: topic.id,
        parent: topic.parent,
        order: topic.order,
        text: topic.text,
        ...(topic.parent === null ? { x: 0, y: 0 } : {}),
      })),
      mindPaints: Object.fromEntries(
        data.topics.map((topic) => [
          topic.id,
          { fill: topic.parent === null ? topic.color : "#ffffff", stroke: topic.color },
        ]),
      ),
      mindCollapsed: data.topics.filter((topic) => topic.collapsed).map((topic) => topic.id),
    },
    { title: data.topics.find((topic) => topic.parent === null)?.text || "思维导图" },
  );
}
export async function importDiagramXmind(bytes: Uint8Array, title: string) {
  if (bytes.byteLength > 8 * 1024 * 1024) throw new Error("XMind 文件不能超过 8 MB");
  const imported = await parseXmindToMindMap(bytes);
  const roots = imported.mind.filter((topic) => topic.parent === null),
    rootId = roots.length > 1 ? createId() : roots[0]?.id;
  const topics: DiagramTopic[] = imported.mind.map((topic, index) => ({
    id: topic.id,
    parent: roots.length > 1 && topic.parent === null ? rootId : topic.parent,
    order: topic.order,
    text: topic.text,
    collapsed: imported.mindCollapsed.includes(topic.id),
    color: imported.mindPaints[topic.id]?.stroke || DIAGRAM_COLORS[index % DIAGRAM_COLORS.length],
    shape: "round",
    links: [],
    x: null,
    y: null,
  }));
  if (roots.length > 1)
    topics.unshift({
      ...createDiagram("mindmap").topics[0],
      id: rootId,
      text: title.slice(0, 500),
      parent: null,
    });
  const data = normalizeDiagram({ kind: "mindmap", layout: "balanced", topics });
  if (!data) throw new Error("导图结构不受支持，最多支持 1000 个主题、32 层");
  return { data, warnings: imported.warnings };
}

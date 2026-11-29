import { createId } from "@folio/core";
import { layoutMindTopics, type MindTopic } from "@zseven-w/whiteboard-sdk";

export type DiagramKind = "mindmap" | "flowchart";
export type DiagramLayout = "balanced" | "right" | "down";
export interface DiagramTopic {
  id: string;
  parent: string | null;
  order: number;
  text: string;
  collapsed: boolean;
  color: string;
  shape: "round" | "rect" | "diamond";
  links: string[];
  note?: string;
  priority?: number;
  done?: boolean;
  x: number | null;
  y: number | null;
}
export interface DiagramData {
  kind: DiagramKind;
  layout: DiagramLayout;
  topics: DiagramTopic[];
}
export interface PlacedTopic {
  topic: DiagramTopic;
  x: number;
  y: number;
  w: number;
  h: number;
  depth: number;
}
export const DIAGRAM_COLORS = ["#4c6d3f", "#8b5cf6", "#1677ff", "#d99026", "#db6363", "#64748b"];
const validId = (value: unknown): value is string =>
  typeof value === "string" && /^[\w-]{1,64}$/.test(value);

export function normalizeDiagram(value: unknown): DiagramData | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Record<string, unknown>;
  if (
    !["mindmap", "flowchart"].includes(String(raw.kind)) ||
    !Array.isArray(raw.topics) ||
    raw.topics.length < 1 ||
    raw.topics.length > 1000
  )
    return null;
  const topics: DiagramTopic[] = [];
  const ids = new Set<string>();
  for (const item of raw.topics) {
    if (!item || typeof item !== "object") return null;
    const topic = item as Record<string, unknown>;
    if (
      !validId(topic.id) ||
      ids.has(topic.id) ||
      (topic.parent !== null && !validId(topic.parent)) ||
      typeof topic.text !== "string" ||
      topic.text.length > 500
    )
      return null;
    ids.add(topic.id);
    topics.push({
      id: topic.id,
      parent: topic.parent as string | null,
      text: topic.text,
      order:
        typeof topic.order === "number" && Number.isFinite(topic.order)
          ? Math.max(0, Math.min(1000000, topic.order))
          : topics.length,
      collapsed: topic.collapsed === true,
      color:
        typeof topic.color === "string" && /^#[\da-f]{6}$/i.test(topic.color)
          ? topic.color
          : DIAGRAM_COLORS[0],
      shape: topic.shape === "diamond" || topic.shape === "rect" ? topic.shape : "round",
      note: typeof topic.note === "string" ? topic.note.slice(0, 2000) : "",
      priority: [1, 2, 3].includes(Number(topic.priority)) ? Number(topic.priority) : 0,
      done: topic.done === true,
      links: Array.isArray(topic.links) ? topic.links.filter(validId).slice(0, 100) : [],
      x:
        typeof topic.x === "number" && Number.isFinite(topic.x) && Math.abs(topic.x) <= 20000
          ? topic.x
          : null,
      y:
        typeof topic.y === "number" && Number.isFinite(topic.y) && Math.abs(topic.y) <= 20000
          ? topic.y
          : null,
    });
  }
  if (topics.filter((topic) => topic.parent === null).length !== 1) return null;
  const byId = new Map(topics.map((topic) => [topic.id, topic]));
  for (const topic of topics) {
    const seen = new Set<string>();
    let current: DiagramTopic | undefined = topic;
    while (current?.parent !== null) {
      if (!current || seen.has(current.id) || seen.size > 32) return null;
      seen.add(current.id);
      current = byId.get(current.parent);
    }
    topic.links = topic.links.filter((id) => id !== topic.id && byId.has(id));
  }
  return {
    kind: raw.kind as DiagramKind,
    layout: ["balanced", "right", "down"].includes(String(raw.layout))
      ? (raw.layout as DiagramLayout)
      : raw.kind === "flowchart"
        ? "down"
        : "balanced",
    topics,
  };
}

export function createDiagram(kind: DiagramKind): DiagramData {
  const root = createId();
  const topic = (text: string, parent: string | null, order: number): DiagramTopic => ({
    id: parent === null ? root : createId(),
    parent,
    order,
    text,
    collapsed: false,
    color: DIAGRAM_COLORS[order % DIAGRAM_COLORS.length],
    shape: "round",
    links: [],
    note: "",
    priority: 0,
    done: false,
    x: null,
    y: null,
  });
  return {
    kind,
    layout: kind === "mindmap" ? "balanced" : "down",
    topics: [
      topic(kind === "mindmap" ? "中心主题" : "开始", null, 0),
      topic(kind === "mindmap" ? "分支主题 1" : "处理步骤", root, 0),
      topic(kind === "mindmap" ? "分支主题 2" : "完成", kind === "mindmap" ? root : "pending", 1),
    ].map((item, index, list) =>
      kind === "flowchart" && index === 2 ? { ...item, parent: list[1].id } : item,
    ),
  };
}

export function descendantsOf(topics: DiagramTopic[], id: string): Set<string> {
  const result = new Set([id]);
  let previous = -1;
  while (result.size !== previous) {
    previous = result.size;
    for (const topic of topics) if (topic.parent && result.has(topic.parent)) result.add(topic.id);
  }
  return result;
}
export function topicDepth(topics: DiagramTopic[], id: string) {
  const byId = new Map(topics.map((topic) => [topic.id, topic]));
  let depth = 0,
    current = byId.get(id);
  const visited = new Set<string>();
  while (current?.parent && !visited.has(current.id)) {
    visited.add(current.id);
    current = byId.get(current.parent);
    depth++;
  }
  return depth;
}
export function visibleTopics(data: DiagramData) {
  const byId = new Map(data.topics.map((topic) => [topic.id, topic]));
  return data.topics.filter((topic) => {
    let parent = topic.parent;
    const seen = new Set<string>();
    while (parent) {
      if (seen.has(parent) || byId.get(parent)?.collapsed) return false;
      seen.add(parent);
      parent = byId.get(parent)?.parent || null;
    }
    return true;
  });
}
export function layoutDiagram(data: DiagramData): PlacedTopic[] {
  const visible = visibleTopics(data);
  const root = visible.find((topic) => topic.parent === null);
  if (!root) return [];
  const asMind = (topics: DiagramTopic[]): MindTopic[] =>
    topics.map((topic) => ({
      id: topic.id,
      parent: topic.parent,
      order: topic.order,
      text: topic.text || "主题",
      ...(topic.parent === null ? { x: 0, y: 0 } : {}),
    }));
  const fromSdk = (topics: DiagramTopic[]) =>
    layoutMindTopics(asMind(topics)).map((placed) => ({
      ...placed,
      topic: visible.find((topic) => topic.id === placed.topic.id)!,
      depth: topicDepth(visible, placed.topic.id),
    }));
  let positions: PlacedTopic[];
  if (data.layout === "balanced" && data.kind === "mindmap") {
    const children = visible
      .filter((topic) => topic.parent === root.id)
      .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
    const left = new Set(
      children
        .filter((_, index) => index % 2 === 1)
        .flatMap((topic) => [...descendantsOf(visible, topic.id)]),
    );
    const rightPositions = fromSdk(visible.filter((topic) => !left.has(topic.id)));
    const rootWidth = rightPositions[0]?.w || 120;
    const leftPositions = fromSdk(
      visible.filter((topic) => topic.id === root.id || left.has(topic.id)),
    )
      .filter((topic) => topic.topic.id !== root.id)
      .map((topic) => ({ ...topic, x: rootWidth - topic.x - topic.w }));
    positions = [...rightPositions, ...leftPositions];
  } else positions = fromSdk(visible);
  if (data.layout === "down") {
    const sizes = new Map<string, number>(),
      byId = new Map(positions.map((topic) => [topic.topic.id, topic]));
    const children = (id: string) =>
      visible
        .filter((topic) => topic.parent === id)
        .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
    const size = (id: string): number => {
      const width = Math.max(
        (byId.get(id)?.w || 100) + 40,
        children(id).reduce((sum, child) => sum + size(child.id), 0),
      );
      sizes.set(id, width);
      return width;
    };
    size(root.id);
    const place = (id: string, left: number, depth: number) => {
      const item = byId.get(id)!;
      item.x = left + (sizes.get(id)! - item.w) / 2;
      item.y = depth * 110;
      let childLeft = left;
      for (const child of children(id)) {
        place(child.id, childLeft, depth + 1);
        childLeft += sizes.get(child.id)!;
      }
    };
    place(root.id, 0, 0);
  }
  return positions.map((item) => ({
    ...item,
    x: item.topic.x ?? item.x,
    y: item.topic.y ?? item.y,
  }));
}

export function diagramBounds(positions: PlacedTopic[]) {
  const minX = Math.min(0, ...positions.map((topic) => topic.x)) - 50,
    minY = Math.min(0, ...positions.map((topic) => topic.y)) - 50;
  return {
    minX,
    minY,
    width: Math.max(100, ...positions.map((topic) => topic.x + topic.w)) - minX + 50,
    height: Math.max(80, ...positions.map((topic) => topic.y + topic.h)) - minY + 50,
  };
}
export function connectionPath(from: PlacedTopic, to: PlacedTopic, down: boolean) {
  if (down) {
    const x1 = from.x + from.w / 2,
      y1 = from.y + from.h,
      x2 = to.x + to.w / 2,
      y2 = to.y;
    return `M${x1},${y1} C${x1},${(y1 + y2) / 2} ${x2},${(y1 + y2) / 2} ${x2},${y2}`;
  }
  const right = to.x >= from.x,
    x1 = right ? from.x + from.w : from.x,
    x2 = right ? to.x : to.x + to.w,
    y1 = from.y + from.h / 2,
    y2 = to.y + to.h / 2;
  return `M${x1},${y1} C${(x1 + x2) / 2},${y1} ${(x1 + x2) / 2},${y2} ${x2},${y2}`;
}
export function diagramOutline(data: DiagramData) {
  const lines: string[] = [];
  const walk = (parent: string | null, depth: number) => {
    for (const topic of data.topics
      .filter((topic) => topic.parent === parent)
      .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id))) {
      lines.push(`${"  ".repeat(depth)}- ${topic.text || "主题"}`);
      walk(topic.id, depth + 1);
    }
  };
  walk(null, 0);
  return lines.join("\n");
}
const escape = (text: string) => text.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);
export function diagramToSvg(data: DiagramData) {
  const positions = layoutDiagram(data),
    byId = new Map(positions.map((topic) => [topic.topic.id, topic])),
    bounds = diagramBounds(positions);
  const edges = positions
    .flatMap((item) => [
      ...(item.topic.parent ? [{ from: item.topic.parent, to: item.topic.id }] : []),
      ...item.topic.links.map((to) => ({ from: item.topic.id, to })),
    ])
    .map((edge) => {
      const from = byId.get(edge.from),
        to = byId.get(edge.to);
      return from && to
        ? `<path d="${connectionPath(from, to, data.layout === "down")}" fill="none" stroke="${to.topic.color}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"${data.kind === "flowchart" ? ' marker-end="url(#arrow)"' : ""}/>`
        : "";
    })
    .join("");
  const nodes = positions
    .map((item) => {
      const root = item.topic.parent === null,
        color = item.topic.color,
        fill = root ? color : "#ffffff";
      const shape =
        data.kind === "flowchart" && item.topic.shape === "diamond"
          ? `<polygon points="${item.x + item.w / 2},${item.y - 8} ${item.x + item.w + 12},${item.y + item.h / 2} ${item.x + item.w / 2},${item.y + item.h + 8} ${item.x - 12},${item.y + item.h / 2}" fill="${fill}" stroke="${color}"/>`
          : `<rect x="${item.x}" y="${item.y}" width="${item.w}" height="${item.h}" rx="${item.topic.shape === "rect" ? 3 : root ? 8 : 5}" fill="${fill}" stroke="${color}"/>`;
      return `${shape}<text x="${item.x + item.w / 2}" y="${item.y + item.h / 2 + 5}" text-anchor="middle" font-family="system-ui,sans-serif" font-size="${root ? 16 : 14}" fill="${root ? "#ffffff" : "#1f2329"}">${escape(item.topic.text || "主题")}</text>`;
    })
    .join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${bounds.width}" height="${bounds.height}" viewBox="${bounds.minX} ${bounds.minY} ${bounds.width} ${bounds.height}"><defs><marker id="arrow" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="8" markerHeight="8" markerUnits="userSpaceOnUse" orient="auto-start-reverse"><path d="M2 2L7 5L2 8" fill="none" stroke="context-stroke" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round"/></marker></defs><rect x="${bounds.minX}" y="${bounds.minY}" width="${bounds.width}" height="${bounds.height}" fill="#ffffff"/>${edges}${nodes}</svg>`;
}

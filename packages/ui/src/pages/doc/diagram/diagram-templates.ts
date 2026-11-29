import { createId } from "@folio/core";
import {
  createDiagram,
  DIAGRAM_COLORS,
  normalizeDiagram,
  type DiagramData,
  type DiagramKind,
} from "./diagram-model";
export const DIAGRAM_TEMPLATES = [
  {
    id: "blank",
    kind: "mindmap",
    name: "空白导图",
    detail: "从一个中心主题自由发散",
    outline: "中心主题",
  },
  {
    id: "brainstorm",
    kind: "mindmap",
    name: "头脑风暴",
    detail: "问题、想法、机会与下一步",
    outline:
      "头脑风暴\n  核心问题\n    背景与现状\n    目标与边界\n  创意发散\n    想法一\n    想法二\n  机会与挑战\n    可以尝试\n    需要验证\n  下一步行动\n    优先事项\n    负责人",
  },
  {
    id: "project",
    kind: "mindmap",
    name: "项目规划",
    detail: "把目标拆成可执行的计划",
    outline:
      "项目规划\n  项目目标\n    预期成果\n    成功指标\n  工作拆解\n    需求调研\n    方案设计\n    开发与交付\n  资源与分工\n    团队成员\n    时间与预算\n  里程碑\n    启动\n    中期检查\n    验收",
  },
  {
    id: "knowledge",
    kind: "mindmap",
    name: "知识梳理",
    detail: "概念、联系、案例与实践",
    outline:
      "知识体系\n  基础概念\n    定义\n    核心原理\n  关联知识\n    相同点\n    差异点\n  实际案例\n    案例分析\n  学习计划\n    待探索\n    总结复盘",
  },
  {
    id: "org",
    kind: "mindmap",
    name: "组织结构",
    detail: "由上到下展示团队与职责",
    outline:
      "团队\n  产品与设计\n    产品经理\n    设计师\n  研发团队\n    前端开发\n    后端开发\n  运营支持\n    客户支持\n    内容运营",
  },
  {
    id: "flow",
    kind: "flowchart",
    name: "基础流程",
    detail: "从开始到交付，清晰串联步骤",
    outline: "开始\n  收集需求\n    制定方案\n      执行\n        验收\n          完成",
  },
  {
    id: "decision",
    kind: "flowchart",
    name: "审批流程",
    detail: "包含判断与并行处理分支",
    outline:
      "提交申请\n  资料是否完整\n    是：进入审批\n      审批通过\n        归档完成\n    否：补充资料",
  },
] as const;

/** Plain text with tabs or two spaces per level, optionally Markdown bullets. */
export function parseDiagramOutline(
  text: string,
  kind: DiagramKind,
  previous?: DiagramData,
): DiagramData {
  const lines = text
    .replace(/\r/g, "")
    .split("\n")
    .filter((line) => line.trim());
  if (!lines.length) throw new Error("请至少输入一个中心主题");
  if (lines.length > 1000) throw new Error("最多支持 1000 个主题");
  const seed = createDiagram(kind).topics[0];
  const stack: string[] = [];
  const old = previous ? orderedTopics(previous) : [];
  const labels = lines.map((line) => line.trim().replace(/^[-*+]\s+/, ""));
  const pool = new Map<string, typeof old>();
  for (const topic of old) pool.set(topic.text, [...(pool.get(topic.text) ?? []), topic]);
  const matched = labels.map((label) => pool.get(label)?.shift());
  const used = new Set(matched.flatMap((topic) => (topic ? [topic.id] : [])));
  const topics = lines.map((line, index) => {
    const prefix = line.match(/^\s*/)?.[0].replace(/\t/g, "  ") || "";
    const depth = prefix.length / 2;
    const label = line.trim().replace(/^[-*+]\s+/, "");
    if (
      !Number.isInteger(depth) ||
      depth > 31 ||
      (index === 0 ? depth !== 0 : depth === 0 || !stack[depth - 1])
    )
      throw new Error(`第 ${index + 1} 行层级不正确，请使用两个空格或 Tab 缩进`);
    if (!label || label.length > 500) throw new Error(`第 ${index + 1} 行主题需为 1–500 字`);
    const positional = old[index];
    const prior =
      matched[index] ?? (positional && !used.has(positional.id) ? positional : undefined);
    if (prior) used.add(prior.id);
    const id = prior?.id ?? createId();
    const topic = {
      ...seed,
      ...prior,
      id,
      text: label,
      parent: index ? stack[depth - 1] : null,
      order: index,
      collapsed: false,
      x: null,
      y: null,
      links: prior?.links ?? [],
      color:
        prior?.color ??
        DIAGRAM_COLORS[Math.max(0, depth === 1 ? index - 1 : index) % DIAGRAM_COLORS.length],
    };
    stack[depth] = id;
    stack.length = depth + 1;
    return topic;
  });
  const ids = new Set(topics.map((topic) => topic.id));
  for (const topic of topics) topic.links = topic.links.filter((id) => ids.has(id));
  const data = normalizeDiagram({
    kind,
    layout: previous?.layout ?? (kind === "flowchart" ? "down" : "balanced"),
    topics,
  });
  if (!data) throw new Error("大纲结构无效，请检查主题层级");
  // Color an entire branch consistently instead of coloring each child independently.
  if (!previous)
    for (const topic of data.topics) {
      const parent = data.topics.find((item) => item.id === topic.parent);
      if (parent?.parent) topic.color = parent.color;
    }
  return data;
}
export function orderedTopics(data: DiagramData) {
  const result: DiagramData["topics"] = [];
  const walk = (parent: string | null) => {
    for (const topic of data.topics
      .filter((item) => item.parent === parent)
      .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id))) {
      result.push(topic);
      walk(topic.id);
    }
  };
  walk(null);
  return result;
}
export function createDiagramTemplate(id: string): DiagramData {
  const template = DIAGRAM_TEMPLATES.find((item) => item.id === id) ?? DIAGRAM_TEMPLATES[0];
  const data = parseDiagramOutline(template.outline, template.kind);
  if (template.id === "org") data.layout = "down";
  if (template.id === "decision") data.topics[1].shape = "diamond";
  return data;
}

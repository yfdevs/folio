import { Node } from "@tiptap/core";
import { ReactNodeViewRenderer } from "@tiptap/react";
import { Fragment } from "@tiptap/pm/model";
import { DiagramBlock } from "./diagram-block";
import { normalizeDiagram, diagramOutline, diagramToSvg } from "./diagram-model";
import { readDiagramNode, diagramNodeContent } from "./diagram-document";

export const DiagramTopicNode = Node.create({
  name: "diagramTopic",
  content: "text*",
  marks: "",
  selectable: false,
  addAttributes: () => ({
    id: { default: "" },
    parent: { default: null },
    order: { default: 0 },
    collapsed: { default: false },
    color: { default: "#4c6d3f" },
    shape: { default: "round" },
    links: { default: [] },
    note: { default: "" },
    priority: { default: 0 },
    done: { default: false },
    x: { default: null },
    y: { default: null },
  }),
  parseHTML: () => [{ tag: "div[data-diagram-topic]" }],
  renderHTML: ({ node }) => ["div", { "data-diagram-topic": node.attrs.id }, 0],
});
export const DiagramNode = Node.create({
  name: "diagram",
  group: "block",
  content: "diagramTopic+",
  atom: true,
  isolating: true,
  selectable: true,
  addAttributes: () => ({
    kind: {
      default: "mindmap",
      parseHTML: (element) => element.getAttribute("data-kind") || "mindmap",
    },
    layout: {
      default: "balanced",
      parseHTML: (element) => element.getAttribute("data-layout") || "balanced",
    },
  }),
  parseHTML: () => [
    {
      tag: "div[data-folio-diagram]",
      getAttrs: (element) => {
        try {
          return normalizeDiagram(
            JSON.parse((element as HTMLElement).getAttribute("data-folio-diagram") || ""),
          )
            ? {}
            : false;
        } catch {
          return false;
        }
      },
      getContent: (element, schema) => {
        const data = normalizeDiagram(
          JSON.parse((element as HTMLElement).getAttribute("data-folio-diagram") || ""),
        );
        return data
          ? Fragment.from(
              diagramNodeContent(data).content.map((topic) => schema.nodeFromJSON(topic)),
            )
          : Fragment.empty;
      },
    },
  ],
  renderHTML: ({ node }) => {
    const data = readDiagramNode(node);
    return [
      "div",
      {
        "data-folio-diagram": JSON.stringify(data),
        "data-kind": data.kind,
        "data-layout": data.layout,
      },
      [
        "img",
        {
          src: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(diagramToSvg(data))}`,
          alt: data.kind === "mindmap" ? "思维导图" : "流程图",
          style: "max-width:100%;height:auto",
        },
      ],
    ];
  },
  renderText: ({ node }) => diagramOutline(readDiagramNode(node)),
  addNodeView: () => ReactNodeViewRenderer(DiagramBlock),
});

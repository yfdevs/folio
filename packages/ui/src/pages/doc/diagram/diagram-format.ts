import { createId } from "@folio/core";
import {
  diagramBounds,
  diagramOutline,
  diagramToSvg,
  layoutDiagram,
  normalizeDiagram,
  type DiagramData,
} from "./diagram-model";

export const DIAGRAM_LANG = "folio-diagram";
const escape = (text: string) => text.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);
export function diagramToHtml(data: DiagramData) {
  return `<div data-folio-diagram="${escape(JSON.stringify(data))}" data-kind="${data.kind}" data-layout="${data.layout}"><img src="data:image/svg+xml;charset=utf-8,${encodeURIComponent(diagramToSvg(data))}" alt="${data.kind === "mindmap" ? "思维导图" : "流程图"}" style="max-width:100%;height:auto"/></div>`;
}
function decodeAttribute(text: string) {
  return text
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCodePoint(Number(code)))
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}
export function extractDiagramHtml(html: string) {
  const diagrams = new Map<string, DiagramData>();
  const normalized = html.replace(
    /<div\b[^>]*data-folio-diagram="([^"]*)"[^>]*>[\s\S]*?<\/div>/gi,
    (source, encoded: string) => {
      try {
        const data = normalizeDiagram(JSON.parse(decodeAttribute(encoded)));
        if (!data) return source;
        const key = `FOLIO_DIAGRAM_${createId()}_BLOCK`;
        diagrams.set(key, data);
        return `<p>${key}</p>`;
      } catch {
        return source;
      }
    },
  );
  return { html: normalized, diagrams };
}

/** Word cannot edit native diagram blocks. Render a bounded image for visual export. */
export async function diagramPng(data: DiagramData): Promise<Uint8Array> {
  if (typeof document === "undefined" || typeof Image === "undefined")
    throw new Error("图片渲染不可用");
  const bounds = diagramBounds(layoutDiagram(data));
  const scale = Math.min(2, 4000 / bounds.width, 4000 / bounds.height);
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.ceil(bounds.width * scale));
  canvas.height = Math.max(1, Math.ceil(bounds.height * scale));
  const context = canvas.getContext("2d");
  if (!context) throw new Error("图片渲染不可用");
  const image = new Image();
  await new Promise<void>((resolve, reject) => {
    image.onload = () => resolve();
    image.onerror = () => reject(new Error("导图渲染失败"));
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(diagramToSvg(data))}`;
  });
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (value) => (value ? resolve(value) : reject(new Error("导图导出失败"))),
      "image/png",
    ),
  );
  return new Uint8Array(await blob.arrayBuffer());
}
export function diagramPlainText(data: DiagramData) {
  return `${data.kind === "mindmap" ? "思维导图" : "流程图"}\n${diagramOutline(data)}`;
}

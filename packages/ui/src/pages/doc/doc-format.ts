import { DIAGRAM_LANG, diagramPlainText, diagramPng } from "./diagram/diagram-format";
import { normalizeDiagram } from "./diagram/diagram-model";
import {
  editorHtmlToBlocks,
  blocksToEditorHtml,
  embeddedDocxImages,
  hydrateDocxImages,
} from "./doc-format-blocks";
import {
  parseMarkdown,
  toMarkdown,
  buildDocxAsync,
  parseDocx,
  docxExportLosses,
} from "@zseven-w/doc-sdk";

export type DocExportFormat = "md" | "html" | "txt" | "docx";
export function downloadDoc(data: BlobPart, name: string, mime: string) {
  const url = URL.createObjectURL(new Blob([data], { type: mime }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export async function serializeDocument(
  html: string,
  title: string,
  text: string,
  format: DocExportFormat,
): Promise<{ data: BlobPart; name: string; mime: string; warnings?: string[] }> {
  const name = (title || "未命名文档").replace(/[\\/:*?"<>|]/g, "_");
  if (format === "html") {
    const escaped = title.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
    return {
      data: `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>${escaped}</title><body><h1>${escaped}</h1>${html}</body></html>`,
      name: `${name}.html`,
      mime: "text/html",
    };
  }
  if (format === "txt")
    return { data: `${title}\n\n${text}`, name: `${name}.txt`, mime: "text/plain;charset=utf-8" };
  const blocks = editorHtmlToBlocks(html);
  if (format === "md")
    return { data: toMarkdown(blocks), name: `${name}.md`, mime: "text/markdown;charset=utf-8" };
  const diagramWarnings: string[] = [];
  for (const block of blocks) {
    if (block.type !== "code" || block.props.lang !== DIAGRAM_LANG) continue;
    const diagram = normalizeDiagram(JSON.parse(block.text));
    if (!diagram) continue;
    try {
      const png = await diagramPng(diagram);
      let binary = "";
      for (const byte of png) binary += String.fromCharCode(byte);
      block.type = "image";
      block.text = "";
      block.props = {
        name: diagram.kind === "mindmap" ? "思维导图" : "流程图",
        url: `data:image/png;base64,${btoa(binary)}`,
      };
      diagramWarnings.push("导图已转换为图片，在 Word 中不能直接编辑主题");
    } catch {
      block.type = "paragraph";
      block.text = diagramPlainText(diagram);
      block.props = {};
      block.spans = [{ text: block.text, marks: {} }];
      diagramWarnings.push("导图以文字大纲形式导出");
    }
  }
  const images = embeddedDocxImages(blocks);
  const warnings = [...new Set([...diagramWarnings, ...docxExportLosses({ blocks }, { images })])];
  const bytes = await buildDocxAsync({ blocks }, { title, images });
  return {
    warnings,
    data: new Uint8Array(bytes).buffer,
    name: `${name}.docx`,
    mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  };
}
export async function exportDocument(
  html: string,
  title: string,
  text: string,
  format: DocExportFormat,
) {
  const result = await serializeDocument(html, title, text, format);
  downloadDoc(result.data, result.name, result.mime);
  return result.warnings || [];
}
export async function readDocument(
  file: File,
): Promise<{ html: string; title: string; warnings: string[] }> {
  if (file.size > 8 * 1024 * 1024) throw new Error("导入文件不能超过 8 MB");
  const title = file.name.replace(/\.[^.]+$/, "");
  if (/\.docx$/i.test(file.name)) {
    const { blocks, warnings, images } = await parseDocx(new Uint8Array(await file.arrayBuffer()), {
      images: true,
    });
    hydrateDocxImages(blocks, images);
    return { title, html: blocksToEditorHtml(blocks), warnings };
  }
  const text = await file.text();
  if (/\.html?$/i.test(file.name)) return { title, html: text, warnings: [] };
  if (/\.md$/i.test(file.name))
    return { title, html: blocksToEditorHtml(parseMarkdown(text)), warnings: [] };
  return {
    title,
    html: text
      .split(/\r?\n/)
      .map((line) => `<p>${line.replace(/[&<>]/g, (c) => `&#${c.charCodeAt(0)};`)}</p>`)
      .join(""),
    warnings: [],
  };
}

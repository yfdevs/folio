import { DIAGRAM_LANG, diagramToHtml, extractDiagramHtml } from "./diagram/diagram-format";
import { normalizeDiagram } from "./diagram/diagram-model";
import {
  blocksToHtml,
  parseHtml,
  imageInfo,
  type MdBlock,
  type DocxImage,
} from "@zseven-w/doc-sdk";

const escape = (value: string) => value.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const dataImage = /^data:image\/(?:png|jpeg|gif|webp);base64,[A-Za-z0-9+/=\s]+$/;

/** Adapt editor task markup and embedded images to the Jiange conversion schema. */
export function editorHtmlToBlocks(html: string) {
  const extracted = extractDiagramHtml(html);
  const sources = new Map<string, string>();
  const normalized = extracted.html
    .replace(/<img\b[^>]*>/gi, (tag) =>
      tag.replace(/\bsrc="([^"]*)"/i, (attribute, src: string) => {
        if (!dataImage.test(src)) return attribute;
        const key = `https://folio.invalid/embedded/${sources.size}`;
        sources.set(key, src);
        return `src="${key}"`;
      }),
    )
    .replace(
      /<li\b([^>]*data-type="taskItem"[^>]*)>([\s\S]*?)<\/li>/gi,
      (_tag, attrs: string, inner: string) => {
        const checkbox = `<input type="checkbox"${/data-checked="true"/.test(attrs) ? " checked" : ""}/>`;
        return `<li>${checkbox}${inner.replace(/<label\b[^>]*>[\s\S]*?<\/label>/i, "")}</li>`;
      },
    );
  const blocks = parseHtml(normalized).map((block) => {
    const diagram = extracted.diagrams.get(block.text);
    return diagram
      ? { type: "code", text: JSON.stringify(diagram), props: { lang: DIAGRAM_LANG }, spans: [] }
      : block;
  });
  for (const block of blocks)
    if (block.type === "image" && sources.has(block.props.url))
      block.props.url = sources.get(block.props.url)!;
  return blocks;
}

export function blocksToEditorHtml(blocks: MdBlock[]) {
  const output: string[] = [];
  let group: MdBlock[] = [];
  const flush = () => {
    if (group.length) {
      output.push(blocksToHtml(group));
      group = [];
    }
  };
  for (const block of blocks) {
    if (block.type === "code" && block.props.lang === DIAGRAM_LANG) {
      try {
        const data = normalizeDiagram(JSON.parse(block.text));
        if (data) {
          flush();
          output.push(diagramToHtml(data));
          continue;
        }
      } catch {
        /* Preserve unrecognized code as text. */
      }
    }
    if (block.type === "todo") {
      flush();
      const text = blocksToHtml([{ ...block, type: "paragraph" }]);
      output.push(
        `<ul data-type="taskList"><li data-type="taskItem" data-checked="${block.props.checked === "true"}">${text}</li></ul>`,
      );
    } else if (block.type === "image" && dataImage.test(block.props.url || "")) {
      flush();
      output.push(
        `<img src="${escape(block.props.url)}" alt="${escape(block.props.name || "图片")}"/>`,
      );
    } else group.push(block);
  }
  flush();
  return output.join("");
}

export function embeddedDocxImages(blocks: MdBlock[]) {
  const images = new Map<string, DocxImage>();
  for (const block of blocks) {
    if (block.type !== "image" || !dataImage.test(block.props.url || "")) continue;
    const encoded = block.props.url.split(",")[1];
    const data = Uint8Array.from(atob(encoded), (char) => char.charCodeAt(0));
    const info = imageInfo(data);
    if (info) {
      const id = `image-${images.size}`;
      images.set(id, { data, ...info });
      block.props.fileId = id;
    }
  }
  return images;
}

export function hydrateDocxImages(blocks: MdBlock[], images?: Map<string, DocxImage>) {
  for (const block of blocks) {
    const image = images?.get(block.props.importImageId);
    if (!image) continue;
    let binary = "";
    for (const byte of image.data) binary += String.fromCharCode(byte);
    block.props.url = `data:${image.contentType};base64,${btoa(binary)}`;
  }
}

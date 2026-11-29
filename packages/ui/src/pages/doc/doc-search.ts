import type { Node as ProseMirrorNode } from "@tiptap/pm/model";

/** Search each text block as a whole; inline mark boundaries do not split words. */
export function findDocumentText(
  doc: ProseMirrorNode,
  query: string,
): { from: number; to: number }[] {
  const found: { from: number; to: number }[] = [];
  if (!query) return found;
  doc.descendants((node, position) => {
    if (!node.isTextblock) return;
    let text = "";
    const positions: number[] = [];
    node.forEach((child, offset) => {
      const value = child.isText
        ? child.text || ""
        : child.type.name === "hardBreak"
          ? "\n"
          : "\uFFFC";
      for (let index = 0; index < value.length; index++)
        positions.push(position + 1 + offset + index);
      text += value;
    });
    const folded = text.toLowerCase(),
      needle = query.toLowerCase();
    for (
      let at = folded.indexOf(needle);
      at !== -1;
      at = folded.indexOf(needle, at + needle.length)
    ) {
      found.push({ from: positions[at], to: positions[at + query.length - 1] + 1 });
    }
    return false;
  });
  return found;
}

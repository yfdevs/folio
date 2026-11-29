import { expect, test } from "vite-plus/test";
import { Schema } from "@tiptap/pm/model";
import { findDocumentText } from "../packages/ui/src/pages/doc/doc-search";

const schema = new Schema({
  nodes: {
    doc: { content: "paragraph+" },
    paragraph: { content: "inline*", group: "block" },
    text: { group: "inline" },
    hardBreak: { inline: true, group: "inline" },
  },
  marks: { bold: {} },
});

test("document search finds text spanning inline formatting and returns correct selection positions", () => {
  const doc = schema.node("doc", null, [
    schema.node("paragraph", null, [
      schema.text("支持"),
      schema.text("中文", [schema.mark("bold")]),
      schema.text("协作。中文协作"),
    ]),
  ]);
  const matches = findDocumentText(doc, "中文协作");
  expect(matches).toHaveLength(2);
  expect(matches.map((match) => doc.textBetween(match.from, match.to))).toEqual([
    "中文协作",
    "中文协作",
  ]);
  expect(findDocumentText(doc, "")).toEqual([]);
});

test("search ignores case and does not match across distinct paragraphs", () => {
  const doc = schema.node("doc", null, [
    schema.node("paragraph", null, [schema.text("Folio")]),
    schema.node("paragraph", null, [schema.text("Docs")]),
  ]);
  expect(findDocumentText(doc, "FOLIO")).toHaveLength(1);
  expect(findDocumentText(doc, "FolioDocs")).toEqual([]);
});

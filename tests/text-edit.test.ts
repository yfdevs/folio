import { expect, test } from "vite-plus/test";
import * as Y from "yjs";
import { textReplacement } from "@folio/core";
import { replaceYText } from "../packages/ui/src/pages/doc/doc-session";

test.each([
  ["方案👩", "方案👨"],
  ["🌏完成", "🌍完成"],
  ["甲中文乙", "甲协作乙"],
  ["", "新主题"],
  ["删除", ""],
])("minimal text replacement preserves Unicode: %s → %s", (before, after) => {
  const change = textReplacement(before, after);
  expect(
    before.slice(0, change.start) + change.insert + before.slice(change.start + change.deleteCount),
  ).toBe(after);
  const a = new Y.Doc();
  a.getText("title").insert(0, before);
  replaceYText(a.getText("title"), after);
  const b = new Y.Doc();
  Y.applyUpdate(b, Y.encodeStateAsUpdate(a));
  expect(b.getText("title").toJSON()).toBe(after);
  a.destroy();
  b.destroy();
});

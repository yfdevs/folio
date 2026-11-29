import { expect, test } from "vite-plus/test";
import { readDocument, serializeDocument } from "../packages/ui/src/pages/doc/doc-format";

const html =
  "<h2>项目目标</h2><p>支持<strong>中文协作</strong>与<em>格式</em>。</p><blockquote><p>评审意见</p></blockquote><table><tbody><tr><th>任务</th><th>负责人</th></tr><tr><td>设计</td><td>小林</td></tr></tbody></table>";

test("Markdown imports and exports retain headings, inline marks and tables", async () => {
  const exported = await serializeDocument(html, "项目/初稿", "", "md");
  expect(exported.name).toBe("项目_初稿.md");
  expect(exported.data).toContain("## 项目目标");
  expect(exported.data).toContain("**中文协作**");
  expect(exported.data).toContain("小林");
  const imported = await readDocument(new File([exported.data], "项目.md"));
  expect(imported.html).toContain("<h2>项目目标</h2>");
  expect(imported.html).toContain("<strong>中文协作</strong>");
  expect(imported.html).toContain("<table>");
});

test("Word export is a valid importable DOCX containing Chinese text and tables", async () => {
  const exported = await serializeDocument(html, "产品路线图", "", "docx");
  const imported = await readDocument(
    new File([exported.data], exported.name, { type: exported.mime }),
  );
  expect(imported.html).toContain("项目目标");
  expect(imported.html).toContain("中文协作");
  expect(imported.html).toContain("小林");
});

test("plain text imports escape HTML and exports preserve title and line breaks", async () => {
  const imported = await readDocument(new File(["<script>\n第二行 & 备注"], "纯文本.txt"));
  expect(imported.html).toBe("<p>&#60;script&#62;</p><p>第二行 &#38; 备注</p>");
  const exported = await serializeDocument(html, "标题", "第一行\n第二行", "txt");
  expect(exported.data).toBe("标题\n\n第一行\n第二行");
  const page = await serializeDocument("<p>正文</p>", "<标题>", "", "html");
  expect(page.data).toContain("<title>&#60;标题&#62;</title>");
});

test("task states and embedded PNG images survive Markdown and Word conversion", async () => {
  const png =
    "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a9n8AAAAASUVORK5CYII=";
  const source = `<ul data-type="taskList"><li data-type="taskItem" data-checked="true"><label><input type="checkbox" checked><span></span></label><div><p>已经完成</p></div></li></ul><img src="${png}" alt="测试图片">`;
  const md = await serializeDocument(source, "任务", "", "md");
  expect(md.data).toContain("[x]");
  expect(md.data).toContain(png);
  const importedMd = await readDocument(new File([md.data], "任务.md"));
  expect(importedMd.html).toContain('data-checked="true"');
  expect(importedMd.html).toContain(png);
  const word = await serializeDocument(source, "任务", "", "docx");
  const importedWord = await readDocument(new File([word.data], "任务.docx"));
  expect(importedWord.html).toContain("已经完成");
  expect(importedWord.html).toContain("data:image/png;base64,");
});

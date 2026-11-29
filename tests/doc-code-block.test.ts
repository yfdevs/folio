// @vitest-environment happy-dom
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { Editor } from "@tiptap/core";
import { EditorContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { expect, test, vi } from "vite-plus/test";
import { DocCodeBlock } from "../packages/ui/src/pages/doc/doc-code-block";
import { highlightCode } from "../packages/ui/src/pages/doc/doc-code-highlight";
import { serializeDocument } from "../packages/ui/src/pages/doc/doc-format";

// Exercise real grammar tokens, editable decorations and the persisted code node together.
test("highlighting preserves Unicode offsets, literal code and language through edits and export", async () => {
  const code = 'const title = "你好 🌿"\nconsole.log(title)';
  const colors = await highlightCode(code, "ts");
  expect(new Set(colors.map((token) => token.color)).size).toBeGreaterThan(2);
  expect(colors.some((token) => code.slice(token.from, token.to).includes("你好 🌿"))).toBe(true);
  expect(await highlightCode(code, "unsupported-language")).toEqual([]);
  expect(await highlightCode("x".repeat(100_001), "typescript")).toEqual([]);
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const editor = new Editor({
    element: document.createElement("div"),
    extensions: [StarterKit.configure({ codeBlock: false }), DocCodeBlock],
    content: {
      type: "doc",
      content: [
        { type: "codeBlock", attrs: { language: "ts" }, content: [{ type: "text", text: code }] },
      ],
    },
  });
  await act(async () => root.render(createElement(EditorContent, { editor })));
  try {
    await vi.waitFor(() =>
      expect(editor.view.dom.querySelectorAll("code span[style]").length).toBeGreaterThan(3),
    );
    const original = editor.getJSON();
    expect(editor.state.doc.firstChild?.textContent).toBe(code);
    expect(editor.getHTML()).not.toContain("style=");
    const exported = await serializeDocument(editor.getHTML(), "示例", editor.getText(), "md");
    expect(exported.data).toContain("```ts");
    expect(exported.data).toContain(code);
    await act(async () => editor.commands.insertContentAt(1, "// 新注释\n"));
    await vi.waitFor(() =>
      expect(editor.view.dom.querySelector("code")?.textContent).toBe(`// 新注释\n${code}`),
    );
    await act(async () => editor.commands.undo());
    expect(editor.getJSON()).toEqual(original);
    await act(async () => {
      editor.commands.setTextSelection(1);
      editor.commands.updateAttributes("codeBlock", { language: "text" });
    });
    await vi.waitFor(() =>
      expect(editor.view.dom.querySelectorAll("code span[style]").length).toBe(0),
    );
    expect(editor.state.doc.firstChild?.textContent).toBe(code);
    await act(async () => {
      editor.commands.updateAttributes("codeBlock", { language: "typescript" });
    });
    await vi.waitFor(() =>
      expect(editor.view.dom.querySelectorAll("code span[style]").length).toBeGreaterThan(3),
    );
    await act(async () => {
      editor.commands.toggleCodeBlock();
    });
    await vi.waitFor(() => expect(editor.view.dom.querySelectorAll("span[style]").length).toBe(0));
  } finally {
    await act(async () => {
      editor.destroy();
      root.unmount();
    });
    host.remove();
    vi.unstubAllGlobals();
  }
});

test("code controls copy only code, keep wrap local, and remain usable in reading mode", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const writeText = vi.fn().mockResolvedValue(undefined);
  vi.spyOn(navigator.clipboard, "writeText").mockImplementation(writeText);
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const editor = new Editor({
    extensions: [StarterKit.configure({ codeBlock: false }), DocCodeBlock],
    content: '<pre><code class="language-js">const count = 42</code></pre>',
  });
  try {
    await act(async () => root.render(createElement(EditorContent, { editor })));
    const original = editor.getJSON();
    const button = (label: string) =>
      host.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)!;
    expect(button("代码语言").textContent).toContain("JavaScript");
    await act(async () => button("代码自动换行").click());
    expect(host.querySelector("[data-wrap=true]")).not.toBeNull();
    expect(editor.getJSON()).toEqual(original);
    await act(async () => button("复制代码").click());
    expect(writeText).toHaveBeenCalledWith("const count = 42");
    expect(host.querySelector('[role="status"]')?.textContent).toBe("已复制");
    await act(async () => editor.setEditable(false));
    expect(host.querySelector('[aria-label="代码语言"]')).toBeNull();
    expect(button("代码自动换行")).not.toBeNull();
    expect(editor.getJSON()).toEqual(original);
  } finally {
    await act(async () => {
      editor.destroy();
      root.unmount();
    });
    host.remove();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  }
});

test("every offered language loads its grammar and produces safe token ranges", async () => {
  const { codeLanguages } = await import("../packages/ui/src/pages/doc/doc-code-languages");
  const code = 'const value = "hello"\n// comment\n42';
  for (const { value } of codeLanguages) {
    const tokens = await highlightCode(code, value);
    expect(
      tokens.every((token) => token.from >= 0 && token.to <= code.length && token.to > token.from),
    ).toBe(true);
    if (value !== "text") expect(tokens.length, value).toBeGreaterThan(0);
  }
  expect(await highlightCode(code, "__proto__")).toEqual([]);
  expect(await highlightCode(code, "constructor")).toEqual([]);
});

// @vitest-environment happy-dom
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { Editor } from "@tiptap/core";
import { EditorContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { TextStyle, Color, BackgroundColor } from "@tiptap/extension-text-style";
import { expect, test, vi } from "vite-plus/test";
import { DocToolbar } from "../packages/ui/src/pages/doc/doc-toolbar";

test("Doc uses shared format icons and color controls preserve selection, text and other marks", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const native = Object.getOwnPropertyDescriptor(Element.prototype, "animate");
  Reflect.deleteProperty(Element.prototype, "animate");
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const editor = new Editor({
    element: document.createElement("div"),
    extensions: [StarterKit, TextStyle, Color, BackgroundColor],
    content: "<p>格式保持</p>",
  });
  const button = (label: string) =>
    host.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)!;
  const choose = async (label: string, color: string) => {
    await act(async () => button(label).click());
    const dialog = document.querySelector<HTMLElement>(`[role="dialog"][aria-label="${label}"]`)!;
    expect(dialog).not.toBeNull();
    await act(async () => {
      dialog.querySelector<HTMLButtonElement>(`[aria-label="颜色 ${color}"]`)!.click();
      await new Promise((resolve) => requestAnimationFrame(resolve));
    });
  };
  try {
    await act(async () =>
      root.render(
        createElement(
          "div",
          null,
          createElement(EditorContent, { editor }),
          createElement(DocToolbar, {
            editor,
            uploadImage: vi.fn(),
            outlineVisible: false,
            onToggleOutline: vi.fn(),
          }),
        ),
      ),
    );
    for (const label of ["加粗 ⌘B", "斜体 ⌘I", "下划线 ⌘U", "删除线", "字体颜色", "背景色"]) {
      const icon = button(label).querySelector("svg")!;
      expect(icon.getAttribute("data-icon-family")).toBe(label === "背景色" ? "fluent" : "remix");
      expect(icon.getAttribute("width")).toBe("18");
    }
    await act(async () => {
      editor.chain().setTextSelection({ from: 1, to: 3 }).setBold().setUnderline().run();
    });
    await choose("字体颜色", "#f5222d");
    expect(editor.getAttributes("textStyle").color).toBe("#f5222d");
    expect(editor.state.selection.from).toBe(1);
    expect(editor.state.selection.to).toBe(3);
    await choose("背景色", "#fff1b8");
    expect(editor.getAttributes("textStyle").backgroundColor).toBe("#fff1b8");
    expect(button("字体颜色").querySelector("svg")?.getAttribute("color")).toBe("#f5222d");
    expect(button("背景色").querySelector("svg")?.getAttribute("color")).toBe("#fff1b8");
    await act(async () => editor.commands.setTextSelection(4));
    expect(button("字体颜色").querySelector("svg")?.hasAttribute("color")).toBe(false);
    expect(button("背景色").querySelector("svg")?.hasAttribute("color")).toBe(false);
    await act(async () => editor.commands.setTextSelection({ from: 1, to: 3 }));
    expect(button("字体颜色").querySelector("svg")?.getAttribute("color")).toBe("#f5222d");
    expect(editor.isActive("bold")).toBe(true);
    expect(editor.isActive("underline")).toBe(true);
    expect(editor.getText()).toBe("格式保持");
    const clone = new Editor({
      element: document.createElement("div"),
      extensions: [StarterKit, TextStyle, Color, BackgroundColor],
      content: editor.getHTML(),
    });
    clone.commands.setTextSelection({ from: 1, to: 3 });
    expect(clone.getAttributes("textStyle").color).toBeTruthy();
    expect(clone.getAttributes("textStyle").backgroundColor).toBeTruthy();
    clone.destroy();
    await act(async () => button("字体颜色").click());
    await act(async () => {
      [
        ...document.querySelectorAll<HTMLButtonElement>(
          '[role="dialog"][aria-label="字体颜色"] button',
        ),
      ]
        .find((element) => element.textContent?.includes("自动字体颜色"))!
        .click();
      await new Promise((resolve) => requestAnimationFrame(resolve));
    });
    expect(editor.getAttributes("textStyle").color).toBeNull();
    expect(editor.getAttributes("textStyle").backgroundColor).toBe("#fff1b8");
    await act(async () => button("背景色").click());
    await act(async () =>
      document.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", cancelable: true, bubbles: true }),
      ),
    );
    expect(button("背景色").getAttribute("aria-expanded")).toBe("false");
    await act(async () => button("清除文字格式").click());
    expect(editor.isActive("textStyle")).toBe(false);
    expect(editor.getText()).toBe("格式保持");
  } finally {
    await act(async () => root.unmount());
    editor.destroy();
    host.remove();
    vi.unstubAllGlobals();
    if (native) Object.defineProperty(Element.prototype, "animate", native);
  }
});

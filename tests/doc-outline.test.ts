// @vitest-environment happy-dom
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { expect, test, vi } from "vite-plus/test";
import { Editor } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import { DocOutline } from "../packages/ui/src/pages/doc/doc-outline";
import {
  buildOutlinePath,
  pointOnOutlinePath,
} from "../packages/ui/src/pages/doc/doc-outline-path";

test("outline rail follows nested levels and returns to its parent through rounded corners", () => {
  const path = buildOutlinePath([3, 5, 4, 3].map((level) => ({ level })));
  expect(path.anchors.map(({ x, y }) => [x, y])).toEqual([
    [6, 16],
    [34, 48],
    [20, 80],
    [6, 112],
  ]);
  expect(path.d.match(/Q/g)).toHaveLength(6);
  for (const anchor of path.anchors) {
    expect(pointOnOutlinePath(path, anchor.distance)).toEqual({ x: anchor.x, y: anchor.y });
  }
  // On the first vertical leg, the dot must not travel diagonally toward the next item.
  expect(pointOnOutlinePath(path, 6)).toEqual({ x: 6, y: 22 });
  expect(path.length).toBeGreaterThan(112 - 16);
  expect(pointOnOutlinePath(path, -1)).toEqual({ x: 6, y: 16 });
  expect(pointOnOutlinePath(path, Infinity)).toEqual({ x: 6, y: 112 });
});

test("outline rail handles empty, single-heading, and flat documents", () => {
  expect(buildOutlinePath([]).d).toBe("");
  const single = buildOutlinePath([{ level: 2 }]);
  expect(single.length).toBe(0);
  expect(pointOnOutlinePath(single, 0)).toEqual({ x: 6, y: 16 });
  const flat = buildOutlinePath([{ level: 2 }, { level: 2 }]);
  expect(flat.d).toBe("M6 16 L6 48");
  expect(flat.length).toBe(32);
  expect(pointOnOutlinePath(flat, 16)).toEqual({ x: 6, y: 32 });
});

test("outline follows the document scroll surface and navigates without moving the editing selection", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  // happy-dom rejects partial WAAPI cancellation promises; use Motion's JS animation fallback.
  const nativeAnimate = Object.getOwnPropertyDescriptor(Element.prototype, "animate");
  Reflect.deleteProperty(Element.prototype, "animate");
  const host = document.createElement("div"),
    scroll = document.createElement("div"),
    element = document.createElement("div");
  scroll.className = "doc-paper-scroll";
  scroll.append(element);
  document.body.append(host, scroll);
  const editor = new Editor({
    element,
    extensions: [StarterKit],
    content: "<h1>概览</h1><p>正文</p><h2>细节</h2>",
  });
  const headings: { text: string; level: number; pos: number }[] = [];
  editor.state.doc.descendants((node, pos) => {
    if (node.type.name === "heading")
      headings.push({ text: node.textContent, level: node.attrs.level, pos });
  });
  let offset = 0;
  vi.spyOn(scroll, "getBoundingClientRect").mockReturnValue({ top: 0 } as DOMRect);
  for (let i = 0; i < headings.length; i++) {
    const node = editor.view.nodeDOM(headings[i].pos) as HTMLElement;
    vi.spyOn(node, "getBoundingClientRect").mockImplementation(
      () => ({ top: 120 + i * 300 - offset }) as DOMRect,
    );
  }
  const scrollTo = vi.spyOn(scroll, "scrollTo").mockImplementation(() => {});
  const selection = editor.state.selection.from;
  const root = createRoot(host);
  try {
    await act(async () => root.render(createElement(DocOutline, { editor, headings })));
    expect(host.querySelector('[aria-current="location"]')).toBeNull();
    offset = 350;
    await act(async () => {
      scroll.dispatchEvent(new Event("scroll"));
      await new Promise((resolve) => requestAnimationFrame(resolve));
    });
    expect(host.querySelector('[aria-current="location"]')?.textContent).toBe("细节");
    expect(host.querySelectorAll("[data-outline-rail]")).toHaveLength(1);
    const overview = [...host.querySelectorAll("button")].find(
      (button) => button.textContent === "概览",
    )!;
    await act(async () => overview.dispatchEvent(new MouseEvent("mouseover", { bubbles: true })));
    expect(overview.className).toContain("text-ui-accent-strong");
    expect(host.querySelector('[aria-current="location"]')?.textContent).toBe("细节");
    await act(async () => {
      [...host.querySelectorAll("button")].find((button) => button.textContent === "概览")?.click();
    });
    expect(scrollTo).toHaveBeenCalledWith(expect.objectContaining({ top: -302 }));
    expect(editor.state.selection.from).toBe(selection);
    const outline = host.querySelector<HTMLElement>('[aria-label="文档目录"]')!;
    await act(async () =>
      root.render(createElement(DocOutline, { editor, headings, open: false })),
    );
    expect(outline.inert).toBe(true);
    expect(outline.getAttribute("aria-hidden")).toBe("true");
    expect(host.querySelector(".doc-outline-list")?.contains(overview)).toBe(true);
    await act(async () => root.render(createElement(DocOutline, { editor, headings, open: true })));
    expect(host.querySelector('[aria-label="文档目录"]')).toBe(outline);
    expect(outline.inert).toBe(false);
    expect(outline.hasAttribute("aria-hidden")).toBe(false);
    expect(editor.state.selection.from).toBe(selection);
  } finally {
    await act(async () => root.unmount());
    if (nativeAnimate) Object.defineProperty(Element.prototype, "animate", nativeAnimate);
    editor.destroy();
    host.remove();
    scroll.remove();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  }
});

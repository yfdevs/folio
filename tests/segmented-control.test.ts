// @vitest-environment happy-dom
import { act, createElement, useState } from "react";
import { createRoot } from "react-dom/client";
import { expect, test, vi } from "vite-plus/test";
import { SegmentedControl } from "@folio/components/segmented-control";

test("independent tab instances retain panel links and skip disabled choices during keyboard navigation", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const native = Object.getOwnPropertyDescriptor(Element.prototype, "animate");
  Reflect.deleteProperty(Element.prototype, "animate");
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const changes = vi.fn();
  function Harness() {
    const [value, setValue] = useState("all");
    return createElement(
      "div",
      null,
      createElement(SegmentedControl, {
        label: "资源类型",
        semantics: "filter",
        value,
        onChange: (next: string) => {
          changes(next);
          setValue(next);
        },
        options: [
          { value: "all", label: "全部" },
          { value: "disabled", label: "不可选", disabled: true },
          { value: "doc", label: "文档" },
          { value: "sheet", label: "表格" },
        ],
      }),
      createElement(SegmentedControl, {
        label: "引用方向",
        idPrefix: "references",
        panelId: "reference-panel",
        value: "incoming",
        onChange: vi.fn(),
        options: [
          { value: "incoming", label: "反向引用" },
          { value: "outgoing", label: "本页引用" },
        ],
      }),
    );
  }
  try {
    await act(async () => root.render(createElement(Harness)));
    const groups = host.querySelectorAll<HTMLElement>("[data-segmented-control]");
    const buttons = groups[0].querySelectorAll<HTMLButtonElement>("button");
    expect(buttons[0].getAttribute("aria-pressed")).toBe("true");
    await act(async () => {
      buttons[0].focus();
      buttons[0].dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
    });
    expect(changes).toHaveBeenLastCalledWith("doc");
    expect(document.activeElement).toBe(buttons[2]);
    expect(buttons[2].tabIndex).toBe(0);
    expect(buttons[0].tabIndex).toBe(-1);
    await act(async () =>
      buttons[2].dispatchEvent(new KeyboardEvent("keydown", { key: "End", bubbles: true })),
    );
    expect(changes).toHaveBeenLastCalledWith("sheet");
    await act(async () =>
      buttons[3].dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true })),
    );
    expect(changes).toHaveBeenLastCalledWith("all");
    for (const group of groups)
      expect(group.querySelectorAll("[data-segmented-selection]")).toHaveLength(1);
    const incoming = groups[1].querySelector('[aria-selected="true"]')!;
    expect(incoming.id).toBe("references-incoming-tab");
    expect(incoming.getAttribute("aria-controls")).toBe("reference-panel");
    expect(incoming.textContent).toBe("反向引用");
    expect(new Set([...host.querySelectorAll("button")].map((button) => button.id)).size).toBe(6);
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
    if (native) Object.defineProperty(Element.prototype, "animate", native);
  }
});

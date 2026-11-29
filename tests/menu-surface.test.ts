// @vitest-environment happy-dom
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, test, vi } from "vite-plus/test";
import { MenuPortal } from "@folio/components/menu";
import { menuPanel } from "@folio/components/styles";
import { Select } from "@folio/components/select";

vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
afterEach(() => vi.restoreAllMocks());

async function mount() {
  const animate = Object.getOwnPropertyDescriptor(Element.prototype, "animate");
  Reflect.deleteProperty(Element.prototype, "animate");
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  return {
    root,
    host,
    cleanup: async () => {
      await act(async () => root.unmount());
      host.remove();
      if (animate) Object.defineProperty(Element.prototype, "animate", animate);
    },
  };
}

test("content menus fit the viewport using measured height and leave dialogs their own width", async () => {
  const { root, cleanup } = await mount();
  vi.stubGlobal("innerWidth", 320);
  vi.stubGlobal("innerHeight", 260);
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({
    width: 240,
    height: 180,
    left: 290,
    right: 530,
    top: 220,
    bottom: 400,
    x: 290,
    y: 220,
    toJSON() {},
  });
  try {
    await act(async () =>
      root.render(
        createElement(
          MenuPortal,
          null,
          createElement(
            "div",
            {
              role: "menu",
              className: menuPanel,
              style: { left: 290, top: 220, width: 288 },
              "data-menu-anchor-top": 200,
              "data-menu-anchor-bottom": 228,
            },
            createElement("button", { role: "menuitem" }, "一个很长的工作表名称"),
          ),
        ),
      ),
    );
    const menu = document.querySelector<HTMLElement>('[role="menu"]')!;
    expect(menu.style.width).toBe("max-content");
    expect(menu.style.left).toBe("72px");
    expect(menu.style.top).toBe("14px");
    expect(menu.style.maxWidth).toContain("240px");
    await act(async () =>
      root.render(
        createElement(
          MenuPortal,
          null,
          createElement("div", { role: "dialog", className: menuPanel, style: { width: 272 } }),
        ),
      ),
    );
    expect(document.querySelector<HTMLElement>('[role="dialog"]')!.style.width).toBe("272px");
  } finally {
    await cleanup();
    vi.unstubAllGlobals();
  }
});

test("select options expose complete labels, retain disabled items and restore focus on Escape", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const { root, host, cleanup } = await mount();
  const onChange = vi.fn();
  const label = "设计系统文档和组件规范的完整名称";
  try {
    await act(async () =>
      root.render(
        createElement(Select, {
          value: "active",
          ariaLabel: "项目",
          onChange,
          options: [
            { value: "active", label },
            { value: "disabled", label: "暂不可用", disabled: true },
          ],
        }),
      ),
    );
    const trigger = host.querySelector<HTMLButtonElement>("button")!;
    await act(async () =>
      trigger.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "ArrowDown",
          bubbles: true,
        }),
      ),
    );
    const options = document.querySelectorAll<HTMLButtonElement>('[role="option"]');
    expect(options).toHaveLength(2);
    expect(options[0].title).toBe(label);
    expect(document.activeElement).toBe(options[0]);
    expect(options[1].disabled).toBe(true);
    await act(async () =>
      options[0].dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "Escape",
          bubbles: true,
        }),
      ),
    );
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(trigger);
    expect(onChange).not.toHaveBeenCalled();
  } finally {
    await cleanup();
  }
});

test("end-aligned user menus stay beside the trigger after content width changes", async () => {
  const { root, cleanup } = await mount();
  vi.stubGlobal("innerWidth", 900);
  vi.stubGlobal("innerHeight", 800);
  let width = 132,
    height = 64;
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(
    () => new DOMRect(0, 0, width, height),
  );
  const render = () =>
    root.render(
      createElement(
        MenuPortal,
        null,
        createElement(
          "div",
          {
            role: "menu",
            className: menuPanel,
            "data-menu-side": "top",
            "data-menu-align": "end",
            "data-menu-anchor-right": 216,
            "data-menu-anchor-top": 748,
            "data-menu-anchor-bottom": 776,
            style: { left: 24, top: 662, width: 192 },
          },
          createElement("button", { role: "menuitem" }, "回收站"),
        ),
      ),
    );
  try {
    await act(async () => render());
    const menu = document.querySelector<HTMLElement>('[role="menu"][data-overlay-state="open"]')!;
    expect(menu.style.left).toBe("84px");
    expect(menu.style.top).toBe("678px");
    width = 180;
    height = 88;
    await act(async () => render());
    expect(menu.style.left).toBe("36px");
    expect(menu.style.top).toBe("654px");
    expect(Number.parseFloat(menu.style.left) + width).toBe(216);
    expect(Number.parseFloat(menu.style.top) + height + 6).toBe(748);
  } finally {
    await cleanup();
    vi.unstubAllGlobals();
  }
});

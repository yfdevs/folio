// @vitest-environment happy-dom
import { act, createElement, type ComponentProps } from "react";
import { createRoot } from "react-dom/client";
import { expect, test, vi } from "vite-plus/test";
import { Workbench } from "../packages/ui/src/workbench/workbench";
import { ResourceHeader } from "../packages/ui/src/components/resource-header";
import { SheetTabsBar } from "../packages/ui/src/pages/sheet/sheet-toolbar";

test("user menu keeps trash out of navigation, opens owner recycle bin and closes with focus restoration", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  }));
  const native = Object.getOwnPropertyDescriptor(Element.prototype, "animate");
  Reflect.deleteProperty(Element.prototype, "animate");
  const rects = vi
    .spyOn(HTMLElement.prototype, "getClientRects")
    .mockReturnValue({ length: 1 } as DOMRectList);
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host),
    edit = vi.fn(),
    restore = vi.fn();
  const menu = () =>
    document.querySelector<HTMLElement>(
      '[role="menu"][aria-label="用户菜单"][data-overlay-state="open"]',
    );
  try {
    await act(async () =>
      root.render(
        createElement(Workbench, {
          items: [
            {
              kind: "doc",
              room: "deleted",
              title: "待恢复文档",
              openedAt: 1,
              updatedAt: 1,
              starred: false,
            },
          ],
          resourceAccess: {
            "doc:deleted": { managed: true, canManage: true, deletedAt: "2026-11-29T00:00:00Z" },
          },
          active: "",
          home: false,
          name: "界面验收",
          userId: 7,
          onHome: vi.fn(),
          onCreate: vi.fn(),
          onStar: vi.fn(),
          onEditName: edit,
          onRestore: restore,
          children: createElement("p", {}, "编辑器内容"),
        }),
      ),
    );
    const trigger = host.querySelector<HTMLButtonElement>('button[aria-label="用户菜单"]')!;
    expect(host.querySelector("[data-workbench-user]")).not.toBeNull();
    expect(
      [...host.querySelectorAll("button")].some((button) => button.textContent?.includes("回收站")),
    ).toBe(false);
    await act(async () => trigger.click());
    expect(menu()?.querySelectorAll('[role="menuitem"]')).toHaveLength(2);
    expect(document.activeElement?.textContent).toContain("修改昵称");
    await act(async () =>
      document.activeElement?.dispatchEvent(
        new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true, cancelable: true }),
      ),
    );
    expect(document.activeElement?.textContent).toContain("回收站");
    expect(document.activeElement?.textContent).toContain("1");
    await act(async () => (document.activeElement as HTMLButtonElement).click());
    expect(host.querySelector("h1")?.textContent).toBe("回收站");
    expect(host.querySelector('button[aria-label="恢复待恢复文档"]')).not.toBeNull();
    expect(restore).not.toHaveBeenCalled();
    await act(async () => trigger.click());
    await act(async () =>
      document.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }),
      ),
    );
    expect(menu()).toBeNull();
    expect(document.activeElement).toBe(trigger);
    await act(async () => trigger.click());
    await act(async () =>
      host.querySelector<HTMLButtonElement>('button[aria-label="收起侧边栏"]')!.click(),
    );
    expect(menu()).toBeNull();
    expect(edit).not.toHaveBeenCalled();
  } finally {
    await act(async () => root.unmount());
    rects.mockRestore();
    host.remove();
    if (native) Object.defineProperty(Element.prototype, "animate", native);
    vi.unstubAllGlobals();
  }
});

test("collapsing the sidebar reveals the profile; expanding restores navigation and hides the profile", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  }));
  const native = Object.getOwnPropertyDescriptor(Element.prototype, "animate");
  Reflect.deleteProperty(Element.prototype, "animate");
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host),
    create = vi.fn();
  const find = (label: string) =>
    host.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)!;
  try {
    await act(async () =>
      root.render(
        createElement(Workbench, {
          items: [],
          active: "",
          home: false,
          name: "同一用户",
          userId: 7,
          onHome: vi.fn(),
          onCreate: create,
          onStar: vi.fn(),
          onEditName: vi.fn(),
          children: createElement(ResourceHeader, {
            kind: "doc",
            title: "示例",
            status: "已保存",
            onHome: vi.fn(),
            children: null,
            profile: createElement("button", { "aria-label": "本人头像" }, "我"),
          }),
        }),
      ),
    );
    expect(find("本人头像")).toBeNull();
    await act(async () => find("收起侧边栏").click());
    expect(host.querySelector("aside")?.inert).toBe(true);
    expect(find("本人头像")).not.toBeNull();
    await act(async () => find("展开侧边栏").click());
    const leaving = host.querySelector<HTMLElement>("[data-header-profile]")!;
    expect(leaving.inert).toBe(true);
    expect(leaving.style.pointerEvents).toBe("none");
    // Reverse the animation before exit completes; retain exactly one usable profile.
    await act(async () => find("收起侧边栏").click());
    expect(host.querySelectorAll("[data-header-profile]")).toHaveLength(1);
    expect(host.querySelector<HTMLElement>("[data-header-profile]")?.inert).toBe(false);
    await act(async () => find("展开侧边栏").click());
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 350));
    });
    expect(host.querySelector("aside")?.inert).toBe(false);
    expect(find("本人头像")).toBeNull();
    await act(async () => find("新建资源").click());
    expect(
      document.querySelectorAll('[role="menu"][aria-label="新建资源"] [role="menuitem"]'),
    ).toHaveLength(2);
    await act(async () =>
      document.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }),
      ),
    );
    expect(find("新建资源").getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(find("新建资源"));
    expect(create).not.toHaveBeenCalled();
  } finally {
    await act(async () => root.unmount());
    host.remove();
    if (native) Object.defineProperty(Element.prototype, "animate", native);
    vi.unstubAllGlobals();
  }
});

test("all-sheets entry follows overflow without oscillating when its own width is added", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  let available = 400,
    content = 220;
  const callbacks = new Set<() => void>();
  vi.stubGlobal(
    "ResizeObserver",
    class {
      callback: () => void;
      constructor(callback: () => void) {
        this.callback = callback;
        callbacks.add(callback);
      }
      observe() {}
      disconnect() {
        callbacks.delete(this.callback);
      }
    },
  );
  const client = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "clientWidth"),
    scroll = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "scrollWidth");
  const isTabs = (node: HTMLElement) =>
    node.getAttribute("role") === "tablist" && node.getAttribute("aria-label") === "工作表";
  const triggerVisible = (node: HTMLElement) =>
    !node.parentElement!.querySelector('[aria-label="所有工作表"]')!.parentElement!.hidden;
  Object.defineProperty(HTMLElement.prototype, "clientWidth", {
    configurable: true,
    get() {
      return isTabs(this) ? available - (triggerVisible(this) ? 32 : 0) : 0;
    },
  });
  Object.defineProperty(HTMLElement.prototype, "scrollWidth", {
    configurable: true,
    get() {
      return isTabs(this) ? Math.max(content, this.clientWidth) : 0;
    },
  });
  const rectSpy = vi
    .spyOn(HTMLElement.prototype, "getBoundingClientRect")
    .mockImplementation(function (this: HTMLElement) {
      return new DOMRect(
        0,
        0,
        this.querySelector('[aria-label="所有工作表"]') && !this.hidden ? 28 : 0,
        28,
      );
    });
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const props: ComponentProps<typeof SheetTabsBar> = {
    sheets: [{ id: 1, title: "工作表1" }] as ComponentProps<typeof SheetTabsBar>["sheets"],
    activeSheetId: 1,
    canEdit: true,
    fullscreen: false,
    toolbarCollapsed: false,
    onSelectSheet: vi.fn(),
    onCreateSheet: vi.fn(),
    onRenameSheet: vi.fn(),
    onMoveSheet: vi.fn(),
    onDeleteSheet: vi.fn(),
    onToggleFullscreen: vi.fn(),
    onToggleToolbarCollapsed: vi.fn(),
  };
  const visible = () => !host.querySelector('[aria-label="所有工作表"]')!.parentElement!.hidden;
  const resize = async () =>
    act(async () => {
      for (const callback of callbacks) callback();
    });
  try {
    await act(async () => root.render(createElement(SheetTabsBar, props)));
    expect(visible()).toBe(false);
    available = 180;
    await resize();
    expect(visible()).toBe(true);
    await resize();
    expect(visible()).toBe(true);
    available = 230;
    await resize();
    expect(visible()).toBe(false);
    content = 320;
    await resize();
    expect(visible()).toBe(true);
    content = 120;
    await resize();
    expect(visible()).toBe(false);
  } finally {
    await act(async () => root.unmount());
    host.remove();
    rectSpy.mockRestore();
    if (client) Object.defineProperty(HTMLElement.prototype, "clientWidth", client);
    else Reflect.deleteProperty(HTMLElement.prototype, "clientWidth");
    if (scroll) Object.defineProperty(HTMLElement.prototype, "scrollWidth", scroll);
    else Reflect.deleteProperty(HTMLElement.prototype, "scrollWidth");
    vi.unstubAllGlobals();
  }
});

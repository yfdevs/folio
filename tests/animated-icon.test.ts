// @vitest-environment happy-dom
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { expect, test, vi } from "vite-plus/test";
import { AnimatedIcon } from "@folio/components/animated-icon";
import { FileText, Star } from "@folio/components/icons";
import { DocColorIcon, SheetColorIcon } from "@folio/components/resource-icons";
const reduced = vi.hoisted(() => ({ current: false }));
vi.mock("motion/react", async (importOriginal) => ({
  ...(await importOriginal<typeof import("motion/react")>()),
  useReducedMotion: () => reduced.current,
}));

test("Solar icons play from the whole control, restore on leave and respect disabled and reduced-motion states", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const native = Object.getOwnPropertyDescriptor(Element.prototype, "animate");
  Reflect.deleteProperty(Element.prototype, "animate");
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const render = (disabled = false) =>
    root.render(
      createElement(
        "button",
        { disabled },
        createElement(AnimatedIcon, {
          effect: "document",
          children: createElement(FileText, { size: 18 }),
        }),
        "文档",
      ),
    );
  try {
    await act(async () => render());
    const button = host.querySelector("button")!,
      icon = host.querySelector<HTMLElement>("[data-icon-motion]")!;
    const paths = host.querySelectorAll<SVGElement>("path");
    const original = paths[1].getAttribute("d");
    await act(async () => {
      button.dispatchEvent(new MouseEvent("mouseenter"));
      await new Promise((resolve) => setTimeout(resolve, 90));
    });
    expect(icon.dataset.iconMotionState).toBe("playing");
    expect(paths[0].style.transform).toBe("");
    expect(paths[1].style.transform).not.toBe("");
    expect(paths[1].getAttribute("d")).toBe(original);
    await act(async () => {
      button.dispatchEvent(new MouseEvent("mouseleave"));
      await new Promise((resolve) => requestAnimationFrame(resolve));
    });
    expect(icon.dataset.iconMotionState).toBe("returning");
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 240));
    });
    expect(icon.dataset.iconMotionState).toBe("idle");
    expect(paths[1].style.transform).toMatch(/^(none|)$/);
    await act(async () => {
      button.focus();
    });
    expect(icon.dataset.iconMotionState).toBe("playing");
    await act(async () => {
      button.dispatchEvent(new MouseEvent("mouseenter"));
      button.dispatchEvent(new MouseEvent("mouseleave"));
    });
    expect(icon.dataset.iconMotionState).toBe("playing");
    await act(async () => button.blur());
    expect(icon.dataset.iconMotionState).toBe("returning");
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 240));
    });
    expect(icon.dataset.iconMotionState).toBe("idle");
    await act(async () => render(true));
    await act(async () => button.dispatchEvent(new MouseEvent("mouseenter")));
    expect(icon.dataset.iconMotionState).toBe("idle");
    reduced.current = true;
    await act(async () => render());
    await act(async () => button.dispatchEvent(new MouseEvent("mouseenter")));
    expect(icon.dataset.iconMotionState).toBe("idle");
    expect(host.querySelector("svg")?.getAttribute("data-icon-family")).toBe("solar");
    await act(async () =>
      root.render(
        createElement(
          "a",
          { href: "#" },
          createElement(AnimatedIcon, {
            effect: "star",
            children: createElement(Star, { size: 18 }),
          }),
        ),
      ),
    );
    const star = host.querySelector<HTMLElement>("[data-icon-motion]")!;
    await act(async () => host.querySelector("a")!.dispatchEvent(new MouseEvent("mouseenter")));
    expect(star.dataset.iconMotionState).toBe("idle");
  } finally {
    await act(async () => root.unmount());
    host.remove();
    reduced.current = false;
    vi.unstubAllGlobals();
    if (native) Object.defineProperty(Element.prototype, "animate", native);
  }
});

test.each([
  { effect: "document" as const, Icon: DocColorIcon, part: "line", count: 3 },
  { effect: "sheet" as const, Icon: SheetColorIcon, part: "cell", count: 6 },
])(
  "$effect animates its details and recovers after interrupted hover without changing SVG geometry",
  async ({ effect, Icon, part, count }) => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    const native = Object.getOwnPropertyDescriptor(Element.prototype, "animate");
    Reflect.deleteProperty(Element.prototype, "animate");
    const host = document.createElement("div");
    document.body.append(host);
    const root = createRoot(host);
    try {
      await act(async () =>
        root.render(
          createElement(
            "button",
            {},
            createElement(AnimatedIcon, { effect, children: createElement(Icon, { size: 18 }) }),
          ),
        ),
      );
      const button = host.querySelector("button")!;
      const wrapper = host.querySelector<HTMLElement>("[data-icon-motion]")!;
      const details = [...host.querySelectorAll<SVGElement>(`[data-icon-part="${part}"]`)];
      const original = details.map((element) => element.getAttribute("d"));
      expect(details).toHaveLength(count);
      await act(async () => {
        button.dispatchEvent(new MouseEvent("mouseenter"));
        await new Promise((resolve) => setTimeout(resolve, 90));
      });
      const page = host.querySelector<SVGElement>("path")!;
      expect(page.style.opacity).toBe("");
      expect(page.style.transform).toBe("");
      expect(details.some((element) => !!element.style.transform)).toBe(true);
      await act(async () => {
        button.dispatchEvent(new MouseEvent("mouseleave"));
        await new Promise((resolve) => setTimeout(resolve, 35));
        button.dispatchEvent(new MouseEvent("mouseenter"));
        await new Promise((resolve) => setTimeout(resolve, 35));
      });
      expect(wrapper.dataset.iconMotionState).toBe("playing");
      await act(async () => {
        button.dispatchEvent(new MouseEvent("mouseleave"));
        await new Promise((resolve) => setTimeout(resolve, 260));
      });
      expect(wrapper.dataset.iconMotionState).toBe("idle");
      for (const element of [host.querySelector<SVGElement>("svg")!, ...details]) {
        expect(element.style.transform).toMatch(/^(none|)$/);
      }
      expect(details.map((element) => element.getAttribute("d"))).toEqual(original);
    } finally {
      await act(async () => root.unmount());
      host.remove();
      if (native) Object.defineProperty(Element.prototype, "animate", native);
      vi.unstubAllGlobals();
    }
  },
);

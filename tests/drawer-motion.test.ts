// @vitest-environment happy-dom
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { expect, test, vi } from "vite-plus/test";
import { Drawer } from "@folio/components/drawer";

test("drawer focuses close, responds to Escape, and keeps an inert panel until exit completes", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  // happy-dom's partial WAAPI does not settle cancellation promises like browsers do.
  const nativeAnimate = Object.getOwnPropertyDescriptor(Element.prototype, "animate");
  Reflect.deleteProperty(Element.prototype, "animate");
  const host = document.createElement("div"),
    trigger = document.createElement("button");
  document.body.append(host, trigger);
  trigger.focus();
  const root = createRoot(host);
  let closed = 0;
  const render = (open: boolean) =>
    root.render(
      createElement(Drawer, {
        open,
        label: "References",
        onClose: () => {
          closed++;
        },
        children: createElement("button", { "data-drawer-close": "" }, "Close"),
      }),
    );
  try {
    await act(async () => render(true));
    const panel = document.querySelector<HTMLElement>('[aria-label="References"]')!;
    expect(panel).not.toBeNull();
    expect(panel.style.transform).toContain("translateX(");
    expect(document.activeElement?.textContent).toBe("Close");
    await act(async () =>
      document.activeElement?.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
      ),
    );
    expect(closed).toBe(1);
    await act(async () => render(false));
    expect(panel.dataset.drawerState).toBe("closing");
    expect(panel.inert).toBe(true);
    expect(panel.style.pointerEvents).toBe("none");
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 500));
    });
    expect(document.querySelector('[aria-label="References"]')).toBeNull();
    expect(document.activeElement).toBe(trigger);
  } finally {
    await act(async () => root.unmount());
    if (nativeAnimate) Object.defineProperty(Element.prototype, "animate", nativeAnimate);
    vi.unstubAllGlobals();
    host.remove();
    trigger.remove();
  }
});

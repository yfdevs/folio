// @vitest-environment happy-dom
import { act, createElement, createRef } from "react";
import { createRoot } from "react-dom/client";
import { expect, test, vi } from "vite-plus/test";
import { Button, Input, ConfirmDialogHost, ViewState, ask } from "@folio/components";
import { AskHost, ask as legacyAsk } from "@folio/ui/dialogs";
import { ViewState as LegacyViewState } from "@folio/ui/view-state";

test("public controls forward native refs and attributes, merge Tailwind overrides, and avoid accidental submission", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const button = createRef<HTMLButtonElement>();
  const input = createRef<HTMLInputElement>();
  const submit = vi.fn((event: Event) => event.preventDefault());
  try {
    await act(async () =>
      root.render(
        createElement(
          "form",
          { onSubmit: submit },
          createElement(Input, {
            ref: input,
            "aria-label": "名称",
            "aria-invalid": true,
            className: "min-h-9",
            defaultValue: "Folio",
          }),
          createElement(Button, { ref: button, variant: "primary", className: "min-h-9" }, "保存"),
          createElement(Button, { type: "submit" }, "提交"),
        ),
      ),
    );
    expect(input.current?.value).toBe("Folio");
    expect(input.current?.getAttribute("aria-invalid")).toBe("true");
    expect(button.current?.classList.contains("min-h-9")).toBe(true);
    expect(button.current?.classList.contains("min-h-7")).toBe(false);
    await act(async () => button.current?.click());
    expect(submit).not.toHaveBeenCalled();
    await act(async () => host.querySelector<HTMLButtonElement>('[type="submit"]')?.click());
    expect(submit).toHaveBeenCalledOnce();
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});

test("legacy public entry points retain the same dialog state and feedback components", () => {
  expect(AskHost).toBe(ConfirmDialogHost);
  expect(legacyAsk).toBe(ask);
  expect(LegacyViewState).toBe(ViewState);
});

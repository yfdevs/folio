import { expect, test } from "vite-plus/test";
import { createRequire } from "node:module";
import { ViewState } from "../packages/ui/src/components/ui/view-state";
import { ResourceTypeNotice } from "../packages/ui/src/pages/resource-type-notice";

const require = createRequire(new URL("../packages/ui/package.json", import.meta.url));
const { createElement } = require("react") as typeof import("react");
const { renderToStaticMarkup } = require("react-dom/server") as typeof import("react-dom/server");

test("loading is text-only while preserving accessible busy status", () => {
  const markup = renderToStaticMarkup(
    createElement(ViewState, { title: "正在加载工作表数据…", layout: "page" }),
  );
  expect(markup).toContain('role="status"');
  expect(markup).toContain('aria-busy="true"');
  expect(markup).toContain('aria-live="polite"');
  expect(markup).not.toContain("<svg");
  expect(markup).toContain("正在加载工作表数据…");
});

test("errors expose recovery actions and stop announcing a busy state", () => {
  const markup = renderToStaticMarkup(
    createElement(ViewState, {
      variant: "error",
      title: "加载工作簿失败",
      description: "请检查网络连接，然后重试。",
      action: createElement("button", { type: "button" }, "重新加载"),
    }),
  );
  expect(markup).toContain('role="alert"');
  expect(markup).not.toContain("aria-busy");
  expect(markup).toContain("请检查网络连接，然后重试。");
  expect(markup).toContain('<button type="button">重新加载</button>');
});

test("resource notices retain navigation guards while using shared feedback", () => {
  const unverified = renderToStaticMarkup(
    createElement(ResourceTypeNotice, { id: 42, kind: "sheet" }),
  );
  expect(unverified).toContain("data-resource-type-notice");
  expect(unverified).not.toContain("打开对应文件");
  const verified = renderToStaticMarkup(
    createElement(ResourceTypeNotice, { id: 42, kind: "sheet", verified: true }),
  );
  expect(verified).toContain("打开对应文件");
  const blocked = renderToStaticMarkup(
    createElement(
      ResourceTypeNotice,
      { id: 42, kind: "sheet", verified: true, blockNavigation: true },
      createElement("p", null, "保留提示"),
    ),
  );
  expect(blocked).not.toContain("<a ");
  expect(blocked).toContain("保留提示");
});

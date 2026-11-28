import { expect, test } from "vite-plus/test";
import { createRequire } from "node:module";

import {
  buildCellComponentRule,
  evaluateSheetConditionalFormat,
  evaluateSheetVisualCondFormat,
  parseVisualCondFormat,
} from "../packages/ui/src/pages/sheet/sheet-rules";
import { SheetCellComponent } from "../packages/ui/src/pages/sheet/sheet-cell-component";

const require = createRequire(new URL("../packages/ui/package.json", import.meta.url));
const { createElement } = require("react") as typeof import("react");
const { renderToStaticMarkup } = require("react-dom/server") as typeof import("react-dom/server");

const rect = { top: 1, bottom: 4, left: 2, right: 2 };

test.each(["progress", "rating", "checkbox"] as const)(
  "component rule %s round-trips without becoming a highlight",
  (kind) => {
    const rule = buildCellComponentRule(rect, kind);
    expect(parseVisualCondFormat(rule)).toEqual({ kind: "component", component: kind });
    expect(
      evaluateSheetConditionalFormat("1", { kind: "number", value: 1 }, [rule], 1, 2),
    ).toBeNull();
  },
);

test("progress uses the absolute completion ratio, independent of neighboring values", () => {
  const rule = buildCellComponentRule(rect, "progress");
  const value = evaluateSheetVisualCondFormat(
    "=1/4",
    { kind: "number", value: 0.25 },
    [rule],
    1,
    2,
    new Map(),
  );
  expect(value?.component).toEqual({ kind: "progress", value: 0.25 });
  expect(
    evaluateSheetVisualCondFormat(
      "text",
      { kind: "string", value: "text" },
      [rule],
      1,
      2,
      new Map(),
    ),
  ).toBeNull();
  expect(
    evaluateSheetVisualCondFormat("0.5", { kind: "number", value: 0.5 }, [rule], 5, 2, new Map()),
  ).toBeNull();
});

test.each([
  ["0", { kind: "number", value: 0 }, 0],
  ["1", { kind: "number", value: 1 }, 1],
  ["TRUE", { kind: "boolean", value: true }, 1],
  ["FALSE", { kind: "boolean", value: false }, 0],
  ["=A1>0", { kind: "boolean", value: true }, 1],
  ["=SUM(A1)", { kind: "number", value: 1 }, 1],
] as const)("checkbox interprets %s consistently", (raw, evaluated, expected) => {
  const rule = buildCellComponentRule(rect, "checkbox");
  expect(evaluateSheetVisualCondFormat(raw, evaluated, [rule], 1, 2, new Map())?.component).toEqual(
    { kind: "checkbox", value: expected },
  );
});

test("checkbox leaves unrelated text visible", () => {
  const rule = buildCellComponentRule(rect, "checkbox");
  expect(
    evaluateSheetVisualCondFormat(
      "待审批",
      { kind: "string", value: "待审批" },
      [rule],
      1,
      2,
      new Map(),
    ),
  ).toBeNull();
});

test.each([
  [0, 0],
  [0.65, 65],
  [-1, 0],
  [2, 100],
])("progress rendering clamps %s to %s percent", (value, expected) => {
  const markup = renderToStaticMarkup(
    createElement(SheetCellComponent, { kind: "progress", value, onSelect() {} }),
  );
  expect(markup).toContain('role="progressbar"');
  expect(markup).toContain('aria-valuenow="' + expected + '"');
  expect(markup).toContain(expected + "%");
});

test("rating renders five accessible choices, and computed ratings are read-only", () => {
  const markup = renderToStaticMarkup(
    createElement(SheetCellComponent, { kind: "rating", value: 3, onSelect() {} }),
  );
  expect(markup.match(/aria-label="评分 \d 星"/g)).toHaveLength(5);
  expect(markup.match(/aria-pressed="true"/g)).toHaveLength(3);
  expect(markup.match(/disabled=""/g)).toHaveLength(5);
});

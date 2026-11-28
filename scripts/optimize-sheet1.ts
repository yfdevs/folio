import { createFolioClient, type CellWrite } from "../packages/client/src/index";
import type { SheetSnapshot, SheetCellStyle } from "../packages/ui/src/lib/api";
import { calculateWorkbook } from "../packages/ui/src/pages/sheet/workbook-engine";
import { createRequire } from "node:module";
const { blue, slate, green, orange, red } = createRequire(
  new URL("../packages/ui/package.json", import.meta.url),
)("@radix-ui/colors");
const room = process.argv[2];
if (!room) throw new Error("需要提供 room");
const api = createFolioClient({
  baseUrl: "http://127.0.0.1:3001",
  room,
  userId: 1,
  name: "工作表排版",
});
const headers = {
  "Content-Type": "application/json",
  "X-Tongge-Room": room,
  "X-Jiange-User-Id": "1",
};
const book = await api.getWorkbook();
const url = `http://127.0.0.1:3001/api/sheets/${book.nodeId}`;
const read = async () => (await (await fetch(url, { headers })).json()) as SheetSnapshot;
const before = await read();
const sheet = before.sheets.find((item) => item.title === "Sheet1");
if (!sheet) throw new Error("没有找到 Sheet1");
await api.createVersion("Sheet1 版式优化前");
const oldValues = calculateWorkbook(before.sheets).get(sheet.id)!;
const original = new Map(
  sheet.cells.map((cell) => [
    `${sheet.rows.findIndex((axis) => axis.id === cell.rowId)}:${sheet.columns.findIndex((axis) => axis.id === cell.columnId)}`,
    cell,
  ]),
);
const colName = (index: number) => String.fromCharCode(65 + index);
const writes = new Map<string, CellWrite>();
const set = (row: number, col: number, style: Partial<SheetCellStyle>, raw?: string) => {
  const key = `${row}:${col}`,
    old = original.get(key),
    address = `${colName(col)}${row + 1}`;
  const current = writes.get(key);
  writes.set(key, {
    address,
    expectedRevision: old?.revision ?? 0,
    ...current,
    stylePatch: { ...current?.stylePatch, ...style },
    ...(raw === undefined ? {} : { raw }),
  });
};
for (let row = 0; row < 36; row++)
  for (let col = 0; col < 14; col++) {
    set(row, col, {
      fontSize: 12,
      fontFamily: "Microsoft YaHei",
      bg: "#ffffff",
      color: slate.slate12,
      bold: false,
      align: "left",
    });
  }
for (let col = 0; col < 14; col++) {
  set(0, col, { fontSize: 20, bold: true, color: slate.slate12, bg: "#ffffff" });
  set(1, col, { color: slate.slate11, bg: slate.slate2, fontSize: 12 });
  set(3, col, { bg: blue.blue3, color: blue.blue11, bold: true, align: "center" });
  set(12, col, {
    bg: blue.blue3,
    color: blue.blue11,
    bold: true,
    align: col === 0 ? "left" : "right",
  });
  set(13, col, { bg: slate.slate2, color: slate.slate11 });
  set(35, col, { bg: blue.blue3, color: blue.blue11, bold: true });
}
if (!original.get("0:0")?.raw) set(0, 0, {}, "2026 年度经营总览");
for (let row = 4; row <= 11; row++)
  for (let col = 0; col < 14; col++) {
    set(row, col, {
      bg: row % 2 ? slate.slate2 : "#ffffff",
      bold: col === 0 || col === 5,
      color: col === 5 ? blue.blue11 : slate.slate12,
      align: col === 0 ? "left" : col >= 10 ? "center" : "right",
    });
  }
const newMerges = [...sheet.merges];
const merge = (top: number, left: number, right: number) => {
  for (let col = left + 1; col <= right; col++)
    if (original.get(`${top}:${col}`)?.raw)
      throw new Error(`不能合并有数据的 ${colName(col)}${top + 1}`);
  if (
    newMerges.some(
      (item) => item.top <= top && item.bottom >= top && item.left <= right && item.right >= left,
    )
  )
    return;
  newMerges.push({ top, bottom: top, left, right });
};
const metrics = [
  { left: 0, right: 3, formula: '=CONCAT("年度营收  ",ROUND(F13,1)," 万元")' },
  { left: 4, right: 7, formula: '=CONCAT("目标达成  ",ROUND(H13*100,1),"%")' },
  { left: 8, right: 10, formula: '=CONCAT("达标区域  ",COUNTIF(L5:L12,"已达标")," / 8")' },
  { left: 11, right: 13, formula: '=CONCAT("同比均值  ",ROUND(J13*100,1),"%")' },
];
for (const metric of metrics) {
  merge(2, metric.left, metric.right);
  for (let col = metric.left; col <= metric.right; col++)
    set(2, col, { color: blue.blue11, bg: blue.blue2, bold: true, fontSize: 13 });
  if (!original.get(`2:${metric.left}`)?.raw) set(2, metric.left, {}, metric.formula);
}
for (let row = 15; row <= 24; row++) {
  for (let col = 0; col <= 5; col++)
    set(row, col, {
      bg: row === 15 ? blue.blue3 : row % 2 ? slate.slate2 : "#ffffff",
      color:
        row === 15
          ? blue.blue11
          : col === 1
            ? blue.blue11
            : col >= 2
              ? slate.slate11
              : slate.slate12,
      bold: row === 15 || col === 0,
      align: col === 1 ? "right" : "left",
    });
}
for (let col = 7; col <= 13; col++)
  set(15, col, { bg: blue.blue3, color: blue.blue11, bold: true });
for (let row = 16; row <= 21; row++) {
  for (let col = 7; col <= 11; col++)
    set(row, col, {
      bg: row % 2 ? slate.slate2 : "#ffffff",
      color: col === 7 ? slate.slate12 : col <= 9 ? blue.blue11 : slate.slate11,
      bold: col === 7,
    });
  merge(row, 8, row === 19 ? 11 : 9);
  if (row !== 19) merge(row, 10, 11);
}
for (let row = 25; row <= 32; row++) {
  set(row, 7, { bg: row % 2 ? slate.slate2 : "#ffffff", color: slate.slate12 });
  set(row, 8, { bg: row % 2 ? slate.slate2 : "#ffffff", color: blue.blue11, align: "right" });
}
for (let col = 7; col <= 8; col++) set(24, col, { bg: blue.blue3, color: blue.blue11, bold: true });
for (let col = 0; col <= 1; col++) set(28, col, { bg: blue.blue3, color: blue.blue11, bold: true });
for (let row = 29; row <= 32; row++) {
  set(row, 0, { bg: row % 2 ? slate.slate2 : "#ffffff" });
  set(row, 1, { bg: row % 2 ? slate.slate2 : "#ffffff", color: blue.blue11, align: "right" });
}
const compact = [
  ["年度营收", "=F13", "decimal1"],
  ["目标完成率", "=H13", "percent"],
  ["年度目标", "=G13", "decimal1"],
  ["需关注区域", '=COUNTIF(L5:L12,"需关注")', "integer"],
] as const;
merge(28, 3, 5);
if (!original.get("28:3")?.raw)
  set(28, 3, { bg: blue.blue3, color: blue.blue11, bold: true }, "经营摘要");
compact.forEach(([label, formula, format], i) => {
  const row = 29 + i;
  merge(row, 4, 5);
  if (!original.get(`${row}:3`)?.raw) set(row, 3, { color: slate.slate11 }, label);
  if (!original.get(`${row}:4`)?.raw)
    set(row, 4, { color: blue.blue11, bold: true, align: "right", numFmt: format }, formula);
});
const result = await api.writeCells(sheet.id, [...writes.values()]);
if (result.conflicts.length) throw new Error(`保存冲突：${JSON.stringify(result.conflicts)}`);
let revision = (await api.getWorksheet(sheet.id)).worksheet.revision;
const widths = [148, 80, 80, 80, 80, 104, 104, 96, 96, 92, 84, 100, 112, 132];
for (const [index, size] of widths.entries())
  revision = (
    await api.updateAxes(sheet.id, { op: "resize_col", index, size, expectedRevision: revision })
  ).worksheet.revision;
const heights = Array.from({ length: 36 }, (_, row) =>
  row === 0
    ? 46
    : row === 1
      ? 30
      : row === 2
        ? 38
        : row === 3
          ? 32
          : row < 12
            ? 32
            : row === 12
              ? 36
              : row === 14 || row === 33 || row === 34
                ? 14
                : row === 15 || row === 35
                  ? 34
                  : 30,
);
for (const [index, size] of heights.entries())
  revision = (
    await api.updateAxes(sheet.id, { op: "resize_row", index, size, expectedRevision: revision })
  ).worksheet.revision;
const y = 24 + heights.reduce((sum, size) => sum + size, 0) + 16;
const charts = (sheet.charts ?? []).map((chart, index) => ({
  ...chart,
  x: index === 1 ? 712 : 12,
  y: index < 2 ? y : y + 350,
  width: index < 2 ? 680 : 1380,
  height: 320,
  showValues: index === 1,
  showLegend: true,
}));
const validations = (sheet.validations ?? []).map((rule) => {
  if (rule.type !== "list") return rule;
  const colors: Record<string, string> = {
    已达标: green.green5,
    推进中: blue.blue5,
    需关注: orange.orange5,
    待跟进: slate.slate5,
    已完成: green.green5,
    高: red.red5,
    中: orange.orange5,
    低: green.green5,
  };
  return {
    ...rule,
    showColors: rule.showColors ?? true,
    optionColors: {
      ...Object.fromEntries(
        (rule.options ?? []).map((option) => [option, colors[option] ?? blue.blue5]),
      ),
      ...rule.optionColors,
    },
  };
});
const response = await fetch(`${url}/worksheets/${sheet.id}`, {
  method: "PATCH",
  headers,
  body: JSON.stringify({
    expectedRevision: revision,
    merges: newMerges,
    charts,
    validations,
    frozenRows: 4,
  }),
});
if (!response.ok) throw new Error(await response.text());
const after = await read();
const saved = after.sheets.find((item) => item.id === sheet.id)!;
const newValues = calculateWorkbook(after.sheets).get(sheet.id)!;
for (const [key, cell] of original) {
  const next = saved.cells.find(
    (item) => item.rowId === cell.rowId && item.columnId === cell.columnId,
  );
  if (cell.raw && next?.raw !== cell.raw) throw new Error(`原始内容变化：${key}`);
  if (cell.raw.startsWith("=") && JSON.stringify(oldValues[key]) !== JSON.stringify(newValues[key]))
    throw new Error(`原始公式结果变化：${key}`);
}
for (const [key, value] of Object.entries(newValues))
  if (value.kind === "error" && oldValues[key]?.kind !== "error")
    throw new Error(`新增公式错误：${key}`);
console.log(
  JSON.stringify({
    optimized: saved.title,
    preservedCells: original.size,
    charts: charts.length,
    originalFormulaResultsUnchanged: true,
    chartStartY: y,
  }),
);

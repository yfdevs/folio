import * as Y from "yjs";
import { Workbook, type SheetCellStyle } from "@zseven-w/sheet-sdk";
export type Cell = { raw: string; style?: SheetCellStyle };
export const address = (r: number, c: number): string => {
  let s = "";
  for (let n = c + 1; n; n = Math.floor((n - 1) / 26))
    s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s + (r + 1);
};
export function workbookFrom(doc: Y.Doc) {
  const sheets = [...doc.getMap<string>("sheets").entries()].sort(([a], [b]) => a.localeCompare(b));
  const wb = Workbook.create({
    sheets: (sheets.length ? sheets : [["main", "工作表1"]]).map(([id]) => ({
      name: id,
      rows: 100,
      cols: 26,
    })),
  });
  for (const [key, cell] of doc.getMap<Cell>("cells")) {
    const [id, a1] = key.split(":");
    if (wb.listSheets().includes(id)) wb.sheet(id).setCell(a1, cell.raw, cell.style);
  }
  return wb;
}
export function seed(doc: Y.Doc, revenue = false) {
  if (doc.getMap("sheets").size) return;
  doc.transact(() => {
    doc.getMap("sheets").set("main", revenue ? "Sheet1" : "项目预算");
    doc.getMap("meta").set("title", revenue ? "2026 年度营收与区域预算表" : "团队项目预算");
    if (revenue) {
      doc.getMap("meta").set("chart:main", "true");
      doc.getMap("meta").set("revenue:main", "true");
    }
    const rows = revenue
      ? [
          [
            "区域",
            "Q1 (万)",
            "Q2 (万)",
            "Q3 (万)",
            "Q4 (万)",
            "年度合计",
            "季度均值",
            "目标达成",
            "季度趋势",
          ],
          ["华东大区", "268", "312", "345", "396", "=SUM(B2:E2)", "=AVERAGE(B2:E2)", "1.14", ""],
          ["华北大区", "195", "218", "246", "278", "=SUM(B3:E3)", "=AVERAGE(B3:E3)", "1.06", ""],
          ["华南大区", "224", "256", "289", "334", "=SUM(B4:E4)", "=AVERAGE(B4:E4)", "1.18", ""],
          ["西南大区", "132", "148", "169", "194", "=SUM(B5:E5)", "=AVERAGE(B5:E5)", "1.03", ""],
          ["海外市场", "164", "210", "268", "342", "=SUM(B6:E6)", "=AVERAGE(B6:E6)", "1.26", ""],
          [
            "年度总计",
            "=SUM(B2:B6)",
            "=SUM(C2:C6)",
            "=SUM(D2:D6)",
            "=SUM(E2:E6)",
            "=SUM(F2:F6)",
            "=AVERAGE(G2:G6)",
            "=AVERAGE(H2:H6)",
            "",
          ],
        ]
      : [
          ["项目", "负责人", "数量", "单价", "小计", "进展"],
          ["界面设计", "林晓", "12", "800", "=C2*D2", "进行中"],
          ["前端开发", "陈默", "20", "1200", "=C3*D3", "进行中"],
          ["服务部署", "周宁", "3", "600", "=C4*D4", "已完成"],
          ["测试验收", "林晓", "8", "500", "=C5*D5", "待开始"],
          ["合计", "", "", "", "=SUM(E2:E5)", ""],
        ];
    rows.forEach((row, r) =>
      row.forEach((raw, c) =>
        doc.getMap<Cell>("cells").set(`main:${address(r, c)}`, {
          raw,
          style: revenue
            ? {
                bold: r === 0 || r === 6 || c === 0,
                bg: r === 0 ? "#f0f4ff" : r === 6 ? "#f5f6f7" : undefined,
                color: c === 5 && r > 0 ? "#164cff" : c === 7 && r > 0 ? "#008a1e" : "#1f2329",
                align: r === 0 ? "center" : c === 0 ? "left" : "right",
                numFmt:
                  r > 0 && c === 7 ? "percent" : r > 0 && c > 0 && c < 7 ? "#,##0.0" : undefined,
              }
            : r === 0
              ? { bold: true, bg: "#e8f3ee", color: "#155c47" }
              : r === 5
                ? { bold: true, bg: "#f0f4f2" }
                : undefined,
        }),
      ),
    );
  }, "seed");
}

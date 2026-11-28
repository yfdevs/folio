import type { SheetWorksheet, SheetCellStyle } from "@folio/ui/types";

/** A deterministic showcase; all formulas reference this worksheet's own cells. */
export function populateDemoWorksheet(sheet: SheetWorksheet) {
  const cells = new Map<string, SheetWorksheet["cells"][number]>();
  const set = (row: number, col: number, raw: string | number, style: SheetCellStyle = {}) => {
    cells.set(`${row}:${col}`, {
      rowId: sheet.rows[row].id,
      columnId: sheet.columns[col].id,
      raw: String(raw),
      style,
      revision: 1,
    });
  };
  const band = (
    row: number,
    left: number,
    right: number,
    text: string,
    bg = "#e6f4ff",
    color = "#0958d9",
    fontSize = 12,
  ) => {
    for (let col = left; col <= right; col++)
      set(row, col, col === left ? text : "", { bg, color, bold: true, fontSize, align: "left" });
    sheet.merges.push({ top: row, bottom: row, left, right });
  };
  const widths = [112, 88, 88, 88, 88, 108, 108, 100, 100, 100, 88, 92, 110, 132];
  sheet.columns.forEach((axis, col) => {
    axis.size = widths[col] ?? 105;
  });
  sheet.rows.forEach((axis) => {
    axis.size = 27;
  });
  sheet.rows[0].size = 44;
  sheet.rows[1].size = 30;
  sheet.rows[2].size = 12;
  sheet.rows[3].size = 32;
  band(0, 0, 13, "2026 年经营看板 · Folio示例", "#102a43", "#ffffff", 18);
  band(
    1,
    0,
    13,
    "演示数据｜营收单位：万元｜支持公式、条件格式、下拉验证、迷你图、图表与多人编辑",
    "#f0f7ff",
    "#52606d",
  );
  const headers = [
    "区域",
    "Q1",
    "Q2",
    "Q3",
    "Q4",
    "年度合计",
    "年度目标",
    "目标达成",
    "季度均值",
    "同比增长",
    "负责人",
    "状态",
    "更新日期",
    "季度趋势",
  ];
  headers.forEach((header, col) =>
    set(3, col, header, { bold: true, bg: "#e6f4ff", color: "#0958d9", align: "center" }),
  );
  const data: [string, number, number, number, number, number, number, string, string][] = [
    ["华东大区", 268, 312, 345, 396, 1200, 0.18, "林晓", "已达标"],
    ["华北大区", 195, 218, 246, 278, 1000, 0.08, "陈宇", "推进中"],
    ["华南大区", 224, 256, 289, 334, 1050, 0.22, "李悦", "已达标"],
    ["西南大区", 132, 148, 169, 194, 820, -0.06, "周宁", "需关注"],
    ["华中大区", 176, 192, 215, 238, 850, 0.12, "王涵", "推进中"],
    ["东北大区", 146, 138, 155, 172, 760, -0.03, "赵晨", "需关注"],
    ["西北大区", 98, 112, 137, 158, 520, 0.16, "孙琳", "推进中"],
    ["海外市场", 164, 210, 268, 342, 900, 0.31, "许哲", "已达标"],
  ];
  data.forEach(([region, q1, q2, q3, q4, target, growth, owner, status], index) => {
    const row = index + 4,
      n = row + 1;
    sheet.rows[row].size = 30;
    const values = [
      region,
      q1,
      q2,
      q3,
      q4,
      `=SUM(B${n}:E${n})`,
      target,
      `=F${n}/G${n}`,
      `=AVERAGE(B${n}:E${n})`,
      growth,
      owner,
      status,
      "2026-11-28",
      "",
    ];
    values.forEach((value, col) =>
      set(row, col, value, {
        bg: index % 2 ? "#f8fafc" : "#ffffff",
        bold: col === 0,
        color: col === 5 ? "#1677ff" : "#1f2329",
        align: col === 0 ? "left" : col >= 10 ? "center" : "right",
        numFmt: col === 7 || col === 9 ? "percent" : col >= 1 && col <= 8 ? "decimal1" : "general",
      }),
    );
  });
  const totals = [
    "年度总计",
    "=SUM(B5:B12)",
    "=SUM(C5:C12)",
    "=SUM(D5:D12)",
    "=SUM(E5:E12)",
    "=SUM(F5:F12)",
    "=SUM(G5:G12)",
    "=F13/G13",
    "=AVERAGE(I5:I12)",
    "=AVERAGE(J5:J12)",
    "8 位负责人",
    '=COUNTIF(L5:L12,"已达标")',
    "截至 11 月",
    "",
  ];
  totals.forEach((raw, col) =>
    set(12, col, raw, {
      bold: true,
      bg: "#f0f7ff",
      color: "#0958d9",
      align: col === 0 ? "left" : "right",
      numFmt: col === 7 || col === 9 ? "percent" : col >= 1 && col <= 8 ? "decimal1" : "general",
    }),
  );
  band(
    13,
    0,
    13,
    "试试看：拖选区域查看统计，点状态下拉切换；修改季度数据，合计与趋势会同步更新。",
    "#fafafa",
    "#697586",
  );
  band(15, 0, 5, "函数与数字格式");
  band(15, 7, 13, "数据验证与迷你图");
  const formulas = [
    ["SUM 求和", "=SUM(B5:E12)", "计算全部区域四个季度的总营收"],
    ["AVERAGE 平均值", "=AVERAGE(F5:F12)", "计算八个区域的年度平均营收"],
    ["MAX 最大值", "=MAX(F5:F12)", "找出年度营收最高值"],
    ["MIN 最小值", "=MIN(F5:F12)", "找出年度营收最低值"],
    ["COUNT 数值计数", "=COUNT(B5:E12)", "统计参与计算的季度数据数量"],
    ["COUNTIF 条件计数", '=COUNTIF(L5:L12,"已达标")', "统计已达标的区域数量"],
    ["SUMIF 条件求和", '=SUMIF(L5:L12,"已达标",F5:F12)', "汇总已达标区域的年度营收"],
    ["IF 条件判断", '=IF(H5>=1,"目标已完成","继续加油")', "根据目标达成率生成提示"],
    ["CONCAT 文本拼接", '=CONCAT(A5," · ",K5)', "把区域名称与负责人组合显示"],
  ];
  formulas.forEach(([name, formula, description], index) => {
    const row = 16 + index;
    set(row, 0, name, { bold: true, color: "#52606d", fontSize: 11 });
    set(row, 1, formula, {
      color: "#1677ff",
      numFmt: index === 4 || index === 5 ? "integer" : "general",
      align: "right",
    });
    band(row, 2, 5, description, "#ffffff", "#697586", 11);
  });
  const examples = [
    ["业务状态", "推进中"],
    ["跟进状态", "待跟进"],
    ["优先级", "高"],
    ["单元格样式", "可尝试 48 种预设色"],
    ["日期范围", "2026-11-28"],
    ["折扣比例", "0.85"],
  ];
  examples.forEach(([name, value], index) => {
    const row = 16 + index;
    set(row, 7, name, { bold: true, color: "#52606d" });
    set(row, 8, value, {
      bg: "#f0f7ff",
      color: "#0958d9",
      numFmt: index === 5 ? "percent" : "general",
    });
  });
  set(16, 10, "下拉选项", { color: "#697586" });
  set(17, 10, "下拉选项", { color: "#697586" });
  set(18, 10, "高 / 中 / 低", { color: "#697586" });
  set(20, 10, "2026 年内", { color: "#697586" });
  set(21, 10, "仅允许 0～1", { color: "#697586" });
  set(16, 12, "柱状迷你图", { color: "#697586", fontSize: 11 });
  set(17, 12, "盈亏迷你图", { color: "#697586", fontSize: 11 });
  band(24, 7, 8, "区域年度营收 · 图表数据");
  data.forEach((entry, index) => {
    set(index + 25, 7, entry[0]);
    set(index + 25, 8, `=F${index + 5}`, { numFmt: "decimal1", color: "#1677ff", align: "right" });
  });
  set(28, 0, "季度", { bold: true, bg: "#e6f4ff" });
  set(28, 1, "总营收", { bold: true, bg: "#e6f4ff" });
  ["B", "C", "D", "E"].forEach((col, index) => {
    set(index + 29, 0, `Q${index + 1}`);
    set(index + 29, 1, `=SUM(${col}5:${col}12)`, { numFmt: "decimal1", color: "#1677ff" });
  });
  band(35, 0, 13, "图表展示区｜可拖动标题移动、拖动右下角缩放；修改上方数据，图表实时更新。");
  sheet.frozenRows = 4;
  sheet.frozenCols = 0;
  sheet.filter = { enabled: false, headerRow: 3, rules: {} };
  sheet.validations = [
    {
      id: "demo-status",
      top: 4,
      bottom: 11,
      left: 11,
      right: 11,
      type: "list",
      options: ["已达标", "推进中", "需关注"],
      strict: true,
      hint: "请选择经营状态",
    },
    {
      id: "demo-workflow",
      top: 16,
      bottom: 17,
      left: 8,
      right: 8,
      type: "list",
      options: ["待跟进", "推进中", "已完成"],
      strict: true,
    },
    {
      id: "demo-priority",
      top: 18,
      bottom: 18,
      left: 8,
      right: 8,
      type: "list",
      options: ["高", "中", "低"],
      strict: true,
    },
    {
      id: "demo-date",
      top: 20,
      bottom: 20,
      left: 8,
      right: 8,
      type: "date",
      min: "2026-01-01",
      max: "2026-12-31",
      strict: true,
    },
    {
      id: "demo-ratio",
      top: 21,
      bottom: 21,
      left: 8,
      right: 8,
      type: "number",
      min: "0",
      max: "1",
      strict: true,
    },
  ];
  sheet.conditionalFormats = [
    {
      id: "demo-goal-ok",
      top: 4,
      bottom: 11,
      left: 7,
      right: 7,
      op: "gte",
      value1: "1",
      bg: "#f6ffed",
      color: "#389e0d",
      bold: true,
    },
    {
      id: "demo-goal-mid",
      top: 4,
      bottom: 11,
      left: 7,
      right: 7,
      op: "between",
      value1: ".8",
      value2: ".999999",
      bg: "#fffbe6",
      color: "#ad8b00",
    },
    {
      id: "demo-goal-low",
      top: 4,
      bottom: 11,
      left: 7,
      right: 7,
      op: "lt",
      value1: ".8",
      bg: "#fff1f0",
      color: "#cf1322",
      bold: true,
    },
    {
      id: "demo-growth-up",
      top: 4,
      bottom: 11,
      left: 9,
      right: 9,
      op: "gte",
      value1: "0",
      color: "#389e0d",
    },
    {
      id: "demo-growth-down",
      top: 4,
      bottom: 11,
      left: 9,
      right: 9,
      op: "lt",
      value1: "0",
      color: "#cf1322",
    },
  ];
  sheet.sparklines = data.map((_, index) => ({
    id: `demo-trend-${index}`,
    row: index + 4,
    col: 13,
    sourceTop: index + 4,
    sourceBottom: index + 4,
    sourceLeft: 1,
    sourceRight: 4,
    type: "line",
    color: "#1677ff",
    showMarkers: true,
  }));
  sheet.sparklines.push(
    {
      id: "demo-bar",
      row: 16,
      col: 13,
      sourceTop: 4,
      sourceBottom: 4,
      sourceLeft: 1,
      sourceRight: 4,
      type: "bar",
      color: "#1677ff",
    },
    {
      id: "demo-winloss",
      row: 17,
      col: 13,
      sourceTop: 4,
      sourceBottom: 11,
      sourceLeft: 9,
      sourceRight: 9,
      type: "winloss",
      color: "#52c41a",
      negativeColor: "#ff4d4f",
    },
  );
  sheet.charts = [
    {
      id: "demo-quarter-bars",
      title: "各区域季度营收对比（万元）",
      type: "column",
      top: 3,
      left: 0,
      bottom: 11,
      right: 4,
      headerRow: true,
      x: 20,
      y: 1060,
      width: 650,
      height: 340,
      showLegend: true,
      showValues: false,
    },
    {
      id: "demo-annual-pie",
      title: "各区域年度营收占比",
      type: "pie",
      top: 24,
      left: 7,
      bottom: 32,
      right: 8,
      headerRow: true,
      x: 700,
      y: 1060,
      width: 650,
      height: 340,
      showLegend: true,
      showValues: true,
    },
    {
      id: "demo-total-trend",
      title: "全年季度营收趋势（万元）",
      type: "line",
      top: 28,
      left: 0,
      bottom: 32,
      right: 1,
      headerRow: true,
      x: 20,
      y: 1430,
      width: 1330,
      height: 320,
      showLegend: true,
      showValues: true,
    },
  ];
  sheet.cells = [...cells.values()];
  return sheet;
}

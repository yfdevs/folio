import { createFolioClient, type CellWrite } from "../packages/client/src/index";
import type {
  SheetCellStyle,
  SheetDataValidation,
  SheetWorksheet,
} from "../packages/ui/src/lib/api";
import { calculateWorkbook } from "../packages/ui/src/pages/sheet/workbook-engine";
import { createRequire } from "node:module";
const { blue, slate, green, orange, red, purple, cyan } = createRequire(
  new URL("../packages/ui/package.json", import.meta.url),
)("@radix-ui/colors");

const room = process.argv[2];
if (!room) throw new Error("用法：pnpm exec tsx scripts/add-example-worksheets.ts <room>");
const baseUrl = "http://127.0.0.1:3001";
const api = createFolioClient({ baseUrl, room, userId: 1, name: "示例工作表" });
const original = await api.getWorkbook();
await api.createVersion("添加业务示例前");
const col = (index: number) => String.fromCharCode(65 + index);
const formulas: { sheet: string; address: string }[] = [];
const totals = new Map<string, number>();
const ids = new Map<string, number>();

async function patch(id: number, value: Record<string, unknown>) {
  const response = await fetch(`${baseUrl}/api/sheets/${original.nodeId}/worksheets/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", "X-Tongge-Room": room, "X-Jiange-User-Id": "1" },
    body: JSON.stringify(value),
  });
  if (!response.ok) throw new Error(await response.text());
  return response.json();
}

type SheetSpec = {
  title: string;
  subtitle: string;
  headers: string[];
  rows: (string | number)[][];
  widths: number[];
  numberCols?: number[];
  percentCols?: number[];
  totalCols: number[];
  lists?: { column: number; values: string[]; colors?: string[]; multiple?: boolean }[];
  summary: { label: string; formula: string }[];
  highlight?: {
    column: number;
    op: "eq" | "gt" | "lt";
    value: string;
    bg: string;
    color: string;
  }[];
};

async function add(spec: SheetSpec) {
  const existing = original.sheets.find((sheet) => sheet.title === spec.title);
  const totalRow = 6 + spec.rows.length;
  totals.set(spec.title, totalRow);
  if (existing) {
    ids.set(spec.title, existing.id);
    console.log(`保留已有工作表：${spec.title}`);
    return;
  }
  const created = await api.createWorksheet(spec.title);
  const id = created.worksheet.id;
  ids.set(spec.title, id);
  let sheet = (
    await api.resetWorksheet(id, {
      expectedRevision: created.worksheet.revision,
      rowCount: 65,
      columnCount: Math.max(14, spec.headers.length),
      template: "blank",
    })
  ).worksheet;
  for (const [index, size] of spec.widths.entries()) {
    sheet = (
      await api.updateAxes(id, { op: "resize_col", index, size, expectedRevision: sheet.revision })
    ).worksheet;
  }
  for (const [index, size] of [
    [0, 42],
    [1, 32],
    [2, 12],
    [3, 32],
  ] as const) {
    sheet = (
      await api.updateAxes(id, { op: "resize_row", index, size, expectedRevision: sheet.revision })
    ).worksheet;
  }
  const writes: CellWrite[] = [];
  const set = (row: number, column: number, raw: string | number, style: SheetCellStyle = {}) => {
    writes.push({
      address: `${col(column)}${row}`,
      raw,
      stylePatch: style as Record<string, unknown>,
    });
    if (typeof raw === "string" && raw.startsWith("="))
      formulas.push({ sheet: spec.title, address: `${col(column)}${row}` });
  };
  const band = (row: number, text: string, bg: string, color: string, size: number) => {
    spec.headers.forEach((_, column) =>
      set(row, column, column === 0 ? text : "", { bg, color, bold: row === 1, fontSize: size }),
    );
  };
  band(1, spec.title, slate.slate12, "#ffffff", 18);
  band(2, spec.subtitle, blue.blue2, slate.slate11, 12);
  spec.headers.forEach((header, column) =>
    set(4, column, header, { bg: blue.blue3, color: blue.blue11, bold: true, align: "center" }),
  );
  spec.rows.forEach((values, index) =>
    values.forEach((value, column) =>
      set(index + 5, column, value, {
        bg: index % 2 ? slate.slate2 : "#ffffff",
        color: slate.slate12,
        fontSize: 12,
        ...(spec.numberCols?.includes(column) ? { numFmt: "decimal2", align: "right" } : {}),
        ...(spec.percentCols?.includes(column) ? { numFmt: "percent", align: "right" } : {}),
      }),
    ),
  );
  spec.headers.forEach((_, column) =>
    set(
      totalRow,
      column,
      column === 0
        ? "合计"
        : spec.totalCols.includes(column)
          ? `=SUM(${col(column)}5:${col(column)}${spec.rows.length + 4})`
          : "",
      {
        bg: blue.blue3,
        color: blue.blue11,
        bold: true,
        ...(spec.totalCols.includes(column) ? { numFmt: "decimal2", align: "right" } : {}),
      },
    ),
  );
  const summaryHeader = totalRow + 3;
  set(summaryHeader, 0, "分类汇总", { bg: blue.blue3, color: blue.blue11, bold: true });
  set(summaryHeader, 1, "统计结果", { bg: blue.blue3, color: blue.blue11, bold: true });
  spec.summary.forEach((item, index) => {
    set(summaryHeader + index + 1, 0, item.label);
    set(summaryHeader + index + 1, 1, item.formula, {
      numFmt: "decimal2",
      color: blue.blue11,
      align: "right",
    });
  });
  const saved = await api.writeCells(id, writes);
  if (saved.conflicts.length) throw new Error(`${spec.title} 出现保存冲突`);
  const validations: SheetDataValidation[] = (spec.lists ?? []).map((list, index) => ({
    id: `example-list-${id}-${index}`,
    top: 4,
    bottom: spec.rows.length + 3,
    left: list.column,
    right: list.column,
    type: "list",
    strict: true,
    options: list.values,
    multiple: !!list.multiple,
    showColors: true,
    optionColors: Object.fromEntries(
      list.values.map((value, i) => [
        value,
        (list.colors ?? [blue.blue5, orange.orange5, green.green5, purple.purple5, cyan.cyan5])[
          i % (list.colors?.length ?? 5)
        ],
      ]),
    ),
  }));
  await patch(id, {
    frozenRows: 4,
    frozenCols: 1,
    merges: [0, 1].map((row) => ({
      top: row,
      bottom: row,
      left: 0,
      right: spec.headers.length - 1,
    })),
    filter: { enabled: true, headerRow: 3, rules: {} },
    validations,
    conditionalFormats: (spec.highlight ?? []).map((item, index) => ({
      id: `example-cf-${id}-${index}`,
      top: 4,
      bottom: spec.rows.length + 3,
      left: item.column,
      right: item.column,
      op: item.op,
      value1: item.value,
      bg: item.bg,
      color: item.color,
      bold: true,
    })),
    charts: [
      {
        id: `example-chart-${id}`,
        title: `${spec.title}分类汇总`,
        type: "column",
        top: summaryHeader - 1,
        bottom: summaryHeader + spec.summary.length - 1,
        left: 0,
        right: 1,
        headerRow: true,
        x: 20,
        y: Math.max(890, (summaryHeader + spec.summary.length + 2) * 27),
        width: 880,
        height: 300,
        showLegend: false,
        showValues: true,
      },
    ],
  });
  console.log(`已添加：${spec.title}，${spec.rows.length} 条记录`);
}

const people = ["林晓", "陈宇", "王悦", "赵宁"];
const projectTitles = [
  "需求访谈",
  "原型评审",
  "登录页设计",
  "权限接口",
  "表格联调",
  "移动端适配",
  "自动化测试",
  "数据迁移",
  "帮助文档",
  "性能检查",
  "客户验收",
  "上线回访",
];
const states = [
  "已完成",
  "已完成",
  "已完成",
  "进行中",
  "进行中",
  "待开始",
  "待开始",
  "进行中",
  "待验收",
  "进行中",
  "待验收",
  "待开始",
];
await add({
  title: "项目进度示例",
  subtitle: "状态支持彩色单选，协作标签支持多选；修改工时或完成率可查看风险变化。",
  headers: [
    "任务编号",
    "工作事项",
    "负责人",
    "优先级",
    "当前状态",
    "截止日期",
    "预计工时",
    "实际工时",
    "完成率",
    "协作标签",
    "工时风险",
    "备注",
  ],
  widths: [110, 160, 88, 90, 110, 116, 96, 96, 100, 180, 100, 180],
  numberCols: [6, 7],
  percentCols: [8],
  totalCols: [6, 7],
  rows: projectTitles.map((title, i) => [
    `TASK-${String(i + 1).padStart(3, "0")}`,
    title,
    people[i % 4],
    ["高", "中", "低"][i % 3],
    states[i],
    `2026-12-${String(i + 1).padStart(2, "0")}`,
    [8, 12, 16, 24][i % 4],
    [8, 10, 15, 28, 12, 0, 0, 9, 16, 20, 11, 0][i],
    [1, 1, 1, 0.65, 0.4, 0, 0, 0.3, 0.9, 0.6, 0.9, 0][i],
    ["设计\n研发", "研发\n测试", "设计", "运营\n研发"][i % 4],
    `=IF(I${i + 5}=1,"已完成",IF(H${i + 5}>G${i + 5},"超时","正常"))`,
    ["已完成评审", "需要跨部门协作", "关注本周交付"][i % 3],
  ]),
  lists: [
    { column: 3, values: ["高", "中", "低"], colors: [red.red5, orange.orange5, green.green5] },
    {
      column: 4,
      values: ["待开始", "进行中", "待验收", "已完成"],
      colors: [slate.slate5, blue.blue5, orange.orange5, green.green5],
    },
    { column: 9, values: ["设计", "研发", "测试", "运营"], multiple: true },
  ],
  summary: ["待开始", "进行中", "待验收", "已完成"].map((label) => ({
    label,
    formula: `=COUNTIF(E5:E16,"${label}")`,
  })),
  highlight: [{ column: 10, op: "eq", value: "超时", bg: red.red3, color: red.red11 }],
});

const regions = ["华东", "华南", "华北", "西南"];
await add({
  title: "订单销售示例",
  subtitle: "销售额、成本、毛利自动计算；下方按区域汇总，可筛选渠道和订单状态。",
  headers: [
    "订单编号",
    "下单日期",
    "销售区域",
    "客户",
    "产品",
    "销售渠道",
    "数量",
    "销售单价",
    "销售额",
    "成本金额",
    "毛利",
    "订单状态",
    "负责人",
  ],
  widths: [120, 116, 90, 150, 146, 100, 80, 110, 118, 118, 110, 110, 90],
  numberCols: [7, 8, 9, 10],
  totalCols: [6, 8, 9, 10],
  rows: Array.from({ length: 16 }, (_, i) => {
    const r = i + 5;
    return [
      `SO-2026-${String(i + 1).padStart(3, "0")}`,
      `2026-11-${String(i + 10).padStart(2, "0")}`,
      regions[i % 4],
      ["青禾设计工作室", "星河商贸", "远山科技", "知行教育"][i % 4],
      ["团队协作版", "项目管理包", "数据分析包", "企业服务包"][i % 4],
      ["官网", "渠道", "续费"][i % 3],
      [5, 12, 8, 20, 6][i % 5],
      [399, 699, 299, 1299][i % 4],
      `=G${r}*H${r}`,
      `=G${r}*${[180, 320, 120, 650][i % 4]}`,
      `=I${r}-J${r}`,
      ["已完成", "已发货", "待付款", "已完成"][i % 4],
      people[i % 4],
    ];
  }),
  lists: [
    { column: 2, values: regions },
    { column: 5, values: ["官网", "渠道", "续费"] },
    {
      column: 11,
      values: ["待付款", "已发货", "已完成", "已取消"],
      colors: [orange.orange5, blue.blue5, green.green5, slate.slate5],
    },
  ],
  summary: regions.map((label) => ({ label, formula: `=SUMIF(C5:C20,"${label}",I5:I20)` })),
  highlight: [{ column: 10, op: "gt", value: "5000", bg: green.green3, color: green.green11 }],
});

const categories = ["办公设备", "数码配件", "办公耗材", "会议用品"];
await add({
  title: "库存管理示例",
  subtitle: "现存库存＝期初＋入库－出库；低于安全库存会自动提示补货。",
  headers: [
    "商品编号",
    "商品名称",
    "商品分类",
    "存放仓库",
    "期初库存",
    "本期入库",
    "本期出库",
    "现存库存",
    "安全库存",
    "库存状态",
    "单位成本",
    "库存金额",
    "负责人",
  ],
  widths: [110, 152, 110, 100, 90, 90, 90, 96, 96, 108, 110, 120, 90],
  numberCols: [10, 11],
  totalCols: [4, 5, 6, 7, 11],
  rows: [
    "显示器",
    "扩展坞",
    "打印纸",
    "白板笔",
    "人体工学椅",
    "无线鼠标",
    "墨盒",
    "会议麦克风",
    "笔记本支架",
    "数据线",
    "文件夹",
    "摄像头",
  ].map((name, i) => {
    const r = i + 5;
    return [
      `SKU-${String(i + 1).padStart(3, "0")}`,
      name,
      categories[i % 4],
      ["上海仓", "杭州仓", "成都仓"][i % 3],
      [35, 60, 120, 40][i % 4],
      [10, 20, 5][i % 3],
      [40, 35, 110, 12, 32, 54, 20, 30, 32, 28, 105, 18][i],
      `=E${r}+F${r}-G${r}`,
      [15, 25, 40, 20][i % 4],
      `=IF(H${r}<I${r},"需补货","充足")`,
      [899, 219, 25, 12, 699, 89, 139, 459, 99, 29, 8, 299][i],
      `=H${r}*K${r}`,
      people[i % 4],
    ];
  }),
  lists: [
    { column: 2, values: categories },
    { column: 3, values: ["上海仓", "杭州仓", "成都仓"] },
  ],
  summary: categories.map((label) => ({ label, formula: `=SUMIF(C5:C16,"${label}",L5:L16)` })),
  highlight: [
    { column: 9, op: "eq", value: "需补货", bg: red.red3, color: red.red11 },
    { column: 9, op: "eq", value: "充足", bg: green.green3, color: green.green11 },
  ],
});

const departments = ["产品部", "研发部", "运营部", "销售部"];
await add({
  title: "费用报销示例",
  subtitle: "按部门汇总报销金额；发票、审批、付款状态可直接下拉选择，项目标签支持多选。",
  headers: [
    "报销编号",
    "申请日期",
    "申请人",
    "所属部门",
    "费用类型",
    "报销金额",
    "发票状态",
    "审批状态",
    "付款状态",
    "项目标签",
    "费用说明",
  ],
  widths: [120, 116, 90, 100, 108, 116, 110, 110, 110, 190, 220],
  numberCols: [5],
  totalCols: [5],
  rows: Array.from({ length: 14 }, (_, i) => [
    `EX-${String(i + 1).padStart(3, "0")}`,
    `2026-11-${String(i + 9).padStart(2, "0")}`,
    people[i % 4],
    departments[i % 4],
    ["差旅", "办公", "招待", "培训"][i % 4],
    [1280, 399, 680, 1599, 2580, 89, 430][i % 7],
    ["已上传", "待补充", "已核验"][i % 3],
    ["已通过", "审批中", "待提交", "已通过", "已退回"][i % 5],
    ["已付款", "待付款", "未付款"][i % 3],
    ["客户交付\n日常运营", "产品研发", "市场活动\n客户交付"][i % 3],
    ["异地客户拜访交通费", "团队办公物资采购", "项目沟通及材料费用", "岗位技能培训"][i % 4],
  ]),
  lists: [
    { column: 3, values: departments },
    { column: 4, values: ["差旅", "办公", "招待", "培训"] },
    {
      column: 6,
      values: ["待补充", "已上传", "已核验"],
      colors: [orange.orange5, blue.blue5, green.green5],
    },
    {
      column: 7,
      values: ["待提交", "审批中", "已通过", "已退回"],
      colors: [slate.slate5, blue.blue5, green.green5, red.red5],
    },
    {
      column: 8,
      values: ["未付款", "待付款", "已付款"],
      colors: [slate.slate5, orange.orange5, green.green5],
    },
    { column: 9, values: ["客户交付", "产品研发", "市场活动", "日常运营"], multiple: true },
  ],
  summary: departments.map((label) => ({ label, formula: `=SUMIF(D5:D18,"${label}",F5:F18)` })),
  highlight: [{ column: 5, op: "gt", value: "2000", bg: orange.orange3, color: orange.orange11 }],
});

await add({
  title: "示例总览",
  subtitle: "这里的指标跨工作表自动汇总。切换下方标签，尝试修改业务数据后再回来看结果。",
  headers: ["示例工作表", "核心指标", "汇总结果", "可以尝试", "展示能力"],
  widths: [164, 164, 150, 340, 340],
  numberCols: [2],
  totalCols: [],
  rows: [
    [
      "项目进度示例",
      "已完成任务数",
      "=COUNTIF('项目进度示例'!E5:E16,\"已完成\")",
      "将一项任务的状态改为已完成",
      "彩色单选、多选标签、COUNTIF、风险判断",
    ],
    [
      "订单销售示例",
      "销售总额",
      `='订单销售示例'!I${totals.get("订单销售示例")}`,
      "调整订单数量或销售单价",
      "乘法公式、SUM、SUMIF、区域图表",
    ],
    [
      "订单销售示例",
      "毛利总额",
      `='订单销售示例'!K${totals.get("订单销售示例")}`,
      "查看成本与毛利自动更新",
      "跨表引用、金额格式、条件高亮",
    ],
    [
      "库存管理示例",
      "库存总金额",
      `='库存管理示例'!L${totals.get("库存管理示例")}`,
      "增加某件商品的出库数量",
      "库存公式、IF、补货提醒、分类汇总",
    ],
    [
      "费用报销示例",
      "报销总金额",
      `='费用报销示例'!F${totals.get("费用报销示例")}`,
      "修改审批状态或费用金额",
      "多维下拉选项、多选标签、部门图表",
    ],
    [
      "费用报销示例",
      "已通过报销金额",
      "=SUMIF('费用报销示例'!H5:H18,\"已通过\",'费用报销示例'!F5:F18)",
      "将审批中的记录改为已通过",
      "跨工作表 SUMIF",
    ],
  ],
  summary: [
    { label: "销售总额", formula: `='订单销售示例'!I${totals.get("订单销售示例")}` },
    { label: "毛利总额", formula: `='订单销售示例'!K${totals.get("订单销售示例")}` },
    { label: "库存金额", formula: `='库存管理示例'!L${totals.get("库存管理示例")}` },
    { label: "报销金额", formula: `='费用报销示例'!F${totals.get("费用报销示例")}` },
  ],
});

const response = await fetch(`${baseUrl}/api/sheets/${original.nodeId}`, {
  headers: { "X-Tongge-Room": room, "X-Jiange-User-Id": "1" },
});
const saved = (await response.json()) as { sheets: SheetWorksheet[] };
const evaluated = calculateWorkbook(saved.sheets);
for (const formula of formulas) {
  const match = /^([A-Z]+)(\d+)$/.exec(formula.address)!;
  const column = match[1].charCodeAt(0) - 65;
  const value = evaluated.get(ids.get(formula.sheet)!)?.[`${Number(match[2]) - 1}:${column}`];
  if (!value || value.kind === "error")
    throw new Error(`公式检查失败：${formula.sheet}!${formula.address} ${JSON.stringify(value)}`);
}
console.log(
  JSON.stringify({
    sheets: [...ids.keys()],
    checkedFormulas: formulas.length,
    originalSheetsPreserved: original.sheets.every((sheet) =>
      saved.sheets.some((next) => next.id === sheet.id && next.title === sheet.title),
    ),
  }),
);

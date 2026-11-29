import type { SheetCellStyle, SheetWorksheet } from "../../lib/api";

export function formatSheetRefPrefix(title: string): string {
  if (/^[A-Za-z_\u4e00-\u9fa5][A-Za-z0-9_\u4e00-\u9fa5]*$/.test(title)) {
    return `${title}!`;
  }
  return `'${title.replace(/'/g, "''")}'!`;
}

export interface SheetTemplateCell {
  row: number;
  col: number;
  raw: string;
  style?: SheetCellStyle;
}

export interface SheetStarterTemplate {
  id: string;
  name: string;
  tag: string;
  description: string;
  accent: string;
  features: string[];
  widths: number[];
  cells: SheetTemplateCell[];
}

type TemplateSpec = Omit<SheetStarterTemplate, "cells"> & {
  headers: string[];
  rows: (string | number)[][];
  formats?: Record<number, SheetCellStyle["numFmt"]>;
};
function table(spec: TemplateSpec): SheetStarterTemplate {
  const { headers, rows, formats = {}, ...meta } = spec;
  return { ...meta, cells: [headers, ...rows].flatMap((row, rowIndex) => row.map((value, col) => ({
    row: rowIndex, col, raw: String(value), style: rowIndex === 0
      ? { bold: true, bg: spec.accent, color: "#ffffff", align: "left", borders: { bottom: true, color: spec.accent } }
      : { bg: rowIndex % 2 ? "#f8faf7" : "#ffffff", color: "#1f2329", ...(formats[col] ? { numFmt: formats[col], align: "right" as const } : {}), ...(String(value) === "合计" || rowIndex === rows.length && headers.some(header => header.includes("预算")) ? { bold: true } : {}) },
  }))) };
}

export const SHEET_STARTER_TEMPLATES: SheetStarterTemplate[] = [
  table({ id: "project-tracker", name: "项目进度与里程碑", tag: "项目协作", description: "从任务拆解到交付验收，跟踪负责人和完成进度。", accent: "#4C6D3F", features: ["任务分工", "完成率汇总", "冻结表头"], widths: [220, 110, 110, 130, 110, 110, 200],
    headers: ["任务 / 里程碑", "负责人", "优先级", "计划完成", "进度", "状态", "交付物 / 风险"], formats: { 4: "percent" }, rows: [
      ["需求梳理与范围确认", "产品负责人", "高", "待填写", 1, "已完成", "需求清单与验收边界"],
      ["关键流程与原型评审", "设计负责人", "高", "待填写", .75, "进行中", "交互原型与评审结论"],
      ["核心功能开发", "研发负责人", "高", "待填写", .4, "进行中", "功能实现与单元测试"],
      ["集成测试与问题修复", "测试负责人", "中", "待填写", .1, "未开始", "测试报告与遗留问题"],
      ["发布检查与交付验收", "项目负责人", "高", "待填写", 0, "未开始", "发布清单与交付确认"],
      ["项目复盘", "项目负责人", "中", "待填写", 0, "未开始", "经验与改进行动"],
      ["整体完成率", "", "", "", "=AVERAGE(E2:E7)", "", "根据各任务进度自动计算"],
    ] }),
  table({ id: "department-budget", name: "月度收支与预算", tag: "经营管理", description: "对照预算和实际支出，自动汇总结余与执行率。", accent: "#397B78", features: ["预算对比", "自动求和", "货币与百分比"], widths: [190, 140, 140, 140, 130, 200], formats: { 1: "currency", 2: "currency", 3: "currency", 4: "percent" },
    headers: ["费用类别", "预算金额", "实际支出", "预算结余", "执行率", "备注"], rows: [
      ["云服务与软件", 12000, 10200, "=B2-C2", "=IF(B2=0,0,C2/B2)", "订阅与基础设施"],
      ["市场与推广", 18000, 14500, "=B3-C3", "=IF(B3=0,0,C3/B3)", "内容投放与活动"],
      ["差旅与协作", 6000, 3200, "=B4-C4", "=IF(B4=0,0,C4/B4)", "交通、住宿与会议"],
      ["办公与设备", 8000, 4600, "=B5-C5", "=IF(B5=0,0,C5/B5)", "设备与办公耗材"],
      ["其他费用", 3000, 1200, "=B6-C6", "=IF(B6=0,0,C6/B6)", "预留机动费用"],
      ["合计", "=SUM(B2:B6)", "=SUM(C2:C6)", "=B7-C7", "=IF(B7=0,0,C7/B7)", "自动汇总"],
    ] }),
  table({ id: "sales-collection", name: "销售订单与回款", tag: "经营管理", description: "记录合同、已收款和待收余额，及时跟进回款。", accent: "#4D71AD", features: ["回款余额", "回款率", "订单台账"], widths: [130, 180, 140, 140, 140, 120, 170], formats: { 2: "currency", 3: "currency", 4: "currency", 5: "percent" },
    headers: ["订单编号", "客户 / 项目", "合同金额", "已回款", "待回款", "回款率", "下次跟进"], rows: [
      ["SO-001", "客户 A · 服务项目", 30000, 30000, "=C2-D2", "=IF(C2=0,0,D2/C2)", "已结清"],
      ["SO-002", "客户 B · 年度方案", 80000, 40000, "=C3-D3", "=IF(C3=0,0,D3/C3)", "确认二期付款时间"],
      ["SO-003", "客户 C · 定制交付", 50000, 15000, "=C4-D4", "=IF(C4=0,0,D4/C4)", "跟进验收节点"],
      ["SO-004", "客户 D · 咨询服务", 20000, 0, "=C5-D5", "=IF(C5=0,0,D5/C5)", "发送付款提醒"],
      ["合计", "", "=SUM(C2:C5)", "=SUM(D2:D5)", "=C6-D6", "=IF(C6=0,0,D6/C6)", ""],
    ] }),
  table({ id: "content-calendar", name: "内容发布排期", tag: "项目协作", description: "从选题到发布，串联渠道、负责人和效果复盘。", accent: "#8065A1", features: ["多渠道排期", "发布状态", "效果跟踪"], widths: [220, 130, 120, 130, 120, 150, 150],
    headers: ["选题 / 内容", "发布渠道", "负责人", "计划日期", "状态", "内容链接", "复盘指标"], rows: [
      ["产品使用指南", "公众号", "内容负责人", "周一", "撰写中", "待补充", "阅读与收藏"],
      ["客户案例访谈", "官方网站", "市场负责人", "周二", "待审核", "待补充", "访问与咨询"],
      ["一分钟功能演示", "视频平台", "设计负责人", "周三", "制作中", "待补充", "完播与互动"],
      ["常见问题答疑", "社群", "运营负责人", "周四", "待发布", "待补充", "参与与反馈"],
      ["本周产品更新", "多渠道", "产品负责人", "周五", "待选题", "待补充", "打开与点击"],
    ] }),
  table({ id: "inventory-restock", name: "库存与补货清单", tag: "经营管理", description: "计算可用库存，按安全库存自动提醒补货。", accent: "#A47838", features: ["安全库存", "补货提醒", "库存计算"], widths: [130, 190, 110, 110, 110, 120, 110, 130],
    headers: ["物料编号", "名称 / 规格", "当前库存", "待出库", "可用库存", "安全库存", "建议补货", "状态"], rows: [
      ["SKU-001", "笔记本 · A5", 120, 30, "=C2-D2", 50, "=MAX(F2-E2,0)", '=IF(E2<F2,"需补货","充足")'],
      ["SKU-002", "签字笔 · 黑色", 35, 20, "=C3-D3", 40, "=MAX(F3-E3,0)", '=IF(E3<F3,"需补货","充足")'],
      ["SKU-003", "包装盒 · 中号", 80, 55, "=C4-D4", 30, "=MAX(F4-E4,0)", '=IF(E4<F4,"需补货","充足")'],
      ["SKU-004", "标签纸 · 标准", 200, 60, "=C5-D5", 100, "=MAX(F5-E5,0)", '=IF(E5<F5,"需补货","充足")'],
    ] }),
  table({ id: "team-roster", name: "团队值班与交接", tag: "团队日常", description: "完整一周排班，明确主备班与交接记录。", accent: "#577B85", features: ["一周排班", "主备班分工", "交接记录"], widths: [110, 140, 140, 170, 120, 230],
    headers: ["日期", "主值班", "备班支持", "值班时段", "交接状态", "重点事项"], rows: [
      ...["周一", "周二", "周三", "周四", "周五", "周六", "周日"].map((day, i) => [day, `成员 ${i % 3 + 1}`, `成员 ${(i + 1) % 3 + 1}`, "09:00—18:00", "待交接", "填写需要关注的事项"]),
    ] }),
  table({ id: "travel-expenses", name: "差旅报销与费用", tag: "团队日常", description: "按行程记录费用、审批与报销状态，自动汇总待报销金额。", accent: "#577B85", features: ["费用明细", "报销差额", "金额汇总"], widths: [150, 130, 150, 130, 130, 130, 180], formats: { 3: "currency", 4: "currency", 5: "currency" },
    headers: ["行程 / 用途", "费用类别", "日期", "费用金额", "已报销", "待报销", "票据 / 审批"], rows: [
      ["客户现场调研", "交通", "待填写", 860, 860, "=D2-E2", "票据已归档"],
      ["客户现场调研", "住宿", "待填写", 560, 0, "=D3-E3", "待主管审批"],
      ["项目评审会议", "市内交通", "待填写", 120, 0, "=D4-E4", "待补充发票"],
      ["合计", "", "", "=SUM(D2:D4)", "=SUM(E2:E4)", "=SUM(F2:F4)", "核对票据后提交"],
    ] }),
  table({ id: "hiring-pipeline", name: "招聘面试与跟进", tag: "团队日常", description: "统一候选人阶段、面试安排和待办，避免遗漏反馈。", accent: "#8065A1", features: ["招聘阶段", "面试安排", "反馈跟进"], widths: [140, 160, 130, 130, 150, 200],
    headers: ["候选人", "目标岗位", "当前阶段", "跟进人", "下次沟通", "面试反馈 / 下一步"], rows: [
      ["候选人 A", "前端工程师", "初步沟通", "招聘负责人", "待填写", "确认经验与岗位期望"],
      ["候选人 B", "产品设计师", "专业面试", "设计负责人", "待填写", "补充作品集与项目过程"],
      ["候选人 C", "客户成功", "复试", "业务负责人", "待填写", "评估场景沟通与协作方式"],
      ["候选人 D", "测试工程师", "意向沟通", "招聘负责人", "待填写", "确认入职时间与流程"],
    ] }),
  table({ id: "customer-followup", name: "客户关系与跟进", tag: "经营管理", description: "记录客户阶段、机会金额和下一步，把沟通落实到行动。", accent: "#397B78", features: ["客户分层", "机会金额", "下次行动"], widths: [170, 140, 130, 140, 130, 220], formats: { 3: "currency" },
    headers: ["客户 / 机构", "需求场景", "合作阶段", "机会金额", "负责人", "下次行动 / 时间"], rows: [
      ["示例客户 A", "团队协作", "需求沟通", 20000, "销售负责人", "预约方案演示，确认参与人"],
      ["示例客户 B", "数据管理", "方案评估", 50000, "方案负责人", "梳理数据规模与使用边界"],
      ["示例客户 C", "知识沉淀", "试用跟进", 30000, "客户成功", "回访试用反馈与培训需求"],
      ["合计", "", "", "=SUM(D2:D4)", "", "金额为示例，可直接修改"],
    ] }),
  table({ id: "bug-tracker", name: "缺陷跟踪与验收", tag: "项目协作", description: "记录复现步骤、影响范围和修复进展，闭环回归验证。", accent: "#A47838", features: ["缺陷分级", "修复跟进", "回归验收"], widths: [110, 220, 100, 120, 130, 230],
    headers: ["缺陷编号", "问题描述", "严重程度", "负责人", "状态", "复现步骤 / 验收标准"], rows: [
      ["BUG-001", "长标题在窄屏下被遮挡", "中", "前端负责人", "待修复", "窄屏打开长标题；应截断并保留操作入口"],
      ["BUG-002", "重复提交出现重复记录", "高", "研发负责人", "处理中", "快速点击保存；应只产生一次有效提交"],
      ["BUG-003", "空列表提示不明确", "低", "设计负责人", "待回归", "清空列表；应显示原因与下一步操作"],
      ["BUG-004", "导出时数字格式丢失", "中", "测试负责人", "待验证", "导出含金额数据；应保留小数与单位"],
    ] }),
  table({ id: "learning-plan", name: "学习计划与阅读", tag: "个人成长", description: "拆分学习目标，按投入时长和实践成果记录进展。", accent: "#4C6D3F", features: ["学习进度", "时长统计", "实践输出"], widths: [200, 150, 130, 130, 120, 220], formats: { 4: "percent" },
    headers: ["主题 / 书目", "目标", "计划小时", "已投入小时", "投入进度", "笔记 / 实践成果"], rows: [
      ["数据分析基础", "完成核心章节", 12, 4, "=IF(C2=0,0,D2/C2)", "完成一次数据整理练习"],
      ["设计原则与案例", "整理五个案例", 8, 3, "=IF(C3=0,0,D3/C3)", "记录问题、方案与改进依据"],
      ["沟通与写作", "完成一次分享", 6, 2, "=IF(C4=0,0,D4/C4)", "输出一页结论与行动建议"],
      ["合计", "", "=SUM(C2:C4)", "=SUM(D2:D4)", "=IF(C5=0,0,D5/C5)", "进度仅表示时间投入"],
    ] }),
  table({ id: "event-planning", name: "活动筹备与预算", tag: "项目协作", description: "统筹活动物料、供应商、预算和准备进度。", accent: "#4D71AD", features: ["筹备分工", "费用差额", "执行检查"], widths: [170, 130, 140, 130, 130, 130, 200], formats: { 3: "currency", 4: "currency", 5: "currency" },
    headers: ["筹备事项", "负责人", "状态", "预算", "实际费用", "剩余预算", "交付 / 检查"], rows: [
      ["场地与设备", "行政负责人", "已确认", 5000, 4500, "=D2-E2", "核对场地容量与设备清单"],
      ["报名与宣传", "运营负责人", "进行中", 2000, 1200, "=D3-E3", "检查报名链接与通知文案"],
      ["物料与餐饮", "执行负责人", "待确认", 3000, 0, "=D4-E4", "按最终人数确认数量"],
      ["合计", "", "", "=SUM(D2:D4)", "=SUM(E2:E4)", "=SUM(F2:F4)", "活动前完成统一检查"],
    ] }),

];

/** Shared by previews and formula validation; constructing it never writes a live room. */
export function templateWorksheet(template: SheetStarterTemplate): SheetWorksheet {
  const rowCount = Math.max(...template.cells.map(cell => cell.row)) + 1;
  const colCount = Math.max(...template.cells.map(cell => cell.col)) + 1;
  return { id: 1, nodeId: 1, title: template.name, pos: 0, revision: 1, frozenRows: 1, frozenCols: 0, merges: [], filter: {},
    rows: Array.from({ length: rowCount }, (_, pos) => ({ id: pos + 1, pos })),
    columns: Array.from({ length: colCount }, (_, pos) => ({ id: pos + 1, pos, size: template.widths[pos] })),
    cells: template.cells.map(cell => ({ rowId: cell.row + 1, columnId: cell.col + 1, raw: cell.raw, style: cell.style, revision: 1 })),
  };
}

export const FORMULA_QUICK_LIST = [
  { name: "SUM", snippet: "=SUM()", summary: "计算区域或数值之和" },
  { name: "AVERAGE", snippet: "=AVERAGE()", summary: "计算算术平均值" },
  { name: "IF", snippet: "=IF(, , )", summary: "根据条件返回不同结果" },
  { name: "COUNT", snippet: "=COUNT()", summary: "统计数值单元格个数" },
  { name: "COUNTA", snippet: "=COUNTA()", summary: "统计非空单元格个数" },
  { name: "COUNTIF", snippet: "=COUNTIF(, )", summary: "按条件统计单元格数量" },
  { name: "SUMIF", snippet: "=SUMIF(, , )", summary: "按条件求和" },
  { name: "MAX", snippet: "=MAX()", summary: "返回最大值" },
  { name: "MIN", snippet: "=MIN()", summary: "返回最小值" },
  { name: "ROUND", snippet: "=ROUND(, 2)", summary: "按指定位数四舍五入" },
  { name: "CONCAT", snippet: "=CONCAT()", summary: "拼接多段文本或单元格" },
] as const;

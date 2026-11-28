import * as Y from 'yjs';
import { Workbook, type SheetCellStyle } from '@zseven-w/sheet-sdk';
export type Cell = { raw: string; style?: SheetCellStyle };
export const address = (r: number, c: number): string => { let s = ''; for (let n = c + 1; n; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + (n - 1) % 26) + s; return s + (r + 1); };
export function workbookFrom(doc: Y.Doc) {
  const sheets = [...doc.getMap<string>('sheets').entries()].sort(([a],[b]) => a.localeCompare(b));
  const wb = Workbook.create({ sheets: (sheets.length ? sheets : [['main', '工作表1']]).map(([id]) => ({ name: id, rows: 100, cols: 26 })) });
  for (const [key, cell] of doc.getMap<Cell>('cells')) {
    const [id, a1] = key.split(':');
    if (wb.listSheets().includes(id)) wb.sheet(id).setCell(a1, cell.raw, cell.style);
  }
  return wb;
}
export function seed(doc: Y.Doc) {
  if (doc.getMap('sheets').size) return;
  doc.transact(() => {
    doc.getMap('sheets').set('main', '项目预算'); doc.getMap('meta').set('title', '团队项目预算');
    const rows = [['项目','负责人','数量','单价','小计','进展'],['界面设计','林晓','12','800','=C2*D2','进行中'],['前端开发','陈默','20','1200','=C3*D3','进行中'],['服务部署','周宁','3','600','=C4*D4','已完成'],['测试验收','林晓','8','500','=C5*D5','待开始'],['合计','','','','=SUM(E2:E5)','']];
    rows.forEach((row,r) => row.forEach((raw,c) => doc.getMap<Cell>('cells').set(`main:${address(r,c)}`, { raw, style: r === 0 ? { bold: true, bg: '#e8f3ee', color: '#155c47' } : r === 5 ? { bold: true, bg: '#f0f4f2' } : undefined })));
  }, 'seed');
}

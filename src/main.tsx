import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import * as Y from 'yjs';
import { Workbook, type SheetCellStyle } from '@zseven-w/sheet-sdk';
import { Grid2X2, Download, Upload, Share2, Plus, Undo2, Redo2, Bold, Italic, AlignLeft, PaintBucket, FileSpreadsheet, Check, Search } from 'lucide-react';
import { address, workbookFrom, seed, type Cell } from './model';
import { connect, type User } from './sync';
import './style.css';
const params = new URLSearchParams(location.search);
let room = params.get('room');
if (!room || !/^[\w-]{1,64}$/.test(room)) { room = crypto.randomUUID(); params.set('room',room); history.replaceState(null,'',`?${params}`); }
const doc = new Y.Doc(), cells = doc.getMap<Cell>('cells'), sheets = doc.getMap<string>('sheets'), meta = doc.getMap<string>('meta');
const undo = new Y.UndoManager([cells, sheets, meta]);
const colors = ['#16735b','#7256b8','#c36727','#2874b0'];
const initialUser: User = { id: crypto.randomUUID(), name: localStorage.getItem('tongge-name') || `访客${Math.floor(Math.random()*900+100)}`, color: colors[Math.floor(Math.random()*colors.length)], cell:'A1', sheet:'main' };
function App() {
  const [version, bump] = useState(0), [status,setStatus] = useState('连接中'), [users,setUsers] = useState<User[]>([]), [user,setUser] = useState(initialUser);
  const [active,setActive] = useState('main'), [selected,setSelected] = useState([0,0]), [draft,setDraft] = useState(''), [editing,setEditing] = useState(false), [notice,setNotice] = useState(''), [query,setQuery] = useState('');
  const [ready,setReady] = useState(false), [rowCount,setRowCount] = useState(60), [colCount,setColCount] = useState(16);
  const sync = useRef<ReturnType<typeof connect> | null>(null), file = useRef<HTMLInputElement>(null), grid = useRef<HTMLDivElement>(null);
  const a1 = address(selected[0],selected[1]), key = `${active}:${a1}`, cell = cells.get(key);
  useEffect(() => { const refresh = () => bump(v=>v+1); doc.on('update',refresh); sync.current = connect(doc,room!,setStatus,setUsers,()=>{ seed(doc); setReady(true); }); return () => { doc.off('update',refresh); sync.current?.dispose(); }; },[]);
  useEffect(() => { sync.current?.sendPresence({ ...user, cell:a1, sheet:active }); },[user,a1,active,ready]);
  useEffect(() => { if (!editing) setDraft(cell?.raw || ''); },[key,version,editing]);
  const wb = useMemo(() => workbookFrom(doc),[version]);
  const entries = [...sheets.entries()].sort(([a],[b])=>a.localeCompare(b));
  const current = wb.listSheets().includes(active) ? wb.sheet(active) : undefined;
  function flash(message:string) { setNotice(message); setTimeout(()=>setNotice(''),3500); }
  function put(raw:string, at=key) { cells.set(at,{ ...cells.get(at),raw }); }
  function commit() { if (editing) { put(draft); setEditing(false); } }
  function select(r:number,c:number) { commit(); setSelected([r,c]); }
  function style(patch:SheetCellStyle) { cells.set(key,{ raw: cell?.raw || '', style:{ ...cell?.style,...patch } }); }
  function exportFile(csv=false) {
    try {
      const snapshot = wb.toSnapshot(); snapshot.sheets.forEach(s=>{ s.title=sheets.get(String(s.title)) || s.title; });
      const named = Workbook.fromSnapshot(snapshot.sheets,snapshot.definedNames);
      const data = csv ? '\ufeff'+named.toCsv(sheets.get(active)) : new Uint8Array(named.toXlsx());
      const url = URL.createObjectURL(new Blob([data],{type:csv?'text/csv;charset=utf-8':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
      const link = document.createElement('a'); link.href=url; link.download=`${meta.get('title') || '协作表格'}.${csv?'csv':'xlsx'}`; link.click(); setTimeout(()=>URL.revokeObjectURL(url),1000);
    } catch(e) { flash(`导出失败：${String(e)}`); }
  }
  async function importFile(f?:File) {
    if (!f) return; if (f.size > 5*1024*1024) { flash('请选择小于 5 MB 的文件'); return; }
    try {
      const imported = f.name.toLowerCase().endsWith('.csv') ? Workbook.fromCsv(await f.text()) : (await Workbook.fromXlsx(new Uint8Array(await f.arrayBuffer()))).workbook;
      const snapshot=imported.toSnapshot(); let first='';
      if (snapshot.sheets.some(s=>s.rows.length>1000 || s.columns.length>100)) throw new Error('当前版本支持最多 1000 行、100 列');
      doc.transact(()=>{ for (const s of snapshot.sheets) { const id=crypto.randomUUID(); first ||= id; sheets.set(id,s.title); for (const c of s.cells) { const r=s.rows.findIndex(x=>x.id===c.rowId), col=s.columns.findIndex(x=>x.id===c.columnId); if(r>=0&&col>=0) cells.set(`${id}:${address(r,col)}`,{raw:c.raw,style:c.style}); } } });
      setActive(first); setSelected([0,0]); setRowCount(Math.max(60,...snapshot.sheets.map(s=>s.rows.length))); setColCount(Math.max(16,...snapshot.sheets.map(s=>s.columns.length))); flash('已导入为新工作表；保留单元格内容与基础格式');
    } catch(e) { flash(`导入失败：${String(e)}`); } finally { if(file.current) file.current.value=''; }
  }
  const others=users.filter(u=>u.id!==user.id);
  return <div className="app">
    <aside><a className="brand" href={location.pathname}><Grid2X2 size={23}/><b>同格</b></a><div className="workspace">团队工作空间</div><div className="side-active"><FileSpreadsheet size={18}/> 协作表格</div><div className="side-note">让每一个想法，<br/>在同一张表里汇合。</div><a className="credit" href="https://github.com/ZSeven-W/jiange" target="_blank" rel="noreferrer">基于 Jiange SDK<br/>Copyright © ZSeven-W</a></aside>
    <main><header><div className="doc-icon"><FileSpreadsheet/></div><div className="doc-info"><input aria-label="文档名称" value={meta.get('title') || ''} placeholder="未命名表格" disabled={!ready} onChange={e=>meta.set('title',e.target.value)}/><div className="sync"><span className={status==='已同步'?'online':'offline'}/>{status}</div></div><div className="collaborators">{others.slice(0,3).map(u=><span title={`${u.name} · ${u.cell}`} style={{background:u.color}} key={u.id}>{u.name.slice(0,1)}</span>)}<button className="avatar" style={{background:user.color}} title="修改我的名字" onClick={()=>{const n=prompt('你的名字',user.name); if(n?.trim()){localStorage.setItem('tongge-name',n.trim());setUser({...user,name:n.trim().slice(0,30)});}}}>{user.name.slice(0,1)}</button><small>{others.length+1} 人在线</small></div><button className="primary" onClick={async()=>{try{await navigator.clipboard.writeText(location.href);flash('协作链接已复制，发给伙伴即可一起编辑');}catch{prompt('复制协作链接',location.href);}}}><Share2 size={16}/>邀请协作</button></header>
    <div className="menu"><span className="current-menu">开始</span><button onClick={()=>file.current?.click()}>导入 Excel</button><button onClick={()=>exportFile()}>导出 Excel</button><button onClick={()=>exportFile(true)}>导出 CSV</button><div className="search"><Search size={15}/><input aria-label="查找单元格内容" placeholder="查找表格内容" value={query} onChange={e=>setQuery(e.target.value)}/></div></div>
    <div className="toolbar"><button title="撤销" aria-label="撤销" disabled={!undo.canUndo()} onClick={()=>undo.undo()}><Undo2 size={17}/></button><button title="重做" aria-label="重做" disabled={!undo.canRedo()} onClick={()=>undo.redo()}><Redo2 size={17}/></button><i/><span className="font-name">微软雅黑</span><i/><button aria-label="加粗" className={cell?.style?.bold?'pressed':''} onClick={()=>style({bold:!cell?.style?.bold})}><Bold size={17}/></button><button aria-label="斜体" className={cell?.style?.italic?'pressed':''} onClick={()=>style({italic:!cell?.style?.italic})}><Italic size={17}/></button><label className="color" title="填充颜色"><PaintBucket size={17}/><input aria-label="填充颜色" type="color" value={cell?.style?.bg || '#ffffff'} onChange={e=>style({bg:e.target.value})}/></label><button aria-label="左对齐" onClick={()=>style({align:'left'})}><AlignLeft size={17}/></button><i/><select aria-label="数字格式" value={cell?.style?.numFmt || ''} onChange={e=>style({numFmt:e.target.value})}><option value="">常规格式</option><option value="currency">货币</option><option value="percent">百分比</option><option value="decimal2">两位小数</option></select><div className="toolbar-right"><Check size={14}/>自动保存</div></div>
    <div className="formula"><span>{a1}</span><em>fx</em><input aria-label="公式栏" disabled={!ready} value={draft} onChange={e=>{setEditing(true);setDraft(e.target.value);}} onBlur={commit} onKeyDown={e=>{if(e.key==='Enter'){commit();grid.current?.focus();} if(e.key==='Escape'){setEditing(false);setDraft(cell?.raw || '');}}}/></div>
    <div className="sheet-grid" ref={grid} tabIndex={0} role="grid" aria-label="协作电子表格" onPaste={e=>{if(editing)return; e.preventDefault(); const rows=e.clipboardData.getData('text/plain').replace(/\r/g,'').replace(/\n$/,'').split('\n');doc.transact(()=>rows.slice(0,1000-selected[0]).forEach((row,r)=>row.split('\t').slice(0,100-selected[1]).forEach((raw,c)=>put(raw,`${active}:${address(selected[0]+r,selected[1]+c)}`))));setRowCount(n=>Math.max(n,selected[0]+rows.length));}} onKeyDown={e=>{if(editing || (e.target as HTMLElement).tagName==='INPUT')return;const moves:Record<string,number[]>={ArrowDown:[1,0],ArrowUp:[-1,0],ArrowLeft:[0,-1],ArrowRight:[0,1],Tab:[0,e.shiftKey?-1:1],Enter:[1,0]};if(moves[e.key]){e.preventDefault();const [r,c]=moves[e.key];setSelected(([a,b])=>[Math.max(0,Math.min(rowCount-1,a+r)),Math.max(0,Math.min(colCount-1,b+c))]);}else if(e.key==='Delete'||e.key==='Backspace'){e.preventDefault();put('');}else if((e.ctrlKey||e.metaKey)&&e.key==='z'){e.preventDefault();e.shiftKey?undo.redo():undo.undo();}else if(e.key.length===1&&!e.ctrlKey&&!e.metaKey){setDraft(e.key);setEditing(true);e.preventDefault();}}}>
    {!ready?<div className="loading">正在连接协作空间…</div>:<table><thead><tr><th className="corner"/>{Array.from({length:colCount},(_,c)=><th key={c} className={selected[1]===c?'active-axis':''}>{address(0,c).replace('1','')}</th>)}</tr></thead><tbody>{Array.from({length:rowCount},(_,r)=><tr key={r}><th className={selected[0]===r?'active-axis':''}>{r+1}</th>{Array.from({length:colCount},(_,c)=>{const ref=address(r,c),data=cells.get(`${active}:${ref}`),sel=selected[0]===r&&selected[1]===c,peer=others.find(u=>u.cell===ref&&u.sheet===active);let value='';try{value=String(current?.getCell(ref).formatted || '');}catch{value=data?.raw || '';}return <td key={c} aria-label={ref} aria-selected={sel} className={`${sel?'selected':''} ${query&&value.toLowerCase().includes(query.toLowerCase())?'found':''}`} style={{backgroundColor:data?.style?.bg,color:data?.style?.color,fontWeight:data?.style?.bold?700:400,fontStyle:data?.style?.italic?'italic':undefined,textAlign:data?.style?.align || (value && !isNaN(Number(value))?'right':'left'),...(peer?{outline:`2px solid ${peer.color}`,outlineOffset:-2}:{} )}} onClick={()=>{select(r,c);grid.current?.focus();}} onDoubleClick={()=>{setDraft(data?.raw || '');setEditing(true);}}>{sel&&editing?<input autoFocus aria-label={`编辑 ${ref}`} value={draft} onChange={e=>setDraft(e.target.value)} onBlur={commit} onKeyDown={e=>{if(e.key==='Enter'){commit();setSelected([Math.min(rowCount-1,r+1),c]);grid.current?.focus();}if(e.key==='Escape'){setEditing(false);grid.current?.focus();}}}/>:value}{peer&&<span className="peer" style={{background:peer.color}}>{peer.name}</span>}</td>;})}</tr>)}</tbody></table>}</div>
    <div className="sheet-tabs"><button title="新建工作表" aria-label="新建工作表" disabled={!ready} onClick={()=>{const id=crypto.randomUUID();sheets.set(id,`工作表${sheets.size+1}`);setActive(id);setSelected([0,0]);}}><Plus size={18}/></button><i/>{entries.map(([id,name])=><button key={id} className={active===id?'active-tab':''} onClick={()=>{commit();setActive(id);setSelected([0,0]);}} onDoubleClick={()=>{const n=prompt('工作表名称',name);if(n?.trim())sheets.set(id,n.trim());}}>{name}</button>)}<button className="add-rows" onClick={()=>setRowCount(n=>Math.min(1000,n+50))}>增加 50 行</button></div>
    <footer><span>{ready?'就绪':'连接中'}<span className="footer-divider">|</span>双击编辑 · 支持粘贴 Excel 区域 · 输入 = 开始计算</span><span>{a1} <span className="footer-divider">|</span>100%</span></footer>
    </main><input hidden ref={file} type="file" accept=".xlsx,.csv" onChange={e=>void importFile(e.target.files?.[0])}/>{notice&&<div className="toast" role="status">{notice}</div>}
  </div>;
}
createRoot(document.getElementById('root')!).render(<App/>);

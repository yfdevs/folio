import { createServer } from 'node:http';
import { readFileSync, writeFileSync, mkdirSync, renameSync, existsSync } from 'node:fs';
import { resolve, extname } from 'node:path';
import { WebSocketServer, WebSocket } from 'ws';
import * as Y from 'yjs';

const dataDir = resolve(process.env.DATA_DIR || 'data');
mkdirSync(dataDir, { recursive: true });
type Room = { doc: Y.Doc; clients: Map<WebSocket, unknown>; path: string };
const rooms = new Map<string, Room>();
function getRoom(id: string): Room {
  const existing = rooms.get(id); if (existing) return existing;
  const doc = new Y.Doc(), path = resolve(dataDir, `${id}.bin`);
  if (existsSync(path)) Y.applyUpdate(doc, readFileSync(path));
  const room: Room = { doc, clients: new Map(), path };
  doc.on('update', (update: Uint8Array, origin: unknown) => {
    // Persist before broadcasting: a reported synced update has reached disk.
    writeFileSync(`${path}.tmp`, Y.encodeStateAsUpdate(doc)); renameSync(`${path}.tmp`, path);
    for (const client of room.clients.keys()) if (client !== origin && client.readyState === WebSocket.OPEN) client.send(update);
  });
  rooms.set(id, room); return room;
}
const mime: Record<string,string> = { '.html':'text/html; charset=utf-8', '.js':'text/javascript', '.css':'text/css', '.svg':'image/svg+xml' };
const server = createServer((req, res) => {
  if (req.url === '/health') { res.writeHead(200); res.end('ok'); return; }
  const root = resolve('dist');
  const pathname = new URL(req.url || '/', 'http://localhost').pathname;
  let file = resolve(root, '.' + decodeURIComponent(pathname));
  if (!file.startsWith(root + '\\') && !file.startsWith(root + '/')) file = resolve(root, 'index.html');
  if (!existsSync(file) || !extname(file)) file = resolve(root, 'index.html');
  try { res.writeHead(200, { 'Content-Type': mime[extname(file)] || 'application/octet-stream' }); res.end(readFileSync(file)); }
  catch { res.writeHead(404); res.end('Run npm run build, or use Vite on port 5173.'); }
});
const wss = new WebSocketServer({ server, path: '/sync', maxPayload: 8 * 1024 * 1024 });
function broadcastPresence(room: Room) {
  const message = JSON.stringify({ type: 'presence', users: [...room.clients.values()].filter(Boolean) });
  for (const client of room.clients.keys()) if (client.readyState === WebSocket.OPEN) client.send(message);
}
wss.on('connection', (ws, req) => {
  const id = new URL(req.url!, 'http://localhost').searchParams.get('room') || '';
  if (!/^[a-zA-Z0-9_-]{1,64}$/.test(id) || rooms.size >= 100 && !rooms.has(id)) { ws.close(1008, 'Invalid room or server full'); return; }
  const room = getRoom(id); room.clients.set(ws, null); ws.send(Y.encodeStateAsUpdate(room.doc));
  ws.on('message', (data, binary) => {
    try {
      if (binary) { Y.applyUpdate(room.doc, new Uint8Array(data as Buffer), ws); ws.send(JSON.stringify({ type: 'saved' })); }
      else {
        const p = JSON.parse(data.toString());
        if (p.type === 'presence') { room.clients.set(ws, { id: String(p.id).slice(0,80), name: String(p.name).slice(0,30), cell: String(p.cell).slice(0,20), sheet: String(p.sheet).slice(0,80), color: /^#[0-9a-f]{6}$/i.test(p.color) ? p.color : '#16735b' }); broadcastPresence(room); }
      }
    } catch { ws.close(1008, 'Invalid update'); }
  });
  ws.on('close', () => { room.clients.delete(ws); broadcastPresence(room); if (!room.clients.size) { room.doc.destroy(); rooms.delete(id); } });
  ws.on('error', () => ws.close());
});
const port = Number(process.env.PORT || 3001);
server.listen(port, '0.0.0.0', () => console.log(`Collaboration server http://localhost:${port}`));

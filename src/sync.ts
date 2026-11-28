import * as Y from 'yjs';
import { IndexeddbPersistence } from 'y-indexeddb';
export type User = { id: string; name: string; color: string; cell: string; sheet: string };
export function connect(doc: Y.Doc, room: string, onStatus: (s: string) => void, onUsers: (users: User[]) => void, onReady: () => void) {
  const persistence = new IndexeddbPersistence(`tongge-${room}`, doc);
  let socket: WebSocket, disposed = false, timer: ReturnType<typeof setTimeout>, presence: User | undefined;
  const sendPresence = (user: User) => { presence = user; if (socket?.readyState === 1) socket.send(JSON.stringify({ type: 'presence', ...user })); };
  const update = (bytes: Uint8Array, origin: unknown) => { if (origin === 'remote') return; onStatus('等待同步'); if (socket?.readyState === 1) socket.send(bytes); };
  doc.on('update', update);
  function open() {
    onStatus('连接中'); socket = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/sync?room=${room}`); socket.binaryType = 'arraybuffer';
    socket.onmessage = async event => {
      if (typeof event.data === 'string') { const p = JSON.parse(event.data); if (p.type === 'presence') onUsers(p.users); if (p.type === 'saved') onStatus('已同步'); return; }
      await persistence.whenSynced;
      if (disposed || socket.readyState !== 1) return;
      Y.applyUpdate(doc, new Uint8Array(event.data), 'remote');
      onReady(); socket.send(Y.encodeStateAsUpdate(doc)); if (presence) sendPresence(presence);
    };
    socket.onclose = () => { onStatus('离线 · 修改保存在此设备'); onUsers([]); if (!disposed) timer = setTimeout(open, 1800); };
    socket.onerror = () => socket.close();
  }
  open();
  return { sendPresence, dispose: () => { disposed = true; clearTimeout(timer); doc.off('update', update); socket.close(); void persistence.destroy(); } };
}

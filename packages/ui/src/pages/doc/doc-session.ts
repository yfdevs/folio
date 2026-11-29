import { textReplacement } from "@folio/core";
import {
  Awareness,
  applyAwarenessUpdate,
  encodeAwarenessUpdate,
  removeAwarenessStates,
} from "y-protocols/awareness";
import * as Y from "yjs";
import { DocCache } from "./doc-cache";

export interface DocPeer {
  userId: number;
  name: string;
}
export interface DocConnectionState {
  ready: boolean;
  deleted?: boolean;
  status: "connecting" | "saved" | "saving" | "offline" | "error";
  users: DocPeer[];
  durable: boolean;
}

/** Raw Yjs updates are acknowledged only after the server's atomic disk write. */
export class DocSession {
  readonly doc = new Y.Doc();
  readonly awareness = new Awareness(this.doc);
  state: DocConnectionState = { ready: false, status: "connecting", users: [], durable: true };
  private persistence: DocCache;
  private socket?: WebSocket;
  private timer?: ReturnType<typeof setTimeout>;
  private disposed = false;
  private synchronized = false;
  private pending = 0;
  private listeners = new Set<() => void>();
  private remote = {};
  private attempt = 0;
  constructor(
    readonly room: string,
    readonly userId: number,
    public name: string,
  ) {
    this.persistence = new DocCache(this.doc, `${userId}:${room}`, () =>
      this.update({ durable: false }),
    );
    const initialize = () => {
      if (this.disposed) return;
      this.update({ ready: this.doc.getXmlFragment("document-body").length > 0 });
      this.connect();
    };
    void this.persistence.load().then(initialize);
    this.doc.on("update", this.changed);
    this.awareness.on("update", this.awarenessChanged);
    window.addEventListener("online", this.online);
    window.addEventListener("beforeunload", this.beforeUnload);
  }
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
  private update(patch: Partial<DocConnectionState>) {
    this.state = { ...this.state, ...patch };
    for (const listener of this.listeners) listener();
  }
  private beforeUnload = (event: BeforeUnloadEvent) => {
    if (this.pending || this.state.status === "offline" || this.state.status === "saving")
      event.preventDefault();
  };
  private online = () => {
    if (!this.socket || this.socket.readyState === WebSocket.CLOSED) {
      clearTimeout(this.timer);
      this.connect();
    }
  };
  private changed = (update: Uint8Array, origin: unknown) => {
    if (origin === this.remote || origin === this.persistence.origin) return;
    this.persistence.setPending(true);
    if (this.synchronized && this.socket?.readyState === WebSocket.OPEN) {
      this.pending++;
      this.socket.send(new Uint8Array(update).buffer);
      this.update({ status: "saving" });
    } else this.update({ status: "offline" });
  };
  private awarenessChanged = (_changes: unknown, origin: unknown) => {
    if (origin === this.remote || this.socket?.readyState !== WebSocket.OPEN) return;
    this.socket.send(
      JSON.stringify({
        type: "awareness",
        clientId: this.doc.clientID,
        update: Array.from(encodeAwarenessUpdate(this.awareness, [this.doc.clientID])),
      }),
    );
  };
  private connect() {
    if (this.disposed || this.state.deleted) return;
    this.synchronized = false;
    const url = new URL(`/api/documents/${encodeURIComponent(this.room)}/ws`, location.href);
    url.protocol = location.protocol === "https:" ? "wss:" : "ws:";
    url.searchParams.set("userId", String(this.userId));
    url.searchParams.set("name", this.name);
    const socket = (this.socket = new WebSocket(url));
    socket.binaryType = "arraybuffer";
    socket.onopen = () => this.awarenessChanged(null, null);
    socket.onmessage = (event) => {
      if (this.disposed || socket !== this.socket) return;
      try {
        if (event.data instanceof ArrayBuffer) {
          Y.applyUpdate(this.doc, new Uint8Array(event.data), this.remote);
          if (!this.synchronized) {
            this.synchronized = true;
            this.attempt = 0;
            this.pending = 1;
            socket.send(
              new Uint8Array(
                Y.encodeStateAsUpdate(
                  this.doc,
                  Y.encodeStateVectorFromUpdate(new Uint8Array(event.data)),
                ),
              ).buffer,
            );
            this.update({ ready: true, status: "saving" });
          }
        } else {
          const message = JSON.parse(event.data);
          if (message.type === "awareness")
            applyAwarenessUpdate(this.awareness, new Uint8Array(message.update), this.remote);
          if (message.type === "remove-awareness")
            removeAwarenessStates(this.awareness, message.clients, this.remote);
          if (message.type === "saved") {
            this.pending = Math.max(0, this.pending - 1);
            if (!this.pending) this.persistence.setPending(false);
            this.update({ status: this.pending ? "saving" : "saved" });
          }
          if (message.type === "presence") this.update({ users: message.users });
        }
      } catch {
        this.update({ status: "error" });
        socket.close();
      }
    };
    socket.onclose = (event) => {
      if (event.code === 4004) {
        this.update({ deleted: true, status: "error", users: [] });
        window.dispatchEvent(new Event("folio-resource-status"));
        return;
      }
      if (this.disposed) return;
      this.synchronized = false;
      removeAwarenessStates(
        this.awareness,
        [...this.awareness.getStates().keys()].filter((id) => id !== this.doc.clientID),
        this.remote,
      );
      this.update({ status: "offline", users: [] });
      this.timer = setTimeout(() => this.connect(), Math.min(15000, 1000 * 2 ** this.attempt++));
    };
    socket.onerror = () => socket.close();
  }
  rename(name: string) {
    if (this.name === name) return;
    this.name = name;
    this.awareness.setLocalStateField("user", { ...this.awareness.getLocalState()?.user, name });
    this.socket?.close();
  }
  async destroy() {
    this.disposed = true;
    clearTimeout(this.timer);
    window.removeEventListener("online", this.online);
    window.removeEventListener("beforeunload", this.beforeUnload);
    this.doc.off("update", this.changed);
    this.awareness.destroy();
    this.socket?.close();
    await this.persistence.destroy();
    this.doc.destroy();
  }
}

/** Change only the differing characters so simultaneous title edits can merge. */
export function replaceYText(text: Y.Text, value: string) {
  const change = textReplacement(text.toJSON(), value);
  text.doc?.transact(() => {
    text.delete(change.start, change.deleteCount);
    text.insert(change.start, change.insert);
  });
}

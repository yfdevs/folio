import * as Y from "yjs";

interface CachedDoc {
  key: string;
  savedAt: number;
  state: ArrayBuffer;
  pending: boolean;
}
function completed(transaction: IDBTransaction) {
  return new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onabort = () => reject(transaction.error || new Error("本地缓存写入失败"));
    transaction.onerror = () => reject(transaction.error || new Error("本地缓存不可用"));
  });
}

/** Bounded, account/room-scoped snapshots. Cache errors never block online editing. */
export class DocCache {
  readonly origin = {};
  private db?: IDBDatabase;
  private timer?: ReturnType<typeof setTimeout>;
  private dirty = false;
  private pending = false;
  private writing?: Promise<void>;
  private closed = false;
  constructor(
    private doc: Y.Doc,
    private key: string,
    private failed: () => void,
  ) {}
  async load() {
    try {
      this.db = await new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open("folio-documents-v1", 1);
        request.onupgradeneeded = () =>
          request.result.createObjectStore("snapshots", { keyPath: "key" });
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
        request.onblocked = () => reject(new Error("本地缓存被占用"));
      });
      if (this.closed) {
        this.db.close();
        return;
      }
      const transaction = this.db.transaction("snapshots", "readonly");
      const result = await new Promise<CachedDoc | undefined>((resolve, reject) => {
        const request = transaction.objectStore("snapshots").get(this.key);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      if (this.closed) return;
      if (result) {
        this.pending = result.pending === true;
        Y.applyUpdate(this.doc, new Uint8Array(result.state), this.origin);
      }
      this.doc.on("update", this.changed);
    } catch {
      this.failed();
      this.db?.close();
      this.db = undefined;
    }
  }
  setPending(pending: boolean) {
    this.pending = pending;
    this.changed();
  }
  private changed = () => {
    if (this.closed || !this.db) return;
    this.dirty = true;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.flush(), 150);
  };
  async flush(): Promise<void> {
    clearTimeout(this.timer);
    if (this.writing) {
      await this.writing;
      if (this.dirty) return this.flush();
      return;
    }
    if (!this.db || !this.dirty) return;
    this.dirty = false;
    this.writing = (async () => {
      try {
        const state = new Uint8Array(Y.encodeStateAsUpdate(this.doc)).buffer;
        const transaction = this.db!.transaction("snapshots", "readwrite");
        const done = completed(transaction);
        const store = transaction.objectStore("snapshots");
        store.put({
          key: this.key,
          savedAt: Date.now(),
          state,
          pending: this.pending,
        } satisfies CachedDoc);
        const request = store.getAll();
        request.onsuccess = () => {
          const others = (request.result as CachedDoc[])
            .filter((item) => item.key !== this.key && !item.pending)
            .sort((a, b) => b.savedAt - a.savedAt);
          let total = state.byteLength;
          for (let index = 0; index < others.length; index++) {
            total += others[index].state.byteLength;
            if (index >= 19 || total > 20 * 1024 * 1024) store.delete(others[index].key);
          }
        };
        await done;
      } catch {
        this.failed();
        this.db?.close();
        this.db = undefined;
      }
    })();
    await this.writing;
    this.writing = undefined;
  }
  async destroy() {
    this.closed = true;
    this.doc.off("update", this.changed);
    await this.flush();
    this.db?.close();
  }
}

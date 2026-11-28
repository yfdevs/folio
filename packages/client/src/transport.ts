import type { ClientOptions } from "./types";

export class ClientApiError extends Error {
  constructor(
    public status: number,
    public payload: { error?: string; message?: string },
  ) {
    super(payload.message ?? `Folio 接口请求失败 (${status})`);
  }
}

export function createTransport(options: ClientOptions) {
  if (!/^[\w-]{1,64}$/.test(options.room)) throw new Error("无效的 room");
  const root = options.baseUrl.replace(/\/$/, "") + `/api/v1/rooms/${options.room}`;
  const transport = options.fetch ?? globalThis.fetch;
  async function request<T>(path: string, method = "GET", data?: unknown): Promise<T> {
    const init: RequestInit = {
      method,
      headers: {
        "Content-Type": "application/json",
        "X-Folio-User-Id": String(options.userId ?? 1),
        "X-Folio-Name": encodeURIComponent(options.name ?? "程序调用"),
      },
      signal: AbortSignal.timeout(options.timeoutMs ?? 30000),
    };
    if (method !== "GET" && data !== undefined) init.body = JSON.stringify(data);
    const response = await transport(root + path, init);
    const result = await response.json();
    if (!response.ok) throw new ClientApiError(response.status, result);
    return result as T;
  }
  return request;
}

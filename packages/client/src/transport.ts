import type { ClientOptions, ConnectionOptions } from "./types";

export class ApiError extends Error {
  constructor(
    public status: number,
    public payload: { error?: string; message?: string },
  ) {
    super(payload.message ?? `接口请求失败 (${status})`);
    this.name = "ApiError";
  }
}

export function createTransport(options: ClientOptions) {
  const id = options.documentId ?? options.room;
  if (!id || !/^[\w-]{1,64}$/.test(id))
    throw new Error(options.documentId === undefined ? "无效的 room" : "文档标识无效");
  return createRequest({
    ...options,
    baseUrl:
      options.baseUrl.replace(/\/$/, "") +
      `/api/v1/${options.documentId === undefined ? "rooms" : "documents"}/${id}`,
  });
}

export function createRequest(
  options: ConnectionOptions,
  extraHeaders: Record<string, string> = {},
) {
  const root = options.baseUrl.replace(/\/$/, "");
  const transport = options.fetch ?? globalThis.fetch;
  async function request<T>(
    path: string,
    method = "GET",
    data?: unknown,
    headers?: Record<string, string>,
  ): Promise<T> {
    const init: RequestInit = {
      method,
      headers: {
        "Content-Type": "application/json",
        "X-User-Id": String(options.userId ?? 1),
        "X-User-Name": encodeURIComponent(options.name ?? "程序调用"),
        ...extraHeaders,
        ...headers,
      },
      signal: AbortSignal.timeout(options.timeoutMs ?? 30000),
    };
    if (method !== "GET" && data !== undefined) init.body = JSON.stringify(data);
    const response = await transport(root + path, init);
    const result = await response.json();
    if (!response.ok) throw new ApiError(response.status, result);
    return result as T;
  }
  return request;
}

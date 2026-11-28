import type { SheetSnapshot, SheetVersionMeta, SheetCellHistoryEntry, SheetDefinedNameRecord } from "@folio/core/sheet";
export type { SheetVersionMeta, SheetCellHistoryEntry, SheetDefinedNameRecord } from "@folio/core/sheet";
import { request } from "./http";

function sheetHistoryHeaders(userId: number): Record<string, string> {
  return {
    "X-Jiange-User-Id": String(userId),
    "X-Jiange-Sheet-Version": "1",
  };
}

async function sheetHistoryRequest<T>(
  method: string,
  path: string,
  userId: number,
  body?: unknown,
  signal?: AbortSignal,
): Promise<T> {
  return request<T>(method, path, body, signal, sheetHistoryHeaders(userId));
}

export const sheetHistoryApi = {
  listVersions: (sheetId: number, userId: number, signal?: AbortSignal) =>
    sheetHistoryRequest<{ versions: SheetVersionMeta[] }>(
      "GET",
      `/api/sheets/${sheetId}/versions`,
      userId,
      undefined,
      signal,
    ),

  createVersion: (sheetId: number, userId: number, label: string) =>
    sheetHistoryRequest<{ version: SheetVersionMeta }>(
      "POST",
      `/api/sheets/${sheetId}/versions`,
      userId,
      { label },
    ),

  restoreVersion: (sheetId: number, userId: number, versionId: number) =>
    sheetHistoryRequest<SheetSnapshot>(
      "POST",
      `/api/sheets/${sheetId}/versions/${versionId}/restore`,
      userId,
    ),

  listCellHistory: (
    sheetId: number,
    userId: number,
    worksheetId: number,
    row: number,
    col: number,
    limit = 50,
    signal?: AbortSignal,
  ) => {
    const params = new URLSearchParams({
      worksheetId: String(worksheetId),
      row: String(row),
      col: String(col),
      limit: String(limit),
    });
    return sheetHistoryRequest<{ entries: SheetCellHistoryEntry[] }>(
      "GET",
      `/api/sheets/${sheetId}/cell-history?${params.toString()}`,
      userId,
      undefined,
      signal,
    );
  },

  getDefinedNames: (sheetId: number, userId: number, signal?: AbortSignal) =>
    sheetHistoryRequest<{ definedNames: SheetDefinedNameRecord[] }>(
      "GET",
      `/api/sheets/${sheetId}/defined-names`,
      userId,
      undefined,
      signal,
    ),

  saveDefinedNames: (
    sheetId: number,
    userId: number,
    definedNames: readonly SheetDefinedNameRecord[],
  ) =>
    sheetHistoryRequest<{ definedNames: SheetDefinedNameRecord[] }>(
      "PUT",
      `/api/sheets/${sheetId}/defined-names`,
      userId,
      { definedNames },
    ),
};

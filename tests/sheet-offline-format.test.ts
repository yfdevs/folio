import { expect, test } from "vite-plus/test";
import {
  queueSheetOfflineCells,
  flushSheetOfflineCells,
} from "../packages/ui/src/lib/offline-collab";

test("offline replay excludes cached content for style-only writes and combines subsequent value changes", async () => {
  const write = {
    row: 0,
    col: 0,
    rowId: 10,
    columnId: 20,
    raw: "cached",
    style: { bold: true },
    formatOnly: true,
    expectedRevision: 3,
  };
  await queueSheetOfflineCells(1234, 1234, { worksheetId: 1, edits: [write], updatedAt: 1 });
  const payloads: { cells: Record<string, unknown>[] }[] = [];
  const fetcher = async (_url: string, init?: RequestInit) => {
    if (typeof init?.body !== "string") throw new Error("Expected JSON request body");
    payloads.push(JSON.parse(init.body));
    return { ok: true, status: 200, statusText: "OK", json: async () => ({}) };
  };
  expect((await flushSheetOfflineCells(1234, 1234, fetcher)).cellsFlushed).toBe(1);
  expect(payloads[0].cells[0]).not.toHaveProperty("raw");
  expect(payloads[0].cells[0].style).toEqual({ bold: true });
  await queueSheetOfflineCells(1234, 1234, {
    worksheetId: 1,
    edits: [{ ...write, raw: "new value", formatOnly: false }],
    updatedAt: 2,
  });
  await queueSheetOfflineCells(1234, 1234, {
    worksheetId: 1,
    edits: [{ ...write, style: {}, expectedRevision: 9 }],
    updatedAt: 3,
  });
  await flushSheetOfflineCells(1234, 1234, fetcher);
  expect(payloads[1].cells[0]).toMatchObject({ raw: "new value", style: {}, expectedRevision: 3 });
});

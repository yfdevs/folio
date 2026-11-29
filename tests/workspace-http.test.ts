import { expect, test } from "vite-plus/test";
import { Readable } from "node:stream";
import type { IncomingMessage } from "node:http";
import { body, BridgeError } from "../packages/sdk/src/http/workspace";

function request(chunks: Buffer[]) {
  return Readable.from(chunks) as IncomingMessage;
}

test("request bodies preserve Unicode split across transport chunks and accept an empty body", async () => {
  const bytes = Buffer.from(JSON.stringify({ title: "协作表格", count: 0, enabled: false }));
  const split = bytes.indexOf(Buffer.from("协")) + 1;
  expect(await body(request([bytes.subarray(0, split), bytes.subarray(split)]))).toEqual({
    title: "协作表格",
    count: 0,
    enabled: false,
  });
  expect(await body(request([]))).toEqual({});
});

test("malformed JSON is rejected instead of silently becoming an empty mutation", async () => {
  await expect(body(request([Buffer.from('{"title":')]))).rejects.toBeInstanceOf(SyntaxError);
});

test("request size limit applies to total raw bytes before parsing", async () => {
  const limit = 8 * 1024 * 1024;
  // Exactly 8 MiB is accepted; the additional byte must produce 413, not JSON failure.
  const overhead = Buffer.byteLength(JSON.stringify({ value: "" }));
  const value = "x".repeat(limit - overhead);
  const valid = Buffer.from(JSON.stringify({ value }));
  expect((await body(request([valid]))).value).toBe(value);
  const oversized = body(request([valid, Buffer.from(" ")]));
  await expect(oversized).rejects.toBeInstanceOf(BridgeError);
  await expect(oversized).rejects.toMatchObject({ status: 413, code: "too_large" });
});

import { expect, test } from "vite-plus/test";
import { normalizeGuestName } from "../apps/web/src/guest-identity";
import { colorFor, initial } from "../packages/ui/src/lib/presence";

test.each([
  ["访客123", "23"],
  ["访客456", "56"],
  ["访客7", "7"],
  ["张三", "张三"],
  ["测试林晓", "林晓"],
  ["Alice Chen", "AC"],
  ["alice", "AL"],
  ["", "?"],
  ["   ", "?"],
])("avatar initials for %j are %j", (name, expected) => {
  expect(initial(name)).toBe(expected);
});

test("guest names trim whitespace and accept Chinese and Latin names", () => {
  expect(normalizeGuestName("  林晓  ")).toBe("林晓");
  expect(normalizeGuestName(" Alice Chen ")).toBe("Alice Chen");
  expect(normalizeGuestName("   ")).toBe("");
});

test("guest names respect both the display and transport limits", () => {
  expect(normalizeGuestName("名".repeat(25))).toBe("名".repeat(20));
  const emoji = "👩🏽‍💻";
  const result = normalizeGuestName(emoji.repeat(10));
  expect(result.length).toBeLessThanOrEqual(30);
  expect(result).toBe(emoji.repeat(Math.floor(30 / emoji.length)));
});

test("avatar colors remain stable for each collaborator", () => {
  expect(colorFor(42)).toBe(colorFor(42));
  expect(new Set([1, 2, 3, 4, 5, 6].map(colorFor)).size).toBe(6);
});

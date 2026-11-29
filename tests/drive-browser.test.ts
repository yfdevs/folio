// @vitest-environment happy-dom
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { expect, test, vi } from "vite-plus/test";
import type { DriveItem } from "@folio/core";
import { DriveBrowser } from "../packages/ui/src/workbench/drive-browser";
import { verifiedShareUrl } from "../packages/ui/src/components/share-link";
import type { ShareInfo } from "../packages/ui/src/lib/api";

const item = (
  id: string,
  name: string,
  kind: DriveItem["kind"],
  parentId: string | null = null,
): DriveItem => ({
  id,
  name,
  kind,
  parentId,
  revision: 1,
  createdAt: "2026-11-29T00:00:00Z",
  updatedAt: "2026-11-29T00:00:00Z",
  creatorName: "小林",
  starred: false,
  canManage: true,
});

test("directory uses clean paths, paginates large folders and excludes descendants from move targets", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const native = Object.getOwnPropertyDescriptor(Element.prototype, "animate");
  Reflect.deleteProperty(Element.prototype, "animate");
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host),
    move = vi.fn(async () => true);
  const folder = item("a".repeat(32), "项目", "folder");
  const child = item("b".repeat(32), "子目录", "folder", folder.id);
  const items = [
    folder,
    child,
    ...Array.from({ length: 51 }, (_, i) =>
      item(i.toString(16).padStart(32, "0"), `文档${i}`, "doc"),
    ),
  ];
  try {
    await act(async () =>
      root.render(
        createElement(DriveBrowser, {
          items,
          folderId: null,
          state: { view: "all", query: "", kind: "all" },
          loading: false,
          error: "",
          busy: false,
          onRetry: vi.fn(),
          onCreate: vi.fn(),
          onRename: vi.fn(),
          onMove: move,
          onStar: vi.fn(),
          onTrash: vi.fn(),
          onRestore: vi.fn(),
        }),
      ),
    );
    expect(host.querySelectorAll('ul[aria-label="空间文件列表"] li')).toHaveLength(50);
    expect(host.querySelector('a[href="/folders/' + folder.id + '"]')).not.toBeNull();
    expect(
      [...host.querySelectorAll("a")].every((link) => !link.getAttribute("href")?.includes("#")),
    ).toBe(true);
    const next = [...host.querySelectorAll("button")].find(
      (button) => button.textContent === "下一页",
    )!;
    await act(async () => next.click());
    expect(host.querySelectorAll('ul[aria-label="空间文件列表"] li')).toHaveLength(2);
    await act(async () =>
      [...host.querySelectorAll("button")]
        .find((button) => button.textContent === "上一页")!
        .click(),
    );
    await act(async () =>
      host.querySelector<HTMLButtonElement>('button[aria-label="移动项目"]')!.click(),
    );
    const options = [...document.querySelectorAll("#move-folder option")];
    expect(options.map((option) => option.textContent)).toEqual(["共享空间 / 根目录"]);
  } finally {
    await act(async () => root.unmount());
    host.remove();
    if (native) Object.defineProperty(Element.prototype, "animate", native);
    vi.unstubAllGlobals();
  }
});

test("editor sharing preserves canonical sheet paths without query parameters or hashes", () => {
  const info = { link: { role: "edit", token: "internal-content-key" } } as ShareInfo;
  const path = "/sheets/" + "a".repeat(32);
  expect(verifiedShareUrl(info, "https://service.test", true, path)).toBe(
    "https://service.test" + path,
  );
  expect(verifiedShareUrl(info, "https://service.test", false, path)).toBe("");
});

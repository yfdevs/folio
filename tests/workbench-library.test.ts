import { expect, test } from "vite-plus/test";
import {
  recordResource,
  readLibrary,
  filterResources,
  resourceKey,
  resourceHref,
  libraryKey,
} from "../packages/ui/src/workbench/workbench-library";

test("a common library retains both resource kinds per room, favorites and independent visit order", () => {
  let items = recordResource([], "same-room", "sheet", "预算", true, 1);
  items[0].starred = true;
  items = recordResource(items, "same-room", "doc", "项目计划", true, 2);
  items = recordResource(items, "same-room", "sheet", "预算修订", false, 3);
  expect(items.map(resourceKey)).toEqual(["doc:same-room", "sheet:same-room"]);
  expect(items[1]).toMatchObject({ title: "预算修订", starred: true, openedAt: 1, updatedAt: 3 });
  expect(filterResources(items, "预算", "all", true)).toHaveLength(1);
  expect(filterResources(items, "预算", "doc")).toHaveLength(0);
  expect(resourceHref("same-room", "doc")).toBe("?room=same-room&tool=doc#/d/same-room");
  expect(resourceHref("same-room", "sheet")).toBe("?room=same-room#/s/same-room");
});
test("library restoration is identity-scoped and ignores malformed records", () => {
  const valid = recordResource([], "room", "doc", "说明", true, 1);
  const storage = {
    getItem: (key: string) =>
      key === libraryKey(1)
        ? JSON.stringify([
            ...valid,
            { ...valid[0], room: "javascript:alert(1)" },
            { ...valid[0], kind: "other" },
            { ...valid[0], room: 123 },
          ])
        : null,
  };
  expect(readLibrary(storage, 1)).toEqual(valid);
  expect(readLibrary(storage, 2)).toEqual([]);
  expect(readLibrary({ getItem: () => "{" }, 1)).toEqual([]);
});

import { Workbook } from "@zseven-w/sheet-sdk";
import { seed, workbookFrom } from "@folio/core/sheet";
import type { SheetSnapshot, SheetWorksheet } from "@folio/core/sheet";
import type { Room } from "./types";

export const now = () => new Date().toISOString();

export function createWorksheet(
  id: number,
  nodeId: number,
  title: string,
  pos: number,
  rows = 100,
  cols = 26,
): SheetWorksheet {
  return {
    ...Workbook.create({ sheets: [{ name: title, rows, cols }] }).toSnapshot().sheets[0],
    id,
    nodeId,
    pos,
    revision: 1,
  };
}

export function loadWorkbookSnapshot(room: Room, nodeId: number): SheetSnapshot {
  const existing = room.doc.getMap<SheetSnapshot>("native").get("snapshot");
  if (existing) return structuredClone({ ...existing, nodeId });
  seed(room.doc);
  const names = [...room.doc.getMap<string>("sheets").entries()].sort(([a], [b]) =>
    a.localeCompare(b),
  );
  const sheets = workbookFrom(room.doc)
    .toSnapshot()
    .sheets.map((s, i): SheetWorksheet => {
      const oldId = s.title;
      return {
        ...s,
        nodeId,
        title: names.find(([id]) => id === oldId)?.[1] || s.title,
        revision: 1,
        columns: s.columns.map((c, i) => ({ ...c, size: i === 0 ? 120 : 112 })),
        cells: s.cells.map((c) => ({ ...c, revision: 1 })),
        charts:
          room.doc.getMap("meta").get("chart:" + oldId) === "true"
            ? [
                {
                  id: "initial-chart",
                  type: "column",
                  title: "各区域季度营收对比（万元）",
                  top: 0,
                  left: 0,
                  bottom: 5,
                  right: 4,
                  headerRow: true,
                  x: 38,
                  y: 238,
                  width: 620,
                  height: 330,
                  showLegend: true,
                  showValues: true,
                },
              ]
            : [],
        sparklines:
          room.doc.getMap("meta").get("revenue:" + oldId) === "true"
            ? Array.from({ length: 5 }, (_, r) => ({
                id: `spark-${r}`,
                row: r + 1,
                col: 8,
                sourceTop: r + 1,
                sourceBottom: r + 1,
                sourceLeft: 1,
                sourceRight: 4,
                type: r === 1 || r === 3 ? ("bar" as const) : ("line" as const),
                showMarkers: true,
                color: "#3370ff",
              }))
            : [],
        pos: i,
      };
    });
  const snapshot: SheetSnapshot = {
    nodeId,
    workspaceId: 1,
    parentId: null,
    title: room.doc.getMap<string>("meta").get("title") || "未命名表格",
    role: "edit",
    creatorId: 1,
    creatorName: "本地协作",
    driveRevision: 1,
    workbookRevision: 1,
    sheets,
    updatedAt: now(),
  };
  room.doc.getMap("native").set("snapshot", snapshot);
  return structuredClone(snapshot);
}

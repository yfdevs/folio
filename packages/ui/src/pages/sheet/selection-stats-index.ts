import type {
  SheetEvalLike,
  SheetSelectionBounds,
  SheetSelectionStats,
} from "./sheet-selection-stats";

type Entry = { row: number; col: number; numeric: number | null };
/** Build only when workbook data changes, never once per pointer movement. */
export function buildSelectionStatsIndex(
  evalMap: Record<string, SheetEvalLike | undefined>,
  cells: ReadonlyMap<string, { raw: string }>,
): readonly Entry[] {
  const entries: Entry[] = [];
  for (const key of new Set([...Object.keys(evalMap), ...cells.keys()])) {
    const ev = evalMap[key],
      raw = cells.get(key)?.raw;
    const evaluatedText =
      typeof ev?.value === "string" ? ev.value : ev?.value == null ? (ev?.text ?? "") : "occupied";
    const occupied =
      !!raw?.trim() ||
      (ev !== undefined &&
        ev.kind !== "empty" &&
        !(ev.kind === "string" && evaluatedText.trim() === ""));
    if (!occupied) continue;
    const [row, col] = key.split(":").map(Number);
    entries.push({
      row,
      col,
      numeric:
        ev?.kind === "number" && typeof ev.value === "number" && Number.isFinite(ev.value)
          ? ev.value
          : null,
    });
  }
  return entries;
}
export function indexedSelectionStats(
  bounds: SheetSelectionBounds,
  entries: readonly Entry[],
): SheetSelectionStats | null {
  const totalCells = (bounds.bottom - bounds.top + 1) * (bounds.right - bounds.left + 1);
  if (totalCells <= 1) return null;
  let count = 0,
    numericCount = 0,
    sum = 0,
    min = Infinity,
    max = -Infinity;
  for (const entry of entries) {
    if (
      entry.row < bounds.top ||
      entry.row > bounds.bottom ||
      entry.col < bounds.left ||
      entry.col > bounds.right
    )
      continue;
    count++;
    if (entry.numeric !== null) {
      numericCount++;
      sum += entry.numeric;
      min = Math.min(min, entry.numeric);
      max = Math.max(max, entry.numeric);
    }
  }
  if (!count) return null;
  const clean = (value: number) => Number(value.toPrecision(12));
  return {
    totalCells,
    count,
    numericCount,
    sum: numericCount ? clean(sum) : null,
    avg: numericCount ? clean(sum / numericCount) : null,
    min: numericCount ? clean(min) : null,
    max: numericCount ? clean(max) : null,
  };
}

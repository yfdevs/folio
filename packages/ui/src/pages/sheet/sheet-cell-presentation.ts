import { isSafeSheetImageUrl } from "@zseven-w/sheet-sdk/formula-functions";
import type { Role, SheetCell, SheetWorksheet } from "../../lib/api";
import type { EvaluatedSheetMap } from "./workbook-engine";
import {
  computeVisualCondFormatBounds,
  evaluateSheetConditionalFormat,
  evaluateSheetVisualCondFormat,
  evaluateSheetValidation,
  findSheetDropdown,
  isSheetCellProtected,
} from "./sheet-rules";

interface CellPresentationContext {
  sheet: SheetWorksheet;
  cells: ReadonlyMap<string, SheetCell>;
  values: EvaluatedSheetMap;
  visualBounds: ReturnType<typeof computeVisualCondFormatBounds>;
  canEdit: boolean;
  userId: number;
  role: Role;
}

/** Recreate on workbook/rules/permission changes, never on pointer or input updates. */
export function createCellPresentationCache(context: CellPresentationContext, capacity = 8192) {
  function evaluate(row: number, col: number) {
    const { sheet, cells, values, visualBounds, canEdit, userId, role } = context;
    const key = `${row}:${col}`;
    const raw = cells.get(key)?.raw ?? "";
    const value = values[key];
    return {
      cellImage:
        value?.kind === "image" && isSafeSheetImageUrl(value.url)
          ? { url: value.url, alt: value.alt, mode: value.mode ?? 1 }
          : null,
      condStyle: evaluateSheetConditionalFormat(raw, value, sheet.conditionalFormats, row, col),
      visualCond: evaluateSheetVisualCondFormat(
        raw,
        value,
        sheet.conditionalFormats,
        row,
        col,
        visualBounds,
      ),
      dropdownRule: canEdit ? findSheetDropdown(sheet.validations, row, col) : null,
      valState: evaluateSheetValidation(raw, sheet.validations, row, col),
      protState: isSheetCellProtected(sheet.protectedRanges, row, col, userId, role),
    };
  }
  const cache = new Map<string, ReturnType<typeof evaluate>>();
  return {
    get(row: number, col: number) {
      const key = `${row}:${col}`;
      const existing = cache.get(key);
      if (existing) return existing;
      const result = evaluate(row, col);
      if (cache.size >= capacity) cache.delete(cache.keys().next().value!);
      cache.set(key, result);
      return result;
    },
  };
}

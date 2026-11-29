import { useMemo } from "react";
import { calculateWorkbook, formatCellDisplay } from "./workbook-engine";
import { templateWorksheet, type SheetStarterTemplate } from "./workbook-templates";

export function SheetTemplatePreview({ template }: { template: SheetStarterTemplate }) {
  const { sheet, values, cells } = useMemo(() => {
    const sheet = templateWorksheet(template);
    return {
      sheet,
      values: calculateWorkbook([sheet]).get(sheet.id)!,
      cells: new Map(template.cells.map((cell) => [`${cell.row}:${cell.col}`, cell])),
    };
  }, [template]);
  return (
    <div className="overflow-auto">
      <table className="w-full border-collapse text-[10px]">
        <tbody>
          <tr className="bg-ui-canvas text-center text-[9px] text-ui-muted">
            <td className="border-b border-r border-ui-border px-2 py-1" />
            {sheet.columns.map((_, col) => (
              <td key={col} className="border-b border-r border-ui-border py-1">
                {String.fromCharCode(65 + col)}
              </td>
            ))}
          </tr>
          {sheet.rows.map((_, row) => (
            <tr key={row}>
              <td className="border-b border-r border-ui-border bg-ui-canvas px-2 py-2 text-center text-[9px] text-ui-muted">
                {row + 1}
              </td>
              {sheet.columns.map((_, col) => {
                const cell = cells.get(`${row}:${col}`);
                return (
                  <td
                    key={col}
                    title={cell?.raw}
                    className="min-w-24 max-w-48 truncate border-b border-r border-ui-border px-2 py-2"
                    style={{
                      background: cell?.style?.bg,
                      color: cell?.style?.color,
                      fontWeight: cell?.style?.bold ? 600 : 400,
                      textAlign: cell?.style?.align === "right" ? "right" : "left",
                    }}
                  >
                    {formatCellDisplay(cell?.raw ?? "", values[`${row}:${col}`], cell?.style)}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

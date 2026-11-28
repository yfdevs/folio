/** All distances are in unscaled worksheet pixels, including variable-height rows. */
export function needsVirtualWindowUpdate({
  scrollTop,
  viewportHeight,
  totalHeight,
  renderedStart,
  renderedEnd,
  margin = 81,
}: {
  scrollTop: number;
  viewportHeight: number;
  totalHeight: number;
  renderedStart: number;
  renderedEnd: number;
  margin?: number;
}): boolean {
  const top = Math.max(0, scrollTop);
  return (
    (renderedStart > 0 && top < renderedStart + margin) ||
    (renderedEnd < totalHeight && top + viewportHeight > renderedEnd - margin)
  );
}

export function buildGridScrollGeometry(
  colWidths: readonly number[],
  rowHeights: readonly number[],
  visibleRows: readonly number[],
  scale: number,
  rowHeaderWidth: number,
  colHeaderHeight: number,
) {
  const colX = new Float64Array(colWidths.length),
    colW = new Float64Array(colWidths.length);
  const visRowY = new Float64Array(visibleRows.length),
    visRowH = new Float64Array(visibleRows.length);
  let totalW = rowHeaderWidth * scale,
    totalH = colHeaderHeight * scale;
  for (let col = 0; col < colWidths.length; col++) {
    colX[col] = totalW;
    colW[col] = (colWidths[col] ?? 105) * scale;
    totalW += colW[col];
  }
  for (let index = 0; index < visibleRows.length; index++) {
    visRowY[index] = totalH;
    visRowH[index] = (rowHeights[visibleRows[index]] ?? 27) * scale;
    totalH += visRowH[index];
  }
  return { colX, colW, visRowY, visRowH, totalW, totalH };
}

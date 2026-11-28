/** Placement reconciliation is independent of chart contents and React rendering. */
export type ChartPlacement = { x: number; y: number; width: number; height: number };
export type PendingChartPlacement = {
  placement: ChartPlacement;
  request: object;
  saved: boolean;
};
export type PendingChartPlacements = Record<string, PendingChartPlacement>;

export function sameChartPlacement(a: ChartPlacement, b: ChartPlacement): boolean {
  return a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height;
}

export function settleChartPlacement(
  pending: PendingChartPlacements,
  id: string,
  request: object,
  result: ChartPlacement | false,
): PendingChartPlacements {
  const entry = pending[id];
  if (!entry || entry.request !== request) return pending;
  // A cache read or delayed response may still contain the previous placement.
  // Only a response for the submitted placement acknowledges this request.
  if (result && !sameChartPlacement(result, entry.placement)) return pending;
  const next = { ...pending };
  if (result) next[id] = { ...entry, saved: true };
  else delete next[id];
  return next;
}

export function reconcileChartPlacements(
  pending: PendingChartPlacements,
  charts: readonly (ChartPlacement & { id: string })[],
): PendingChartPlacements {
  let next = pending;
  for (const [id, entry] of Object.entries(pending)) {
    const chart = charts.find((item) => item.id === id);
    if (!chart || (entry.saved && sameChartPlacement(chart, entry.placement))) {
      if (next === pending) next = { ...pending };
      delete next[id];
    }
  }
  return next;
}

export function dragChartPlacement<T extends ChartPlacement>(
  chart: T,
  mode: "move" | "resize",
  dx: number,
  dy: number,
  scale = 1,
): T {
  dx = Math.round(dx / scale);
  dy = Math.round(dy / scale);
  return mode === "move"
    ? {
        ...chart,
        x: Math.max(0, Math.min(20000, chart.x + dx)),
        y: Math.max(0, Math.min(20000, chart.y + dy)),
      }
    : {
        ...chart,
        width: Math.max(260, Math.min(1200, chart.width + dx)),
        height: Math.max(200, Math.min(800, chart.height + dy)),
      };
}

export function shouldApplyWorksheetResponse(
  currentRevision: number,
  responseRevision: number,
): boolean {
  return responseRevision >= currentRevision;
}

export function releasedChartPlacement<T extends ChartPlacement>(
  start: T,
  draft: T,
  cancelled: boolean,
): T | null {
  return cancelled || sameChartPlacement(start, draft) ? null : draft;
}

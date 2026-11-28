export type SelectionPoint = { row: number; col: number };

export const sameSelectionPoint = (a: SelectionPoint | null, b: SelectionPoint | null) =>
  a === b || (!!a && !!b && a.row === b.row && a.col === b.col);

/** Latest-value frame scheduling; flush is synchronous and never drops the release point. */
export function createSelectionScheduler(
  commit: (point: SelectionPoint) => void,
  request: (callback: () => void) => number,
  cancel: (id: number) => void,
) {
  let frame: number | null = null;
  let latest: SelectionPoint | null = null;
  let committed: SelectionPoint | null = null;
  const cancelFrame = () => {
    if (frame !== null) cancel(frame);
    frame = null;
  };
  const flush = () => {
    cancelFrame();
    if (latest && !sameSelectionPoint(latest, committed)) {
      committed = latest;
      commit(latest);
    }
    return latest;
  };
  return {
    flush,
    reset(point: SelectionPoint | null = null) {
      cancelFrame();
      latest = committed = point;
    },
    queue(point: SelectionPoint) {
      if (sameSelectionPoint(latest, point)) return;
      latest = point;
      if (sameSelectionPoint(latest, committed)) {
        cancelFrame();
      } else if (frame === null) {
        frame = request(() => {
          frame = null;
          flush();
        });
      }
    },
  };
}

import { Check, Star } from "@folio/components/icons";
import type { SheetCellComponentKind } from "./sheet-rules";

export function SheetCellComponent({
  kind,
  value,
  onChange,
  onSelect,
}: {
  kind: SheetCellComponentKind;
  value: number;
  onChange?: (value: number) => void;
  onSelect: () => void;
}) {
  const percent = Math.round(Math.max(0, Math.min(1, value)) * 100);
  const rating = Math.round(Math.max(0, Math.min(5, value)));
  return (
    <div
      data-sheet-cell-component={kind}
      className="relative z-[1] flex h-full w-full min-w-0 items-center justify-center gap-1.5 overflow-hidden"
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        event.stopPropagation();
        onSelect();
      }}
    >
      {kind === "progress" && (
        <>
          <div
            role="progressbar"
            aria-label="完成进度"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={percent}
            className="h-2 min-w-2 flex-1 overflow-hidden rounded-full bg-ui-border"
          >
            <div className="h-full rounded-full bg-ui-accent" style={{ width: `${percent}%` }} />
          </div>
          <span className="shrink-0 text-[11px] tabular-nums">{percent}%</span>
        </>
      )}
      {kind === "rating" &&
        [1, 2, 3, 4, 5].map((star) => (
          <button
            key={star}
            type="button"
            aria-label={`评分 ${star} 星`}
            aria-pressed={star <= rating}
            disabled={!onChange}
            onDoubleClick={(event) => event.stopPropagation()}
            onClick={(event) => {
              event.stopPropagation();
              onChange?.(star === rating ? 0 : star);
            }}
            className={`grid size-4 shrink-0 place-items-center rounded-sm outline-none focus-visible:outline-2 focus-visible:outline-ui-ring ${star <= rating ? "text-amber-500" : "text-ui-border-strong"}`}
          >
            <Star size={14} />
          </button>
        ))}
      {kind === "checkbox" && (
        <button
          type="button"
          role="checkbox"
          aria-label="完成状态"
          aria-checked={Boolean(value)}
          disabled={!onChange}
          onDoubleClick={(event) => event.stopPropagation()}
          onClick={(event) => {
            event.stopPropagation();
            onChange?.(value ? 0 : 1);
          }}
          className={`grid size-4 shrink-0 place-items-center rounded-sm border outline-none focus-visible:outline-2 focus-visible:outline-ui-ring ${value ? "border-ui-accent bg-ui-accent text-white" : "border-ui-border-strong bg-ui-panel"}`}
        >
          {Boolean(value) && <Check size={12} />}
        </button>
      )}
    </div>
  );
}

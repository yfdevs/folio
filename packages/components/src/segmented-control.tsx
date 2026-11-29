import { useId, useRef, type CSSProperties, type ReactNode } from "react";
import { LayoutGroup, motion, useReducedMotion } from "motion/react";
import { cn } from "./utils";

export interface SegmentOption<T extends string> {
  value: T;
  label: ReactNode;
  disabled?: boolean;
  icon?: ReactNode;
  id?: string;
  dataAttr?: Record<string, string>;
}
/** A shared selection surface; filters and tab panels retain their own semantics. */
export interface SegmentedControlProps<T extends string> {
  value: T;
  onChange: (value: T) => void;
  options: readonly SegmentOption<T>[];
  label: string;
  className?: string;
  columns?: number;
  semantics?: "tabs" | "filter";
  panelId?: string;
  idPrefix?: string;
}

export function SegmentedControl<T extends string>({
  value,
  onChange,
  options,
  label,
  className,
  columns,
  semantics = "tabs",
  panelId,
  idPrefix,
}: SegmentedControlProps<T>) {
  const instance = useId();
  const root = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  const enabled = options.filter((option) => !option.disabled);
  const tabStop = enabled.some((option) => option.value === value) ? value : enabled[0]?.value;
  return (
    <LayoutGroup id={instance}>
      <div
        ref={root}
        role={semantics === "tabs" ? "tablist" : "group"}
        aria-label={label}
        className={cn(
          "ui-segmented ui-inset-group isolate grid grid-cols-[repeat(var(--segment-columns),minmax(0,1fr))] gap-0.5 border border-[color-mix(in_srgb,var(--slate-6)_55%,transparent)] bg-[color-mix(in_srgb,var(--slate-3)_70%,var(--slate-2))]",
          className,
        )}
        style={{ "--segment-columns": columns ?? Math.max(1, options.length) } as CSSProperties}
        data-segmented-control
        onKeyDown={(event) => {
          if (
            !["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End"].includes(
              event.key,
            ) ||
            !enabled.length
          )
            return;
          const button = (event.target as HTMLElement).closest<HTMLButtonElement>(
            "[data-segment-value]",
          );
          if (!button || !root.current?.contains(button)) return;
          event.preventDefault();
          event.stopPropagation();
          const index = enabled.findIndex((option) => option.value === button.dataset.segmentValue);
          const step =
            event.key === "ArrowUp"
              ? -(columns ?? 1)
              : event.key === "ArrowDown"
                ? (columns ?? 1)
                : event.key === "ArrowLeft"
                  ? -1
                  : 1;
          const next =
            event.key === "Home"
              ? enabled[0]
              : event.key === "End"
                ? enabled.at(-1)!
                : enabled[(index + step + enabled.length) % enabled.length];
          onChange(next.value);
          [...root.current.querySelectorAll<HTMLButtonElement>("[data-segment-value]")]
            .find((element) => element.dataset.segmentValue === next.value)
            ?.focus();
        }}
      >
        {options.map((option) => {
          const selected = value === option.value;
          return (
            <button
              key={option.value}
              type="button"
              role={semantics === "tabs" ? "tab" : undefined}
              id={option.id ?? `${idPrefix ?? instance}-${option.value}-tab`}
              aria-controls={semantics === "tabs" ? panelId : undefined}
              aria-selected={semantics === "tabs" ? selected : undefined}
              aria-pressed={semantics === "filter" ? selected : undefined}
              tabIndex={tabStop === option.value ? 0 : -1}
              disabled={option.disabled}
              {...option.dataAttr}
              data-segment-value={option.value}
              className="ui-segmented-option ui-inset-option relative isolate flex h-7 min-w-0 items-center justify-center px-2 text-xs leading-[18px] text-ui-muted outline-none transition-colors duration-[140ms] enabled:hover:bg-[color-mix(in_srgb,var(--slate-6)_30%,transparent)] enabled:hover:text-ui-text aria-selected:text-ui-accent aria-pressed:text-ui-accent focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ui-ring disabled:cursor-not-allowed disabled:opacity-40 motion-reduce:transition-none"
              onClick={() => onChange(option.value)}
            >
              {selected && (
                <motion.span
                  aria-hidden="true"
                  className="ui-segmented-selection pointer-events-none absolute inset-0 -z-10 rounded-[inherit] border border-[color-mix(in_srgb,var(--slate-6)_65%,transparent)] bg-ui-panel shadow-[0_1px_1px_rgb(0_0_0/3%)]"
                  data-segmented-selection
                  layoutId="selection"
                  initial={false}
                  layout={!reduced}
                  transition={
                    reduced
                      ? { duration: 0 }
                      : { type: "spring", stiffness: 500, damping: 38, mass: 0.8 }
                  }
                />
              )}
              <span className="inline-flex min-w-0 items-center justify-center gap-[5px] whitespace-nowrap [&>svg]:shrink-0">
                {option.icon}
                {option.label}
              </span>
            </button>
          );
        })}
      </div>
    </LayoutGroup>
  );
}

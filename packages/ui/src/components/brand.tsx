import { Grid2X2 } from "@folio/components/icons";
import { cn } from "@folio/components/utils";
import { initial } from "../lib/presence";

export function Logo({
  className,
  withText = true,
  markClassName,
  wordmarkClassName,
  appearance = "auto",
}: {
  className?: string;
  withText?: boolean;
  markClassName?: string;
  wordmarkClassName?: string;
  appearance?: "auto" | "light";
}) {
  return (
    <span
      role="img"
      aria-label="Folio"
      className={cn("inline-flex shrink-0 items-center gap-2.5", className)}
    >
      <Grid2X2 aria-hidden="true" className={cn("size-7 shrink-0 text-ui-accent", markClassName)} />
      {withText && (
        <span
          className={cn(
            "whitespace-nowrap text-[18px] font-semibold tracking-tight",
            appearance === "light" ? "text-white" : "text-[#1f2329]",
            wordmarkClassName,
          )}
        >
          Folio
        </span>
      )}
    </span>
  );
}

export function Avatar({
  name,
  color,
  size = 24,
  ring = false,
  title,
}: {
  name: string;
  color: string;
  size?: number;
  ring?: boolean;
  title?: string;
}) {
  const initials = initial(name);
  return (
    <span
      title={title ?? name}
      className={cn(
        "grid shrink-0 place-items-center rounded-full font-semibold text-white",
        ring && "ring-2 ring-white",
      )}
      style={{
        width: size,
        height: size,
        background: color,
        fontSize: Math.round(size * (initials.length > 1 ? 0.36 : 0.46)),
      }}
    >
      {initials}
    </span>
  );
}

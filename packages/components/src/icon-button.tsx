import type { ButtonHTMLAttributes } from "react";
import { cn } from "./utils";
import { Tooltip } from "./tooltip";

export interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  danger?: boolean;
  "aria-label": string;
}

export function IconButton({ danger = false, className = "", ...props }: IconButtonProps) {
  return (
    <Tooltip title={props["aria-label"]}>
      <button
        {...props}
        type={props.type ?? "button"}
        className={cn(
          `grid size-7 min-w-7 shrink-0 place-items-center rounded-md p-0 outline-none transition-colors duration-150 ease-out focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ui-ring disabled:pointer-events-none disabled:opacity-40 motion-reduce:transition-none [&_svg]:size-[18px] [&_svg]:shrink-0 ${danger ? "text-[var(--slate-11)] enabled:hover:bg-[var(--red-3)] enabled:hover:text-[var(--red-11)]" : "text-[var(--slate-11)] enabled:hover:bg-[var(--slate-3)] enabled:hover:text-[var(--slate-12)]"} `,
          className,
        )}
      />
    </Tooltip>
  );
}

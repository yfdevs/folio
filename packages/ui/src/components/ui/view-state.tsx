import type { ReactNode } from "react";
import { motion, useReducedMotion, type HTMLMotionProps } from "motion/react";
import { AlertTriangle, FileQuestion } from "../icons";
import { cn } from "../../lib/utils";

type ViewStateProps = Omit<HTMLMotionProps<"div">, "title" | "children" | "layout"> & {
  variant?: "loading" | "error" | "empty";
  layout?: "page" | "panel" | "inline" | "overlay";
  title: string;
  description?: string;
  action?: ReactNode;
  children?: ReactNode;
};

/** Shared feedback for pages, panels and overlays, with one motion/accessibility policy. */
export function ViewState({
  variant = "loading",
  layout = "panel",
  title,
  description,
  action,
  children,
  className,
  ...props
}: ViewStateProps) {
  const reducedMotion = useReducedMotion();
  const inline = layout === "inline";
  const Icon = variant === "error" ? AlertTriangle : FileQuestion;
  return (
    <motion.div
      {...props}
      key={`${variant}:${title}`}
      role={variant === "error" ? "alert" : "status"}
      aria-live={variant === "error" ? "assertive" : "polite"}
      aria-busy={variant === "loading" || undefined}
      data-view-state={variant}
      initial={reducedMotion ? false : { opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: reducedMotion ? 0 : 0.2, ease: [0.22, 1, 0.36, 1] }}
      className={cn(
        "w-full",
        layout === "page" && "grid min-h-dvh flex-1 place-items-center bg-ui-panel px-6 py-10",
        layout === "panel" && "grid min-h-36 place-items-center px-4 py-6",
        layout === "inline" && "px-4 py-3",
        layout === "overlay" && "absolute inset-0 z-10 grid place-items-center bg-ui-panel/90 p-4",
        className,
      )}
    >
      <div
        className={cn(
          "mx-auto flex max-w-sm items-center",
          inline ? "justify-center gap-2" : "flex-col gap-3 text-center",
        )}
      >
        {variant !== "loading" && (
          <span
            className={cn(
              "grid shrink-0 place-items-center",
              !inline && "size-12 rounded-2xl",
              variant === "error"
                ? "bg-ui-danger-soft text-ui-danger"
                : "bg-ui-canvas text-ui-muted",
              inline && "bg-transparent",
            )}
          >
            <Icon className={inline ? "size-4" : "size-6"} />
          </span>
        )}
        <div className={cn("min-w-0", !inline && "space-y-1.5")}>
          <p
            className={cn(
              "text-ui-text",
              inline ? "text-[13px] leading-5" : "text-sm font-medium leading-6",
            )}
          >
            {title}
          </p>
          {description && <p className="text-[13px] leading-6 text-ui-muted">{description}</p>}
          {children}
        </div>
        {action && (
          <div
            className={cn("flex flex-wrap items-center justify-center gap-2", !inline && "mt-1")}
          >
            {action}
          </div>
        )}
      </div>
    </motion.div>
  );
}

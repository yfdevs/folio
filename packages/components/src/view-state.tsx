import type { ReactNode } from "react";
import { motion, useReducedMotion, type HTMLMotionProps } from "motion/react";
import { AlertTriangle, FileText, Search, Star, Trash2, MessageSquare, History } from "./icons";
import { cn } from "./utils";

export type ViewStateProps = Omit<HTMLMotionProps<"div">, "title" | "children" | "layout"> & {
  variant?: "loading" | "error" | "empty";
  layout?: "page" | "panel" | "inline" | "overlay";
  title: string;
  description?: string;
  action?: ReactNode;
  illustration?: "files" | "search" | "favorites" | "trash" | "comments" | "history";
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
  illustration = "files",
  className,
  ...props
}: ViewStateProps) {
  const reducedMotion = useReducedMotion();
  const inline = layout === "inline";
  const Icon = {
    files: FileText,
    search: Search,
    favorites: Star,
    trash: Trash2,
    comments: MessageSquare,
    history: History,
  }[illustration];
  return (
    <motion.div
      {...props}
      key={variant}
      role={variant === "error" ? "alert" : "status"}
      aria-live={variant === "error" ? "assertive" : "polite"}
      aria-busy={variant === "loading" || undefined}
      data-view-state={variant}
      initial={reducedMotion ? false : { opacity: 0, y: 3 }}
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
      <motion.div
        initial="rest"
        animate="rest"
        whileHover={reducedMotion ? undefined : "hover"}
        transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
        className={cn(
          "mx-auto flex max-w-sm items-center",
          inline ? "justify-center gap-2" : "flex-col gap-3 text-center",
        )}
      >
        {variant === "loading" && inline && (
          <span
            aria-hidden="true"
            className="size-1.5 shrink-0 rounded-full bg-ui-muted/60 motion-safe:animate-pulse"
          />
        )}
        {(variant === "error" || (variant === "empty" && !inline)) && (
          <motion.div
            variants={
              variant === "error"
                ? { rest: { rotate: 0, scale: 1 }, hover: { rotate: -5, scale: 1.06 } }
                : undefined
            }
            className={cn(
              "grid shrink-0 place-items-center",
              !inline &&
                variant === "error" &&
                "size-10 rounded-lg bg-ui-danger-soft text-ui-danger",
              inline && "text-ui-danger",
            )}
          >
            {variant === "error" ? (
              <AlertTriangle aria-hidden="true" className={inline ? "size-4" : "size-5"} />
            ) : !inline ? (
              <div aria-hidden="true" className="relative grid h-24 w-36 place-items-center">
                <div className="absolute inset-x-1 inset-y-2 rounded-full bg-ui-canvas [mask-image:radial-gradient(ellipse,black,transparent_72%)]" />
                <motion.div
                  variants={{
                    rest: { rotate: -6, x: 0, y: 0 },
                    hover: { rotate: -11, x: -3, y: -2 },
                  }}
                  transition={{ type: "spring", stiffness: 300, damping: 24 }}
                  className="absolute h-16 w-24 rounded-lg border border-ui-border/60 bg-ui-canvas"
                />
                <motion.div
                  variants={{ rest: { rotate: 3, y: 0 }, hover: { rotate: 5, y: -4 } }}
                  transition={{ type: "spring", stiffness: 300, damping: 24 }}
                  className="relative flex h-16 w-24 flex-col justify-center gap-2 rounded-lg border border-ui-border/80 bg-ui-panel px-3"
                >
                  <span className="h-1 w-9 rounded-full bg-ui-border" />
                  <span className="h-1 w-full rounded-full bg-ui-border/60" />
                  <span className="h-1 w-12 rounded-full bg-ui-border/40" />
                </motion.div>
                <motion.span
                  variants={{ rest: { y: 0, rotate: 0 }, hover: { y: -2, rotate: -6 } }}
                  className="absolute bottom-2 right-3 grid size-8 place-items-center rounded-lg border border-ui-border bg-ui-panel text-ui-muted"
                >
                  <Icon className="size-4" />
                </motion.span>
              </div>
            ) : null}
          </motion.div>
        )}
        {variant === "loading" && !inline && (
          <div aria-hidden="true" className="w-36 space-y-2.5 py-3 motion-safe:animate-pulse">
            {["w-full", "w-4/5", "w-3/5"].map((width) => (
              <motion.div
                key={width}
                variants={{ rest: { x: 0, opacity: 0.8 }, hover: { x: 3, opacity: 1 } }}
                className="flex items-center gap-2.5"
              >
                <span className="size-6 shrink-0 rounded-md bg-ui-border/45" />
                <span className={cn("h-1.5 rounded-full bg-ui-border/60", width)} />
              </motion.div>
            ))}
          </div>
        )}
        <div className={cn("min-w-0", !inline && "space-y-1.5")}>
          <p
            className={cn(
              "text-ui-text",
              inline ? "text-[13px] leading-5" : "text-[13px] font-medium leading-5",
            )}
          >
            {title}
          </p>
          {description && <p className="text-xs leading-5 text-ui-muted">{description}</p>}
          {children}
        </div>
        {action && (
          <div
            className={cn("flex flex-wrap items-center justify-center gap-2", !inline && "mt-1")}
          >
            {action}
          </div>
        )}
      </motion.div>
    </motion.div>
  );
}

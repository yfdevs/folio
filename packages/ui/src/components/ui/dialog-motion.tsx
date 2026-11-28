import { forwardRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence } from "motion/react";
import { motion, useIsPresent, useReducedMotion, type HTMLMotionProps } from "motion/react";
export { AnimatePresence as DialogPresence } from "motion/react";
export function SurfacePortal({ children }: { children: ReactNode }) {
  return typeof document === "undefined"
    ? null
    : createPortal(<AnimatePresence>{children}</AnimatePresence>, document.body);
}
import { cn } from "../../lib/utils";

export const DialogSurface = forwardRef<HTMLDivElement, HTMLMotionProps<"div">>(
  function DialogSurface({ className, ...props }, ref) {
    const reduced = useReducedMotion();
    const present = useIsPresent();
    return (
      <motion.div
        ref={ref}
        {...props}
        inert={!present}
        data-overlay-state={present ? "open" : "closing"}
        className={cn(className, "folio-surface bg-ui-panel text-ui-text")}
        initial={reduced ? false : { opacity: 0, y: 4 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{
          opacity: 0,
          y: reduced ? 0 : 2,
          transition: { duration: reduced ? 0 : 0.12 },
        }}
        transition={{ duration: reduced ? 0 : 0.2, ease: [0.16, 1, 0.3, 1] }}
      />
    );
  },
);

export const DialogBackdrop = forwardRef<HTMLDivElement, HTMLMotionProps<"div">>(
  function DialogBackdrop({ className, ...props }, ref) {
    const reduced = useReducedMotion();
    const present = useIsPresent();
    return (
      <motion.div
        ref={ref}
        {...props}
        inert={!present}
        style={{ ...props.style, pointerEvents: present ? props.style?.pointerEvents : "none" }}
        className={cn("bg-black/30", className)}
        initial={reduced ? false : { opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: reduced ? 0 : 0.16 }}
      />
    );
  },
);

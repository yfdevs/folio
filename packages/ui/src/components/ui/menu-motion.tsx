import { forwardRef, isValidElement, type ReactNode } from "react";
import { createPortal } from "react-dom";
import {
  AnimatePresence,
  motion,
  useIsPresent,
  useReducedMotion,
  type HTMLMotionProps,
} from "motion/react";

const MenuSurface = forwardRef<HTMLDivElement, HTMLMotionProps<"div">>(
  function MenuSurface(props, ref) {
    const reduced = useReducedMotion();
    const present = useIsPresent();
    return (
      <motion.div
        {...props}
        ref={ref}
        inert={!present}
        aria-hidden={!present || undefined}
        data-overlay-state={present ? "open" : "closing"}
        initial={reduced ? false : { opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{
          opacity: 0,
          transition: { duration: reduced ? 0 : 0.08 },
        }}
        transition={{ duration: reduced ? 0 : 0.12, ease: [0.16, 1, 0.3, 1] }}
        style={{
          ...props.style,
          pointerEvents: present ? props.style?.pointerEvents : "none",
        }}
      />
    );
  },
);

/** Always keep this host mounted; retained exit surfaces cannot intercept clicks. */
export function MenuPresence({ children }: { children?: ReactNode }) {
  return (
    <AnimatePresence initial={true}>
      {isValidElement(children) && (
        <MenuSurface key={children.key ?? "menu"} {...(children.props as HTMLMotionProps<"div">)} />
      )}
    </AnimatePresence>
  );
}
export function MenuPortal({ children }: { children?: ReactNode }) {
  if (typeof document === "undefined") return null;
  return createPortal(<MenuPresence>{children}</MenuPresence>, document.body);
}

import {
  forwardRef,
  isValidElement,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import {
  AnimatePresence,
  motion,
  useIsPresent,
  useReducedMotion,
  type HTMLMotionProps,
} from "motion/react";

interface MenuSurfaceProps extends HTMLMotionProps<"div"> {
  "data-menu-sizing"?: "content" | "panel";
  "data-menu-side"?: "top" | "bottom";
  "data-menu-align"?: "start" | "end";
}

const MenuSurface = forwardRef<HTMLDivElement, MenuSurfaceProps>(function MenuSurface(props, ref) {
  const surface = useRef<HTMLDivElement>(null);
  useImperativeHandle(ref, () => surface.current!);
  const contentSized =
    props.className?.split(" ").includes("ui-menu-content") &&
    props["data-menu-sizing"] !== "panel" &&
    (props.role === "menu" || props.role === "listbox");
  // Measure the real surface, including headers, dividers and wrapped descriptions.
  // Run after each render so changing options and viewport repositioning stay correct.
  useLayoutEffect(() => {
    const node = surface.current;
    if (!contentSized || !node) return;
    const rect = node.getBoundingClientRect();
    let left = Number(props.style?.left) || 0;
    const anchorRight = Number(node.dataset.menuAnchorRight);
    if (props["data-menu-align"] === "end" && Number.isFinite(anchorRight))
      left = anchorRight - rect.width;
    const anchorTop = Number(node.dataset.menuAnchorTop);
    const anchorBottom = Number(node.dataset.menuAnchorBottom);
    let top = Number(props.style?.top) || 0;
    if (Number.isFinite(anchorTop) && Number.isFinite(anchorBottom)) {
      const above = anchorTop - rect.height - 6;
      const below = anchorBottom + 6;
      const aboveFits = above >= 8;
      const belowFits = below + rect.height <= innerHeight - 8;
      top =
        props["data-menu-side"] === "top"
          ? aboveFits || !belowFits
            ? above
            : below
          : belowFits || !aboveFits
            ? below
            : above;
    }
    node.style.left = `${Math.max(8, Math.min(left, innerWidth - rect.width - 8))}px`;
    node.style.top = `${Math.max(8, Math.min(top, innerHeight - rect.height - 8))}px`;
  });
  const reduced = useReducedMotion();
  const present = useIsPresent();
  return (
    <motion.div
      {...props}
      ref={surface}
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
        ...(contentSized && {
          width: "max-content",
          minWidth: `min(${Math.min(240, Math.max(132, Number(props.style?.minWidth) || 0))}px, calc(100dvw - 16px))`,
          maxWidth: "min(240px, calc(100dvw - 16px))",
          maxHeight: "min(360px, 80dvh, calc(100dvh - 16px))",
        }),
        pointerEvents: present ? props.style?.pointerEvents : "none",
      }}
    />
  );
});

/** Always keep this host mounted; retained exit surfaces cannot intercept clicks. */
export function MenuPresence({ children }: { children?: ReactNode }) {
  return (
    <AnimatePresence initial={true}>
      {isValidElement(children) && (
        <MenuSurface key={children.key ?? "menu"} {...(children.props as MenuSurfaceProps)} />
      )}
    </AnimatePresence>
  );
}
export function MenuPortal({ children }: { children?: ReactNode }) {
  if (typeof document === "undefined") return null;
  return createPortal(<MenuPresence>{children}</MenuPresence>, document.body);
}

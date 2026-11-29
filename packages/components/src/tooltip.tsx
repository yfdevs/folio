import {
  cloneElement,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type HTMLAttributes,
  type ReactElement,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";

/** Icon-only hints: no wrapper element, so controls keep their original footprint. */
export interface TooltipProps {
  title: ReactNode;
  children: ReactElement<HTMLAttributes<HTMLElement>>;
}

export function Tooltip({ title, children }: TooltipProps) {
  const id = useId();
  const hint = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [position, setPosition] = useState<{ left: number; top: number; below: boolean } | null>(
    null,
  );
  const clear = () => clearTimeout(timer.current);
  const close = () => {
    clear();
    setPosition(null);
  };
  const show = (element: HTMLElement, delay: number) => {
    clear();
    timer.current = setTimeout(() => {
      const rect = element.getBoundingClientRect();
      setPosition({
        left: rect.left + rect.width / 2,
        top: rect.top < 42 ? rect.bottom + 6 : rect.top - 6,
        below: rect.top < 42,
      });
    }, delay);
  };
  useLayoutEffect(() => {
    if (!position || !hint.current) return;
    const half = hint.current.getBoundingClientRect().width / 2;
    const left = Math.max(half + 8, Math.min(innerWidth - half - 8, position.left));
    if (left !== position.left) setPosition({ ...position, left });
  }, [position]);
  useEffect(() => {
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    return () => {
      clear();
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
    };
  }, []);
  const props = children.props;
  return (
    <>
      {cloneElement(children, {
        "aria-describedby": position
          ? [props["aria-describedby"], id].filter(Boolean).join(" ")
          : props["aria-describedby"],
        onMouseEnter: (event) => {
          props.onMouseEnter?.(event);
          show(event.currentTarget, 150);
        },
        onMouseLeave: (event) => {
          props.onMouseLeave?.(event);
          close();
        },
        onFocus: (event) => {
          props.onFocus?.(event);
          show(event.currentTarget, 0);
        },
        onBlur: (event) => {
          props.onBlur?.(event);
          close();
        },
        onPointerDown: (event) => {
          props.onPointerDown?.(event);
          close();
        },
        onKeyDown: (event) => {
          props.onKeyDown?.(event);
          if (event.key === "Escape") close();
        },
      })}
      {position &&
        title &&
        createPortal(
          <div
            ref={hint}
            id={id}
            role="tooltip"
            className="ui-tooltip pointer-events-none fixed z-[150] w-max max-w-[min(240px,calc(100vw-16px))] whitespace-normal rounded-md bg-ui-text px-2 py-1 text-center text-xs leading-4 text-ui-panel shadow-md"
            style={{
              left: position.left,
              top: position.top,
              transform: `translate(-50%, ${position.below ? "0" : "-100%"})`,
            }}
          >
            {title}
          </div>,
          document.body,
        )}
    </>
  );
}

import { useEffect, useRef, type ReactNode } from "react";
import { animate, useReducedMotion } from "motion/react";
import { Sparkles } from "./icons";

export type IconMotion =
  | "home"
  | "star"
  | "document"
  | "sheet"
  | "menu"
  | "search"
  | "add"
  | "arrow";
type MotionElement = SVGElement | HTMLElement;
const REST = { x: 0, y: 0, rotate: 0, scale: 1, scaleX: 1, scaleY: 1, opacity: 1 };

/** Animate named details from the containing control; leave smoothly from the current pose. */
export function AnimatedIcon({ effect, children }: { effect: IconMotion; children: ReactNode }) {
  const scope = useRef<HTMLSpanElement>(null);
  const reduced = useReducedMotion();
  useEffect(() => {
    const host = scope.current;
    const control = host?.closest<HTMLElement>("button,a[href],[data-icon-trigger]");
    const svg = host?.querySelector("svg");
    if (!host || !control || !svg) return;
    const paths = [...svg.querySelectorAll("path")];
    const sparkle = host.querySelector<HTMLElement>("[data-icon-sparkle]");
    const animated = new Set<MotionElement>();
    let running: { stop: () => void }[] = [];
    let pointerInside = false,
      focused = false,
      engaged = false,
      generation = 0;
    const stop = () => {
      generation++;
      for (const animation of running) animation.stop();
      running = [];
    };
    const origin = (element: MotionElement, value = "center") => {
      element.style.transformBox = "fill-box";
      element.style.transformOrigin = value;
    };
    const start = () => {
      if (engaged || reduced || control.matches(":disabled,[aria-disabled='true']")) return;
      engaged = true;
      stop();
      host.dataset.iconMotionState = "playing";
      const play = (
        element: MotionElement,
        frames: Parameters<typeof animate>[1],
        delay = 0,
        duration = 0.42,
      ) => {
        animated.add(element);
        running.push(animate(element, frames, { duration, delay, ease: [0.22, 1, 0.36, 1] }));
      };
      origin(svg);
      if (effect === "document") {
        play(svg, { y: -0.8, rotate: -3, scale: 1.04 }, 0, 0.24);
        const lines = [...svg.querySelectorAll<SVGElement>('[data-icon-part="line"]')];
        (lines.length ? lines : paths.slice(1)).forEach((line, index) => {
          origin(line, "left center");
          play(line, { scaleX: [null, 0.5, 1], opacity: [null, 0.4, 1] }, index * 0.055);
        });
        const fold = svg.querySelector<SVGElement>('[data-icon-part="fold"]');
        if (fold) {
          origin(fold, "left bottom");
          play(fold, { scaleX: [null, 0.65, 1], rotate: [null, -12, 0] }, 0.025);
        }
      } else if (effect === "sheet") {
        play(svg, { y: -0.8, rotate: 3, scale: 1.04 }, 0, 0.24);
        const cells = [...svg.querySelectorAll<SVGElement>('[data-icon-part="cell"]')];
        (cells.length ? cells : paths.slice(1)).forEach((cell, index) => {
          origin(cell);
          play(cell, { scale: [null, 0.72, 1], opacity: [null, 0.45, 1] }, index * 0.035, 0.36);
        });
      } else if (effect === "home") {
        origin(svg, "center bottom");
        play(
          svg,
          { y: [null, -2.1, -0.5], scaleX: [null, 1.06, 1.02], scaleY: [null, 0.95, 1.02] },
          0,
          0.4,
        );
        if (paths[1]) {
          origin(paths[1], "center bottom");
          play(paths[1], { scaleY: [null, 0.55, 1] }, 0.06, 0.36);
        }
      } else if (effect === "star") {
        play(svg, { rotate: [null, -18, 8, 0], scale: [null, 0.9, 1.18, 1.08] }, 0, 0.5);
        if (sparkle) {
          origin(sparkle);
          play(
            sparkle,
            {
              opacity: [null, 1, 0],
              scale: [null, 1, 0.7],
              rotate: [null, 16, 25],
              y: [null, -1, -2],
            },
            0.12,
            0.4,
          );
        }
      } else if (effect === "menu") {
        paths.forEach((path, index) =>
          play(path, { x: [null, index % 2 ? -2.5 : 2.5, 0] }, index * 0.025),
        );
      } else if (effect === "search") play(svg, { rotate: [null, -10, 0], scale: [null, 1.08, 1] });
      else if (effect === "add") play(svg, { rotate: [null, 90], scale: [null, 0.9, 1] });
      else play(svg, { x: [null, 2, 0] });
    };
    const restore = (immediate = false) => {
      engaged = false;
      stop();
      const current = generation;
      host.dataset.iconMotionState = animated.size && !immediate ? "returning" : "idle";
      const controls = [...animated].map((element) =>
        animate(element, element === sparkle ? { ...REST, opacity: 0 } : REST, {
          duration: immediate ? 0 : 0.2,
          ease: [0.22, 1, 0.36, 1],
        }),
      );
      running.push(...controls);
      if (!immediate)
        void Promise.all(controls).then(() => {
          if (generation === current) host.dataset.iconMotionState = "idle";
        });
    };
    const enter = () => {
      pointerInside = true;
      start();
    };
    const leave = () => {
      pointerInside = false;
      if (!focused) restore();
    };
    const focus = () => {
      focused = true;
      start();
    };
    const blur = (event: FocusEvent) => {
      if (!(event.relatedTarget instanceof Node) || !control.contains(event.relatedTarget)) {
        focused = false;
        if (!pointerInside) restore();
      }
    };
    control.addEventListener("mouseenter", enter);
    control.addEventListener("mouseleave", leave);
    control.addEventListener("focusin", focus);
    control.addEventListener("focusout", blur);
    return () => {
      restore(true);
      control.removeEventListener("mouseenter", enter);
      control.removeEventListener("mouseleave", leave);
      control.removeEventListener("focusin", focus);
      control.removeEventListener("focusout", blur);
    };
  }, [effect, reduced]);
  return (
    <span
      ref={scope}
      className="relative inline-flex flex-none items-center justify-center leading-none [&>svg]:block [&>svg]:flex-none [&>svg]:origin-center [&>svg]:overflow-visible"
      data-icon-motion={effect}
      data-icon-motion-state="idle"
      aria-hidden="true"
    >
      {children}
      {effect === "star" && (
        <span data-icon-sparkle className="pointer-events-none absolute -right-1 -top-1 opacity-0">
          <Sparkles size={9} />
        </span>
      )}
    </span>
  );
}

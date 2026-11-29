import { useEffect, useMemo, useRef, useState } from "react";
import type { Editor } from "@tiptap/core";
import { animate, motion, useMotionValue, useReducedMotion, useTransform } from "motion/react";
import { buildOutlinePath, OUTLINE_ROW_HEIGHT, pointOnOutlinePath } from "./doc-outline-path";
export interface DocHeading {
  text: string;
  level: number;
  pos: number;
}

/** Follow the document's own scroll surface without moving the editing selection. */
export function DocOutline({
  editor,
  headings,
  open = true,
}: {
  editor: Editor;
  headings: DocHeading[];
  open?: boolean;
}) {
  const [active, setActive] = useState(-1),
    [hovered, setHovered] = useState<number | null>(null);
  const list = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  const rail = useMemo(() => buildOutlinePath(headings), [headings]);
  const marker = Math.min(hovered ?? active, headings.length - 1);
  const distance = useMotionValue(0);
  const dotX = useTransform(distance, (value) => pointOnOutlinePath(rail, value).x);
  const dotY = useTransform(distance, (value) => pointOnOutlinePath(rail, value).y);
  const progress = useTransform(distance, (value) =>
    rail.length ? Math.max(0, Math.min(1, value / rail.length)) : 0,
  );
  useEffect(() => {
    const target = rail.anchors[marker]?.distance ?? 0;
    if (reduced) {
      distance.set(target);
      return;
    }
    const animation = animate(distance, target, {
      duration: 0.38,
      ease: [0.22, 1, 0.36, 1],
    });
    return () => animation.stop();
  }, [distance, marker, rail, reduced]);
  useEffect(() => {
    if (!open) return;
    const scroll = editor.view.dom.closest(".doc-paper-scroll");
    if (!scroll) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      const edge = scroll.getBoundingClientRect().top + 100;
      let index = -1;
      for (let i = 0; i < headings.length; i++) {
        const element = editor.view.nodeDOM(headings[i].pos);
        if (element instanceof HTMLElement && element.getBoundingClientRect().top <= edge)
          index = i;
      }
      if (
        scroll.scrollHeight > scroll.clientHeight &&
        scroll.scrollTop + scroll.clientHeight >= scroll.scrollHeight - 3
      )
        index = headings.length - 1;
      setActive(index);
    };
    const queue = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    const observer = new ResizeObserver(queue);
    observer.observe(editor.view.dom);
    scroll.addEventListener("scroll", queue, { passive: true });
    update();
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      scroll.removeEventListener("scroll", queue);
    };
  }, [editor, headings, open]);
  useEffect(() => {
    const element = list.current;
    if (!element || active < 0) return;
    const top = active * OUTLINE_ROW_HEIGHT;
    if (top < element.scrollTop) element.scrollTop = top;
    else if (top + OUTLINE_ROW_HEIGHT > element.scrollTop + element.clientHeight)
      element.scrollTop = top + OUTLINE_ROW_HEIGHT - element.clientHeight;
  }, [active]);
  const go = (index: number) => {
    const scroll = editor.view.dom.closest(".doc-paper-scroll");
    const element = index < 0 ? null : editor.view.nodeDOM(headings[index].pos);
    if (scroll instanceof HTMLElement) {
      const top =
        element instanceof HTMLElement
          ? element.getBoundingClientRect().top -
            scroll.getBoundingClientRect().top +
            scroll.scrollTop -
            72
          : 0;
      scroll.scrollTo({ top, behavior: reduced ? "instant" : "smooth" });
      setActive(index);
    }
  };
  return (
    <aside
      className={`doc-outline absolute inset-y-0 left-0 z-20 flex w-[204px] overflow-hidden bg-transparent transition-[transform,opacity] duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none max-[1050px]:w-[min(180px,40vw)] ${open ? "translate-x-0 opacity-100" : "pointer-events-none -translate-x-3 opacity-0"}`}
      aria-label="文档目录"
      aria-hidden={!open || undefined}
      inert={!open}
      data-outline-state={open ? "open" : "closed"}
    >
      <div className="flex min-h-0 w-[204px] shrink-0 flex-col py-6 pl-4 pr-3 max-[1050px]:w-[min(180px,40vw)]">
        <div
          ref={list}
          className="doc-outline-list min-h-0 overflow-y-auto"
          onMouseLeave={() => setHovered(null)}
        >
          {headings.length ? (
            <nav className="relative" style={{ height: rail.height }} aria-label="章节">
              <svg
                aria-hidden="true"
                data-outline-rail
                className="doc-outline-marker pointer-events-none absolute left-0 top-0 overflow-visible"
                width={rail.width}
                height={rail.height}
              >
                <path
                  d={rail.d}
                  fill="none"
                  stroke="var(--slate-5)"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <motion.path
                  d={rail.d}
                  fill="none"
                  stroke="var(--slate-9)"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  style={{ pathLength: progress }}
                />
                <circle cx={rail.anchors[0].x} cy={rail.anchors[0].y} r="2" fill="var(--slate-8)" />
                {rail.anchors.length > 1 && (
                  <circle
                    cx={rail.anchors.at(-1)!.x}
                    cy={rail.anchors.at(-1)!.y}
                    r="2"
                    fill="var(--slate-5)"
                  />
                )}
                <motion.circle
                  cx={dotX}
                  cy={dotY}
                  r="2.75"
                  fill="var(--app-primary)"
                  initial={false}
                  animate={{ opacity: marker >= 0 ? 1 : 0 }}
                  transition={{ duration: reduced ? 0 : 0.12 }}
                />
              </svg>
              {headings.map((heading, index) => (
                <button
                  key={heading.pos}
                  className={`doc-outline-entry block h-8 w-full truncate rounded-md pr-1 text-left text-xs outline-none transition-colors duration-150 focus-visible:bg-ui-hover focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ui-ring ${marker === index ? "font-medium text-ui-accent-strong" : "text-ui-muted hover:text-ui-text"}`}
                  style={{ paddingLeft: rail.anchors[index].x + 18 }}
                  onMouseEnter={() => setHovered(index)}
                  onFocus={() => setHovered(index)}
                  onBlur={() => setHovered(null)}
                  onClick={() => go(index)}
                  title={heading.text}
                  aria-current={active === index ? "location" : undefined}
                >
                  {heading.text}
                </button>
              ))}
            </nav>
          ) : (
            <p className="px-1 text-xs leading-6 text-ui-muted">
              使用标题 1–3 组织内容，目录会自动生成。
            </p>
          )}
        </div>
      </div>
    </aside>
  );
}

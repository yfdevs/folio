import { SheetFormulaFunction } from "@folio/components/icons";
import { useId, useLayoutEffect, useRef, useState } from "react";
import { MenuPortal } from "@folio/components/menu";
import { menuItem, menuPanel } from "@folio/components/styles";
import { navigateMenu } from "@folio/components/menu-keyboard";
import { FORMULA_QUICK_LIST } from "./workbook-templates";

export function SheetFunctionMenu({
  disabled,
  onSelect,
}: {
  disabled: boolean;
  onSelect: (snippet: string) => void;
}) {
  const [position, setPosition] = useState<{ left: number; top: number; width: number } | null>(
    null,
  );
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const id = useId();
  const close = (restore = false) => {
    setPosition(null);
    if (restore) trigger.current?.focus({ preventScroll: true });
  };
  const open = () => {
    const rect = trigger.current?.getBoundingClientRect();
    if (!rect) return;
    const width = Math.min(288, innerWidth - 16);
    const height = Math.min(366, innerHeight - 16);
    setPosition({
      width,
      left: rect.left,
      top:
        rect.bottom + height + 6 <= innerHeight - 8
          ? rect.bottom + 6
          : Math.max(8, rect.top - height - 6),
    });
  };
  useLayoutEffect(() => {
    if (!position) return;
    panel.current?.querySelector<HTMLButtonElement>("button")?.focus({ preventScroll: true });
    const outside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!panel.current?.contains(target) && !trigger.current?.contains(target)) close();
    };
    const keyboard = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        close(true);
      } else if (event.key === "Tab") close();
      else if (panel.current?.contains(document.activeElement)) navigateMenu(event, panel.current);
    };
    const scroll = (event: Event) => {
      if (!(event.target instanceof Node) || !panel.current?.contains(event.target)) close();
    };
    const resize = () => close();
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("keydown", keyboard, true);
    window.addEventListener("scroll", scroll, true);
    window.addEventListener("resize", resize);
    return () => {
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("keydown", keyboard, true);
      window.removeEventListener("scroll", scroll, true);
      window.removeEventListener("resize", resize);
    };
  }, [Boolean(position)]);
  return (
    <>
      <button
        ref={trigger}
        type="button"
        aria-label="插入函数"
        aria-haspopup="menu"
        aria-expanded={!!position}
        aria-controls={position ? id : undefined}
        disabled={disabled}
        onClick={() => (position ? close() : open())}
        onKeyDown={(event) => {
          if (["ArrowDown", "ArrowUp"].includes(event.key)) {
            event.preventDefault();
            open();
          }
        }}
        className={`grid size-7 shrink-0 place-items-center text-xs outline-none transition-colors duration-150 hover:text-ui-accent focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ui-ring disabled:opacity-40 ${position ? "text-ui-accent-strong" : "text-ui-muted"}`}
      >
        <SheetFormulaFunction size={18} />
      </button>
      <MenuPortal>
        {position && (
          <div
            ref={panel}
            id={id}
            role="menu"
            aria-label="常用函数"
            data-sheet-function-menu
            data-menu-anchor-top={trigger.current?.getBoundingClientRect().top}
            data-menu-anchor-bottom={trigger.current?.getBoundingClientRect().bottom}
            style={position}
            className={`${menuPanel} flex flex-col`}
          >
            {FORMULA_QUICK_LIST.map((fn) => (
              <button
                key={fn.name}
                type="button"
                role="menuitem"
                title={`${fn.name} · ${fn.summary}`}
                className={`${menuItem} shrink-0 text-left active:bg-ui-pressed`}
                onClick={() => {
                  close(true);
                  onSelect(fn.snippet);
                }}
              >
                <span className="w-20 shrink-0 font-normal">{fn.name}</span>
                <span className="min-w-0 truncate text-ui-muted">{fn.summary}</span>
              </button>
            ))}
          </div>
        )}
      </MenuPortal>
    </>
  );
}

import { AnimatedIcon } from "@folio/components/animated-icon";
import { useId, useLayoutEffect, useRef, useState } from "react";
import { Plus } from "@folio/components/icons";
import { DocColorIcon, SheetColorIcon } from "@folio/components/resource-icons";
import { controlFocus, menuItem, menuPanel } from "@folio/components/styles";
import { MenuPortal } from "@folio/components/menu";
import { navigateMenu } from "@folio/components/menu-keyboard";
import type { ResourceKind } from "./workbench-library";

export function NewResourceMenu({ onCreate }: { onCreate: (kind: ResourceKind) => void }) {
  const [position, setPosition] = useState<{ left: number; top: number; width: number } | null>(
    null,
  );
  const trigger = useRef<HTMLButtonElement>(null),
    panel = useRef<HTMLDivElement>(null);
  const id = useId();
  const close = (restore = false) => {
    setPosition(null);
    if (restore) trigger.current?.focus();
  };
  const open = () => {
    const rect = trigger.current?.getBoundingClientRect();
    if (!rect) return;
    setPosition({ width: 132, left: rect.left, top: rect.bottom + 6 });
  };
  useLayoutEffect(() => {
    if (!position) return;
    panel.current?.querySelector<HTMLButtonElement>("button")?.focus({ preventScroll: true });
    const outside = (event: PointerEvent) => {
      if (
        !panel.current?.contains(event.target as Node) &&
        !trigger.current?.contains(event.target as Node)
      )
        close();
    };
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        close(true);
      } else if (event.key === "Tab") close(true);
      else if (panel.current?.contains(document.activeElement)) navigateMenu(event, panel.current);
    };
    const viewport = (event: Event) => {
      if (!panel.current?.contains(event.target as Node)) close();
    };
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("keydown", key, true);
    window.addEventListener("scroll", viewport, true);
    window.addEventListener("resize", viewport);
    return () => {
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("keydown", key, true);
      window.removeEventListener("scroll", viewport, true);
      window.removeEventListener("resize", viewport);
    };
  }, [position]);
  return (
    <>
      <button
        ref={trigger}
        type="button"
        aria-label="新建资源"
        aria-haspopup="menu"
        aria-expanded={!!position}
        aria-controls={position ? id : undefined}
        className={`inline-flex h-6 items-center gap-1 rounded-md px-1.5 text-[11px] text-ui-muted hover:bg-ui-hover hover:text-ui-accent ${controlFocus}`}
        onClick={() => (position ? close() : open())}
        onKeyDown={(event) => {
          if (!position && ["ArrowDown", "ArrowUp"].includes(event.key)) {
            event.preventDefault();
            open();
          }
        }}
      >
        <Plus size={13} />
        新建
      </button>
      <MenuPortal>
        {position && (
          <div
            ref={panel}
            id={id}
            role="menu"
            aria-label="新建资源"
            className={menuPanel}
            data-menu-anchor-top={trigger.current?.getBoundingClientRect().top}
            data-menu-anchor-bottom={trigger.current?.getBoundingClientRect().bottom}
            style={position}
          >
            {(["doc", "sheet"] as const).map((kind) => {
              const Icon = kind === "doc" ? DocColorIcon : SheetColorIcon;
              return (
                <button
                  key={kind}
                  type="button"
                  role="menuitem"
                  className={`${menuItem} py-2`}
                  onClick={() => {
                    close(true);
                    onCreate(kind);
                  }}
                >
                  <AnimatedIcon effect={kind === "doc" ? "document" : "sheet"}>
                    <Icon size={23} />
                  </AnimatedIcon>
                  <span className="flex flex-col items-start gap-0.5">
                    <span>{kind === "doc" ? "新建文档" : "新建表格"}</span>
                    <span className="text-[10px] text-ui-muted">
                      {kind === "doc" ? "记录想法与协作写作" : "整理数据与分析"}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </MenuPortal>
    </>
  );
}

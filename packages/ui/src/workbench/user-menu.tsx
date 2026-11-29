import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { MoreVertical, Pencil, Trash2 } from "@folio/components/icons";
import { MenuPortal } from "@folio/components/menu";
import { navigateMenu } from "@folio/components/menu-keyboard";
import { controlFocus, menuItem, menuPanel } from "@folio/components/styles";
import { Tooltip } from "@folio/components/tooltip";
import { Avatar } from "../components/brand";
import { colorFor } from "../lib/presence";

export function WorkbenchUserMenu({
  name,
  userId,
  visible,
  trashCount,
  trashActive,
  onEditName,
  onTrash,
}: {
  name: string;
  userId: number;
  visible: boolean;
  trashCount: number;
  trashActive: boolean;
  onEditName: () => void;
  onTrash?: () => void;
}) {
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const id = useId();
  const [position, setPosition] = useState<{ left: number; top: number } | null>(null);
  const close = (restore = false) => {
    setPosition(null);
    if (restore) trigger.current?.focus({ preventScroll: true });
  };
  const open = () => {
    const rect = trigger.current?.getBoundingClientRect();
    if (rect) setPosition({ left: Math.max(8, rect.right - 132), top: rect.top });
  };
  useEffect(() => {
    if (!visible) setPosition(null);
  }, [visible]);
  useLayoutEffect(() => {
    if (!position || !visible) return;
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
    window.addEventListener("resize", viewport);
    window.addEventListener("scroll", viewport, true);
    return () => {
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("keydown", key, true);
      window.removeEventListener("resize", viewport);
      window.removeEventListener("scroll", viewport, true);
    };
  }, [position, visible]);
  return (
    <div
      className="flex h-14 shrink-0 items-center gap-1 border-t border-ui-border/70 px-2"
      data-workbench-user
    >
      <button
        type="button"
        aria-label={`修改昵称：${name}`}
        onClick={onEditName}
        className={`flex h-10 min-w-0 flex-1 items-center gap-2.5 rounded-md px-1.5 text-left hover:bg-ui-hover ${controlFocus}`}
      >
        <Avatar name={name} size={28} color={colorFor(userId - 1)} />
        <span className="min-w-0 truncate text-xs font-medium text-ui-text">{name}</span>
      </button>
      <Tooltip title="用户菜单">
        <button
          ref={trigger}
          type="button"
          aria-label="用户菜单"
          aria-haspopup="menu"
          aria-expanded={!!position && visible}
          aria-controls={position && visible ? id : undefined}
          onClick={() => (position ? close() : open())}
          onKeyDown={(event) => {
            if (!position && ["ArrowDown", "ArrowUp"].includes(event.key)) {
              event.preventDefault();
              open();
            }
          }}
          className={`grid size-7 shrink-0 place-items-center rounded-md text-ui-muted hover:bg-ui-hover hover:text-ui-text ${controlFocus} ${position ? "bg-ui-hover text-ui-text" : ""}`}
        >
          <MoreVertical size={16} />
        </button>
      </Tooltip>
      <MenuPortal>
        {position && visible && (
          <div
            ref={panel}
            id={id}
            role="menu"
            aria-label="用户菜单"
            className={menuPanel}
            data-menu-side="top"
            data-menu-align="end"
            data-menu-anchor-right={trigger.current?.getBoundingClientRect().right}
            data-menu-anchor-top={trigger.current?.getBoundingClientRect().top}
            data-menu-anchor-bottom={trigger.current?.getBoundingClientRect().bottom}
            style={position}
          >
            <button
              type="button"
              role="menuitem"
              className={`${menuItem} py-1.5`}
              onClick={() => {
                close(true);
                onEditName();
              }}
            >
              <Pencil size={15} />
              修改昵称
            </button>
            {onTrash && (
              <button
                type="button"
                role="menuitem"
                aria-current={trashActive ? "page" : undefined}
                className={`${menuItem} py-1.5 ${trashActive ? "bg-ui-accent-soft text-ui-accent-strong" : ""}`}
                onClick={() => {
                  close(true);
                  onTrash();
                }}
              >
                <Trash2 size={15} />
                <span className="flex-1">回收站</span>
                {trashCount > 0 && (
                  <span className="text-[10px] tabular-nums text-ui-muted">{trashCount}</span>
                )}
              </button>
            )}
          </div>
        )}
      </MenuPortal>
    </div>
  );
}

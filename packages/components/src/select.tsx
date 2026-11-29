import { useId, useLayoutEffect, useRef, useState } from "react";
import { MenuPortal } from "./menu";
import { Check, ChevronDown } from "./icons";
import { cn } from "./utils";
import { controlFocus, menuItem, menuPanel, selectedControl } from "./styles";
import { navigateMenu } from "./menu-keyboard";

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}
export interface SelectProps {
  id?: string;
  value: string;
  options: readonly SelectOption[];
  onChange: (value: string) => void;
  ariaLabel?: string;
  title?: string;
  displayLabel?: string;
  disabled?: boolean;
  className?: string;
  chevronSize?: number;
  menuMinWidth?: number;
  dataAttr?: Record<string, string | boolean | undefined>;
}

export function Select({
  id,
  value,
  options,
  onChange,
  ariaLabel,
  displayLabel,
  disabled,
  className,
  chevronSize = 14,
  menuMinWidth,
  dataAttr,
}: SelectProps) {
  const [position, setPosition] = useState<{
    left: number;
    top: number;
    width: number;
    zIndex: number;
  } | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const menuId = useId();
  const selected = options.find((option) => option.value === value) ?? options[0];
  const computePosition = () => {
    const rect = trigger.current?.getBoundingClientRect();
    if (!rect) return null;
    const width = Math.min(Math.max(menuMinWidth ?? 0, 132), innerWidth - 16);
    const height = Math.min(options.length * 28 + Math.max(0, options.length - 1) * 2 + 8, 288);
    // Portaled options must sit above the dialog that contains their trigger.
    let zIndex = 120;
    for (let parent = trigger.current?.parentElement; parent; parent = parent.parentElement) {
      const layer = Number.parseInt(getComputedStyle(parent).zIndex, 10);
      if (Number.isFinite(layer)) zIndex = Math.max(zIndex, layer + 1);
    }
    return {
      zIndex,
      width,
      left: rect.left,
      top:
        rect.bottom + height + 6 <= innerHeight - 8
          ? rect.bottom + 6
          : Math.max(8, rect.top - height - 6),
    };
  };
  const close = (restoreFocus = false) => {
    setPosition(null);
    if (restoreFocus) trigger.current?.focus({ preventScroll: true });
  };
  useLayoutEffect(() => {
    if (!position) return;
    const selected = menu.current?.querySelector<HTMLButtonElement>(
      '[aria-selected="true"]:not(:disabled)',
    );
    (selected ?? menu.current?.querySelector<HTMLButtonElement>("button:not(:disabled)"))?.focus({
      preventScroll: true,
    });
    const pointer = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!menu.current?.contains(target) && !trigger.current?.contains(target)) close();
    };
    const keyboard = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        close(true);
      } else if (event.key === "Tab") close(true);
      else if (menu.current?.contains(document.activeElement)) navigateMenu(event, menu.current);
    };
    const reposition = () => setPosition(computePosition());
    document.addEventListener("pointerdown", pointer, true);
    document.addEventListener("keydown", keyboard, true);
    window.addEventListener("resize", reposition);
    window.addEventListener("scroll", reposition, true);
    return () => {
      document.removeEventListener("pointerdown", pointer, true);
      document.removeEventListener("keydown", keyboard, true);
      window.removeEventListener("resize", reposition);
      window.removeEventListener("scroll", reposition, true);
    };
  }, [Boolean(position), value, options.length, menuMinWidth]);
  return (
    <>
      <button
        ref={trigger}
        id={id}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-controls={position ? menuId : undefined}
        aria-expanded={Boolean(position)}
        aria-label={ariaLabel}
        disabled={disabled}
        onClick={() => (position ? close() : setPosition(computePosition()))}
        onKeyDown={(event) => {
          if (!position && ["ArrowDown", "ArrowUp"].includes(event.key)) {
            event.preventDefault();
            event.stopPropagation();
            setPosition(computePosition());
          }
        }}
        data-select-value={value}
        data-select-options={options.map((option) => option.value + ":" + option.label).join("|")}
        {...dataAttr}
        className={cn(
          "inline-flex h-7 min-w-20 shrink-0 items-center justify-between gap-2 rounded-md border border-ui-border bg-ui-panel px-2 text-xs text-ui-text hover:bg-ui-hover",
          controlFocus,
          position && "bg-ui-accent-soft text-ui-accent-strong",
          className,
          "enabled:focus:border-ui-accent enabled:aria-expanded:border-ui-accent",
        )}
      >
        <span className="truncate">{displayLabel ?? selected?.label ?? ""}</span>
        <ChevronDown
          size={chevronSize}
          aria-hidden
          className={cn(
            "shrink-0 text-ui-muted transition-transform duration-100 motion-reduce:transition-none",
            position && "rotate-180",
          )}
        />
      </button>
      <MenuPortal>
        {position && (
          <div
            ref={menu}
            id={menuId}
            role="listbox"
            aria-label={ariaLabel}
            data-menu-anchor-top={trigger.current?.getBoundingClientRect().top}
            data-menu-anchor-bottom={trigger.current?.getBoundingClientRect().bottom}
            style={{ ...position, minWidth: menuMinWidth }}
            className={cn(menuPanel, "max-h-72 flex flex-col")}
            onPointerDown={(event) => event.stopPropagation()}
          >
            {options.map((option) => (
              <button
                key={option.value}
                type="button"
                role="option"
                tabIndex={-1}
                title={option.label}
                aria-selected={option.value === value}
                disabled={option.disabled}
                onClick={() => {
                  onChange(option.value);
                  close(true);
                }}
                className={cn(
                  menuItem,
                  "shrink-0 justify-between",
                  option.value === value && [selectedControl, "hover:bg-ui-accent-soft"],
                )}
              >
                <span className="truncate">{option.label}</span>
                <Check
                  size={14}
                  aria-hidden
                  className={cn("shrink-0", option.value !== value && "invisible")}
                />
              </button>
            ))}
          </div>
        )}
      </MenuPortal>
    </>
  );
}

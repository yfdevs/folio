import { useId, useLayoutEffect, useRef, useState } from "react";
import type { Editor } from "@tiptap/core";
import { ColorPalette } from "@folio/components/color-palette";
import { ColorToolIcon } from "@folio/components/color-tool-icon";
import { menuPanel } from "@folio/components/styles";
import {
  selectedToolbarControl,
  toolbarColorControl,
} from "../../components/editor-control-styles";
import { MenuPortal } from "@folio/components/menu";
import { Tooltip } from "@folio/components/tooltip";
import { navigateMenu } from "@folio/components/menu-keyboard";

export function DocColorButton({
  editor,
  mode,
  value,
}: {
  editor: Editor;
  mode: "font" | "fill";
  value: string;
}) {
  const [position, setPosition] = useState<{ left: number; top: number; width: number } | null>(
    null,
  );
  const trigger = useRef<HTMLButtonElement>(null),
    panel = useRef<HTMLDivElement>(null);
  const id = useId();
  const label = mode === "font" ? "字体颜色" : "背景色";
  const close = (restore = false) => {
    setPosition(null);
    if (restore) trigger.current?.focus({ preventScroll: true });
  };
  useLayoutEffect(() => {
    if (!position) return;
    (
      panel.current?.querySelector<HTMLButtonElement>('[aria-checked="true"]') ??
      panel.current?.querySelector<HTMLButtonElement>("button")
    )?.focus({ preventScroll: true });
    const outside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!trigger.current?.contains(target) && !panel.current?.contains(target)) close();
    };
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        close(true);
      } else if (
        panel.current?.contains(document.activeElement) &&
        !(document.activeElement instanceof HTMLInputElement)
      )
        navigateMenu(event, panel.current);
    };
    const scroll = (event: Event) => {
      if (!panel.current?.contains(event.target as Node)) close();
    };
    const focus = (event: FocusEvent) => {
      const target = event.target as Node;
      if (!trigger.current?.contains(target) && !panel.current?.contains(target)) close();
    };
    const resize = () => close();
    document.addEventListener("focusin", focus);
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("keydown", key, true);
    window.addEventListener("scroll", scroll, true);
    window.addEventListener("resize", resize);
    return () => {
      document.removeEventListener("focusin", focus);
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("keydown", key, true);
      window.removeEventListener("scroll", scroll, true);
      window.removeEventListener("resize", resize);
    };
  }, [position]);
  return (
    <>
      <Tooltip title={label}>
        <button
          ref={trigger}
          type="button"
          aria-label={label}
          aria-haspopup="dialog"
          aria-expanded={!!position}
          aria-controls={position ? id : undefined}
          disabled={!editor.isEditable}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => {
            if (position) {
              close();
              return;
            }
            const rect = trigger.current?.getBoundingClientRect();
            if (!rect) return;
            const width = Math.min(272, window.innerWidth - 16);
            setPosition({
              width,
              left: Math.max(8, Math.min(rect.left, window.innerWidth - width - 8)),
              top:
                rect.bottom + 364 <= window.innerHeight - 8
                  ? rect.bottom + 4
                  : Math.max(8, rect.top - 364),
            });
          }}
          className={`${toolbarColorControl} ${position ? selectedToolbarControl : ""}`}
        >
          <ColorToolIcon kind={mode === "font" ? "text" : "fill"} color={value} />
        </button>
      </Tooltip>
      <MenuPortal>
        {position && (
          <div
            ref={panel}
            id={id}
            role="dialog"
            aria-label={label}
            className={menuPanel}
            style={position}
          >
            <ColorPalette
              value={value}
              mode={mode}
              onChange={(color) => {
                close();
                const chain = editor.chain().focus();
                if (mode === "font") {
                  if (color) chain.setColor(color).run();
                  else chain.unsetColor().run();
                } else if (color) chain.setBackgroundColor(color).run();
                else chain.unsetBackgroundColor().run();
              }}
            />
          </div>
        )}
      </MenuPortal>
    </>
  );
}

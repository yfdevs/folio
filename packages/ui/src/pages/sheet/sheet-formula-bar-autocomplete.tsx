import { useEffect, useRef } from "react";
import { MenuPortal } from "@folio/components/menu";
import { cn } from "@folio/components/utils";
import { menuItem, menuPanel, selectedControl } from "@folio/components/styles";

import {
  FORMULA_CATEGORY_LABELS,
  resolveActiveArgHighlightIndex,
  type FormulaCaretInspection,
} from "./sheet-formula-autocomplete";

export interface FormulaPopoverAnchorRect {
  left: number;
  bottom: number;
  width: number;
}

export interface SheetFormulaBarAutocompleteProps {
  inspection: FormulaCaretInspection;
  anchorRect: FormulaPopoverAnchorRect | null;
  selectedIndex: number;
  onHoverIndex: (idx: number) => void;
  onSelectFunction: (fnName: string) => void;
}

function renderMatchedName(name: string, prefix: string) {
  const upperPrefix = prefix.toUpperCase();
  const idx = upperPrefix ? name.indexOf(upperPrefix) : -1;
  if (idx < 0) return <span>{name}</span>;
  const before = name.slice(0, idx);
  const match = name.slice(idx, idx + upperPrefix.length);
  const after = name.slice(idx + upperPrefix.length);
  return (
    <>
      {before && <span>{before}</span>}
      <span className="text-ui-accent">{match}</span>
      {after && <span>{after}</span>}
    </>
  );
}

export function SheetFormulaBarAutocomplete({
  inspection,
  anchorRect,
  selectedIndex,
  onHoverIndex,
  onSelectFunction,
}: SheetFormulaBarAutocompleteProps) {
  const activeItemRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (inspection.mode === "complete") {
      activeItemRef.current?.scrollIntoView?.({ block: "nearest" });
    }
  }, [inspection.mode, selectedIndex]);

  if (inspection.mode === "none" || !anchorRect) return <MenuPortal />;

  const vw = typeof window !== "undefined" ? window.innerWidth : 1280;
  const vh = typeof window !== "undefined" ? window.innerHeight : 800;

  let content: React.ReactNode = null;

  if (inspection.mode === "complete") {
    const width = Math.min(348, vw - 16);
    const left = Math.max(8, Math.min(anchorRect.left, vw - width - 8));
    const top = Math.min(anchorRect.bottom + 4, Math.max(8, vh - 280));
    const safeIdx = Math.max(0, Math.min(selectedIndex, inspection.matches.length - 1));

    content = (
      <div
        role="listbox"
        aria-label={"公式自动补全"}
        data-sheet-formula-autocomplete
        data-menu-sizing="panel"
        style={{ left, top, width }}
        onMouseDown={(e) => e.preventDefault()}
        onPointerDown={(e) => e.preventDefault()}
        className={cn(menuPanel, "z-[130] max-h-[min(280px,80dvh)] text-xs")}
      >
        <div>
          {inspection.matches.map((spec, idx) => {
            const active = idx === safeIdx;
            return (
              <button
                key={spec.name}
                ref={active ? activeItemRef : undefined}
                type="button"
                role="option"
                aria-selected={active}
                data-sheet-formula-option={spec.name}
                onMouseEnter={() => onHoverIndex(idx)}
                onClick={() => onSelectFunction(spec.name)}
                className={cn(
                  menuItem,
                  "flex-col items-stretch gap-0.5 active:bg-ui-pressed",
                  active && selectedControl,
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="min-w-0 truncate font-mono text-xs font-medium">
                    {renderMatchedName(spec.name, inspection.prefix)}
                    <span className="font-normal text-ui-muted">
                      ({spec.args.slice(0, 3).join(", ")}
                      {spec.args.length > 3 ? ", ..." : ""})
                    </span>
                  </span>
                  <span
                    className={cn(
                      "shrink-0 rounded-md bg-ui-canvas px-1.5 text-[10px] text-ui-muted",
                      active && "bg-ui-accent-soft text-ui-accent-strong",
                    )}
                  >
                    {FORMULA_CATEGORY_LABELS[spec.category]}
                  </span>
                </div>
                <span className="truncate text-[11px] text-ui-muted">{spec.description}</span>
              </button>
            );
          })}
        </div>
      </div>
    );
  } else if (inspection.mode === "signature") {
    const width = Math.min(416, vw - 16);
    const left = Math.max(8, Math.min(anchorRect.left, vw - width - 8));
    const top = Math.min(anchorRect.bottom + 4, Math.max(8, vh - 120));
    const { spec, activeArgIndex } = inspection;
    const highlightIdx = resolveActiveArgHighlightIndex(spec.args, activeArgIndex);

    content = (
      <div
        role="tooltip"
        aria-label={"函数参数提示"}
        data-sheet-formula-signature={spec.name}
        style={{ left, top, maxWidth: width }}
        onMouseDown={(e) => e.preventDefault()}
        onPointerDown={(e) => e.preventDefault()}
        className={cn(menuPanel, "z-[130] px-3 py-2 text-xs")}
      >
        <div className="flex flex-wrap items-center gap-x-0.5 gap-y-1 font-mono text-[12.5px] leading-snug">
          <span className="font-semibold text-[#1f2329]">{spec.name}(</span>
          {spec.args.length === 0 ? (
            <span className="text-[#8f959e]">{"无参数"}</span>
          ) : (
            spec.args.map((arg, idx) => {
              const isActive = idx === highlightIdx;
              return (
                <span key={`${arg}-${idx}`} className="inline-flex items-center">
                  <span
                    data-sheet-formula-active-arg={isActive ? String(activeArgIndex) : undefined}
                    className={
                      isActive
                        ? "rounded-md bg-ui-accent-soft px-1 py-0.5 font-semibold text-ui-accent-strong"
                        : "text-[#646a73]"
                    }
                  >
                    {arg}
                  </span>
                  {idx < spec.args.length - 1 && <span className="pr-1 text-[#8f959e]">,</span>}
                </span>
              );
            })
          )}
          <span className="font-semibold text-[#1f2329]">)</span>
        </div>
        <p className="mt-1 text-[11.5px] leading-relaxed text-[#646a73]">{spec.description}</p>
      </div>
    );
  }

  return <MenuPortal>{content}</MenuPortal>;
}

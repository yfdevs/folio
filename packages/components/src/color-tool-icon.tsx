import type { CSSProperties } from "react";
import { SheetFormatFill, SheetFormatTextColor } from "./icons";

function needsContrast(color: string): boolean {
  let hex = color.replace(/^#/, "");
  if (hex.length === 3)
    hex = hex
      .split("")
      .map((value) => value + value)
      .join("");
  if (!/^[\da-f]{6}$/i.test(hex)) return color === "white";
  const [r, g, b] = [0, 2, 4].map((offset) => Number.parseInt(hex.slice(offset, offset + 2), 16));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 200;
}

export function ColorToolIcon({ kind, color }: { kind: "text" | "fill"; color?: string }) {
  const Icon = kind === "text" ? SheetFormatTextColor : SheetFormatFill;
  const tint = color || (kind === "text" ? "var(--slate-12)" : "var(--slate-9)");
  const lightColor = color && needsContrast(color);
  return (
    <span
      aria-hidden="true"
      className="inline-flex items-center justify-center"
      data-tool-color={color || "none"}
      style={
        {
          "--format-color": tint,
          "--format-border": lightColor ? "var(--slate-10)" : "none",
          "--format-border-width": lightColor ? "0.7" : "0",
        } as CSSProperties
      }
    >
      <Icon
        size={18}
        color={color || undefined}
        stroke={lightColor ? "var(--slate-10)" : kind === "fill" ? "currentColor" : undefined}
        strokeWidth={lightColor ? 0.8 : kind === "fill" ? 0.25 : undefined}
        style={lightColor ? { paintOrder: "stroke fill" } : undefined}
      />
    </span>
  );
}

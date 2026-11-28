import { SheetFormatFill, SheetFormatTextColor } from "../icons";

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
      className="flex flex-col items-center"
      data-tool-color={color || "none"}
    >
      <Icon
        size={18}
        color={color || undefined}
        style={lightColor ? { filter: "drop-shadow(0 0 0.75px var(--slate-11))" } : undefined}
      />
      <span
        data-tool-color-indicator
        className="h-0.5 w-3.5 rounded-full"
        style={{
          backgroundColor: tint,
          boxShadow: lightColor ? "inset 0 0 0 0.5px var(--slate-11)" : undefined,
        }}
      />
    </span>
  );
}

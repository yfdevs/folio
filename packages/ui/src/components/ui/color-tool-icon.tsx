import { FontColor, Highlighter } from "../icons";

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
  const Icon = kind === "text" ? FontColor : Highlighter;
  return (
    <span
      aria-hidden="true"
      className="grid size-4 place-items-center"
      data-tool-color={color || "none"}
    >
      <Icon size={16} />
    </span>
  );
}

export function ColorToolIndicator({ kind, color }: { kind: "text" | "fill"; color?: string }) {
  const tint = color || (kind === "text" ? "#1c2024" : "#60646c");
  const light = needsContrast(tint);
  return (
    <span
      aria-hidden="true"
      data-tool-color-indicator
      className="pointer-events-none absolute -left-1 top-1/2 h-3 w-[3.333px] -translate-y-1/2 rounded-sm"
      style={{
        backgroundColor: tint,
        ...(light ? { boxShadow: "inset 0 0 0 0.5px #60646c" } : {}),
      }}
    />
  );
}

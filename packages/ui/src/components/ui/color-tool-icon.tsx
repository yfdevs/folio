import { FontColor, PaintBucket } from "../icons";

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
  const tint = color || (kind === "text" ? "#1c2024" : "#60646c");
  const light = needsContrast(tint);
  const Icon = kind === "text" ? FontColor : PaintBucket;
  return (
    <span
      aria-hidden="true"
      className="relative grid size-6 place-items-center"
      data-tool-color={color || "none"}
      style={{
        color: tint,
      }}
    >
      <Icon
        size={18}
        className="absolute left-1/2 top-0.5 -translate-x-1/2"
        style={{
          color: light ? "#60646c" : tint,
        }}
      />
      <span
        data-tool-color-indicator
        className="absolute bottom-0.5 left-1/2 h-[3.333px] w-3 -translate-x-1/2 rounded-sm"
        style={{
          backgroundColor: tint,
          ...(light ? { boxShadow: "inset 0 0 0 0.5px #60646c" } : {}),
        }}
      />
    </span>
  );
}

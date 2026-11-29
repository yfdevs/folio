import { useState } from "react";
import { Check, Eraser } from "./icons";
import { formButton, inputControl, menuItem, primaryButton } from "./styles";

const NEUTRALS = [
  "#000000",
  "#1f2329",
  "#434343",
  "#666666",
  "#8c8c8c",
  "#bfbfbf",
  "#d9d9d9",
  "#ffffff",
];
const COLORS = [
  "#fff1f0",
  "#fff7e6",
  "#fffbe6",
  "#f6ffed",
  "#e6fffb",
  "#e6f4ff",
  "#f9f0ff",
  "#fff0f6",
  "#ffccc7",
  "#ffe7ba",
  "#fff1b8",
  "#d9f7be",
  "#b5f5ec",
  "#bae0ff",
  "#efdbff",
  "#ffd6e7",
  "#ff7875",
  "#ffa940",
  "#ffc53d",
  "#73d13d",
  "#36cfc9",
  "#69b1ff",
  "#b37feb",
  "#ff85c0",
  "#f5222d",
  "#fa8c16",
  "#faad14",
  "#52c41a",
  "#13c2c2",
  "#1677ff",
  "#722ed1",
  "#eb2f96",
  "#a8071a",
  "#ad4e00",
  "#ad6800",
  "#237804",
  "#006d75",
  "#003eb3",
  "#391085",
  "#9e1068",
];
const STORE = "folio-recent-colors";
const LEGACY_STORE = "misu-cooperation-recent-colors";
function normalize(value: string) {
  const hex = value.trim().replace(/^#?/, "#");
  return /^#[0-9a-f]{3}$/i.test(hex)
    ? "#" +
        hex
          .slice(1)
          .split("")
          .map((c) => c + c)
          .join("")
          .toLowerCase()
    : /^#[0-9a-f]{6}$/i.test(hex)
      ? hex.toLowerCase()
      : null;
}
function ink(color: string) {
  const n = Number.parseInt(color.slice(1), 16);
  return (n >> 16) * 0.299 + ((n >> 8) & 255) * 0.587 + (n & 255) * 0.114 > 165
    ? "#1f2329"
    : "#ffffff";
}
export interface ColorPaletteProps {
  value: string;
  mode: "font" | "fill";
  onChange: (value: string) => void;
}

export function ColorPalette({ value, mode, onChange }: ColorPaletteProps) {
  const [custom, setCustom] = useState(value || "#1677ff");
  const [recent, setRecent] = useState<string[]>(() => {
    try {
      const parsed: unknown = JSON.parse(
        localStorage.getItem(STORE) ?? localStorage.getItem(LEGACY_STORE) ?? "[]",
      );
      return Array.isArray(parsed)
        ? parsed.filter((v): v is string => typeof v === "string" && normalize(v) === v).slice(0, 8)
        : [];
    } catch {
      return [];
    }
  });
  const selected = normalize(value);
  const customHex = normalize(custom);
  const choose = (hex: string) => {
    if (hex) {
      const next = [hex, ...recent.filter((c) => c !== hex)].slice(0, 8);
      setRecent(next);
      try {
        localStorage.setItem(STORE, JSON.stringify(next));
      } catch {
        /* Storage may be disabled. */
      }
    }
    onChange(hex);
  };
  const swatch = (hex: string, key = hex) => (
    <button
      key={key}
      type="button"
      role="radio"
      aria-checked={selected === hex}
      aria-label={`颜色 ${hex}`}
      onClick={() => choose(hex)}
      className={`grid size-6 place-items-center rounded border outline-none transition-[box-shadow,transform] duration-100 hover:scale-110 hover:shadow-sm focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ui-ring motion-reduce:transition-none ${selected === hex ? "border-ui-accent ring-2 ring-ui-accent/35" : "border-black/10"}`}
      style={{ backgroundColor: hex, color: ink(hex) }}
    >
      {selected === hex && <Check size={14} />}
    </button>
  );
  return (
    <>
      <button type="button" role="menuitem" className={menuItem} onClick={() => choose("")}>
        <Eraser size={14} />
        <span>{mode === "fill" ? "无填充" : "自动字体颜色"}</span>
        {!value && <Check size={13} className="ml-auto text-ui-accent" />}
      </button>
      <div className="mt-1 mb-1.5 flex items-center justify-between px-2 text-xs text-ui-muted">
        <span>常用颜色</span>
        <span className="text-[10px] uppercase">{value || "自动"}</span>
      </div>
      <div
        role="radiogroup"
        aria-label={mode === "fill" ? "填充颜色" : "字体颜色"}
        className="grid grid-cols-8 justify-items-center gap-1.5 px-2"
      >
        {NEUTRALS.map((hex) => swatch(hex))}
        {COLORS.map((hex) => swatch(hex))}
      </div>
      {recent.length > 0 && (
        <>
          <div className="mb-1.5 mt-2 px-2 text-xs text-ui-muted">最近使用</div>
          <div
            role="radiogroup"
            aria-label="最近使用的颜色"
            className="grid grid-cols-8 justify-items-center gap-1.5 px-2"
          >
            {recent.map((hex) => swatch(hex, "recent-" + hex))}
          </div>
        </>
      )}
      <div className="mt-2 border-t border-ui-border pt-2">
        <label className="mb-1 block px-2 text-xs text-ui-muted" htmlFor={`custom-${mode}-color`}>
          自定义颜色
        </label>
        <div className="flex items-center gap-1.5 px-2">
          <span
            aria-hidden
            className="size-5 shrink-0 rounded border border-black/10"
            style={{ backgroundColor: customHex ?? "transparent" }}
          />
          <input
            id={`custom-${mode}-color`}
            aria-label="自定义 HEX 颜色"
            placeholder="#1677ff"
            value={custom}
            onChange={(e) => setCustom(e.target.value)}
            maxLength={7}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                e.stopPropagation();
                if (customHex) choose(customHex);
              }
            }}
            className={`${inputControl} w-24 flex-1 font-mono`}
          />
          <button
            type="button"
            disabled={!customHex}
            className={`${formButton} ${primaryButton}`}
            onClick={() => {
              if (customHex) choose(customHex);
            }}
          >
            应用
          </button>
        </div>
      </div>
    </>
  );
}

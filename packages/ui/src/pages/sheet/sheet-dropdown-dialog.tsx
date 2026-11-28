import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { SheetDataValidation } from "../../lib/api";
import { DialogBackdrop, DialogSurface } from "../../components/ui/dialog-motion";
import { PanelIconButton } from "../../components/ui/panel-icon-button";
import {
  formButton,
  inputControl,
  primaryButton,
  secondaryButton,
  subtleButton,
} from "../../components/ui/control-styles";
import { GripHorizontal, Plus, Trash2, X } from "../../components/icons";
import { formatSheetRectA1, makeRuleId, type SheetRect } from "./sheet-rules";
import { DROPDOWN_COLORS } from "./sheet-dropdown-model";

type Option = { id: string; text: string; color: string };
export function SheetDropdownDialog({
  rule,
  range,
  onSave,
  onRemove,
  onClose,
}: {
  rule?: SheetDataValidation;
  range: SheetRect;
  onSave: (rule: SheetDataValidation) => Promise<boolean>;
  onRemove: () => Promise<boolean>;
  onClose: () => void;
}) {
  const [options, setOptions] = useState<Option[]>(() =>
    (rule?.options?.length ? rule.options : ["", "", ""]).map((text, i) => ({
      id: makeRuleId("option"),
      text,
      color: rule?.optionColors?.[text] ?? DROPDOWN_COLORS[i % DROPDOWN_COLORS.length],
    })),
  );
  const [multiple, setMultiple] = useState(rule?.multiple ?? false);
  const [showColors, setShowColors] = useState(rule?.showColors ?? true);
  const [strict, setStrict] = useState(rule?.strict ?? true);
  const [hint, setHint] = useState(rule?.hint ?? "");
  const [more, setMore] = useState(false);
  const [palette, setPalette] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const root = useRef<HTMLDivElement>(null);
  const dragged = useRef<string | null>(null);
  const busy = useRef(false);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    root.current?.querySelector<HTMLInputElement>('input[type="text"]')?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        if (!busy.current) close.current();
      }
      if (event.key !== "Tab") return;
      const controls = Array.from(
        root.current?.querySelectorAll<HTMLElement>(
          'button:not(:disabled), input:not(:disabled), textarea:not(:disabled), [tabindex="0"]',
        ) ?? [],
      ).filter((e) => e.getClientRects().length > 0);
      const first = controls[0],
        last = controls[controls.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    };
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("keydown", onKey, true);
      previous?.focus({ preventScroll: true });
    };
  }, []);
  const move = (id: string, to: number) =>
    setOptions((current) => {
      const from = current.findIndex((option) => option.id === id);
      if (from < 0 || to < 0 || to >= current.length) return current;
      const next = [...current],
        [item] = next.splice(from, 1);
      next.splice(to, 0, item);
      return next;
    });
  const save = async (remove = false) => {
    const filled = options
      .map((option) => ({ ...option, text: option.text.trim() }))
      .filter((option) => option.text);
    if (!remove && !filled.length) {
      setError("请至少输入一个选项");
      return;
    }
    if (!remove && new Set(filled.map((option) => option.text)).size !== filled.length) {
      setError("选项名称不能重复");
      return;
    }
    busy.current = true;
    setSaving(true);
    setError("");
    try {
      const ok = remove
        ? await onRemove()
        : await onSave({
            ...rule,
            ...range,
            id: rule?.id ?? makeRuleId("validation"),
            type: "list",
            strict,
            hint: hint.trim() || undefined,
            options: filled.map((option) => option.text),
            multiple,
            showColors,
            optionColors: Object.fromEntries(filled.map((option) => [option.text, option.color])),
          });
      if (ok) onClose();
      else setError("保存失败，请重试");
    } catch {
      setError("保存失败，请重试");
    } finally {
      busy.current = false;
      setSaving(false);
    }
  };
  return createPortal(
    <div className="fixed inset-0 z-[130] grid place-items-center p-3">
      <DialogBackdrop
        className="absolute inset-0 bg-black/10"
        onClick={() => {
          if (!saving) onClose();
        }}
      />
      <DialogSurface
        ref={root}
        role="dialog"
        aria-modal="true"
        aria-labelledby="dropdown-dialog-title"
        className="relative flex max-h-[min(680px,90dvh)] w-full max-w-[520px] flex-col p-4 text-xs sm:p-5"
      >
        <header className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <h2 id="dropdown-dialog-title" className="text-sm font-semibold">
              下拉列表
            </h2>
            <span className="font-mono text-ui-muted">{formatSheetRectA1(range)}</span>
          </div>
          <PanelIconButton aria-label="关闭下拉列表" disabled={saving} onClick={onClose}>
            <X />
          </PanelIconButton>
        </header>
        <form
          className="flex min-h-0 flex-col"
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
        >
          <fieldset disabled={saving} className="flex min-h-0 flex-col">
            <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-2">
              <label className="flex items-center gap-1.5">
                <input
                  type="radio"
                  name="dropdown-mode"
                  checked={!multiple}
                  onChange={() => setMultiple(false)}
                  className="accent-ui-accent"
                />
                单选
              </label>
              <label className="flex items-center gap-1.5">
                <input
                  type="radio"
                  name="dropdown-mode"
                  checked={multiple}
                  onChange={() => setMultiple(true)}
                  className="accent-ui-accent"
                />
                多选
              </label>
              <label className="flex items-center gap-1.5 border-l border-ui-border pl-4">
                <input
                  type="checkbox"
                  checked={showColors}
                  onChange={(event) => setShowColors(event.target.checked)}
                  className="accent-ui-accent"
                />
                选项颜色
              </label>
              <button
                type="button"
                onClick={() => setMore((value) => !value)}
                aria-expanded={more}
                className="ml-auto text-ui-accent hover:underline"
              >
                更多选项设置
              </button>
            </div>
            <div className="min-h-0 space-y-2 overflow-y-auto py-1">
              {options.map((option, index) => (
                <div
                  key={option.id}
                  onDragOver={(event) => event.preventDefault()}
                  onDrop={(event) => {
                    event.preventDefault();
                    if (dragged.current) move(dragged.current, index);
                    dragged.current = null;
                  }}
                >
                  <div className="flex items-center gap-1.5">
                    <PanelIconButton
                      aria-label={`调整选项 ${index + 1} 顺序`}
                      draggable
                      onDragStart={(event) => {
                        dragged.current = option.id;
                        event.dataTransfer.setData("text/plain", option.id);
                      }}
                      onDragEnd={() => {
                        dragged.current = null;
                      }}
                      onKeyDown={(event) => {
                        if (event.key === "ArrowUp" || event.key === "ArrowDown") {
                          event.preventDefault();
                          move(option.id, index + (event.key === "ArrowUp" ? -1 : 1));
                        }
                      }}
                      className="min-w-5 w-5 cursor-grab active:cursor-grabbing"
                    >
                      <GripHorizontal />
                    </PanelIconButton>
                    {showColors && (
                      <button
                        type="button"
                        aria-label={`选项 ${index + 1} 颜色`}
                        aria-expanded={palette === option.id}
                        onClick={() => setPalette(palette === option.id ? null : option.id)}
                        className="grid size-7 shrink-0 place-items-center rounded hover:bg-ui-hover focus-visible:outline-2 focus-visible:outline-ui-ring"
                      >
                        <span
                          className="size-4 rounded-full border border-black/10"
                          style={{ backgroundColor: option.color }}
                        />
                      </button>
                    )}
                    <input
                      type="text"
                      aria-label={`选项 ${index + 1}`}
                      value={option.text}
                      placeholder="请输入选项"
                      className={`${inputControl} h-8 flex-1`}
                      onChange={(event) => {
                        setOptions((current) =>
                          current.map((item) =>
                            item.id === option.id ? { ...item, text: event.target.value } : item,
                          ),
                        );
                        setError("");
                      }}
                    />
                    <PanelIconButton
                      danger
                      aria-label={`删除选项 ${index + 1}`}
                      onClick={() => {
                        setOptions((current) => current.filter((item) => item.id !== option.id));
                        setPalette(null);
                      }}
                    >
                      <Trash2 />
                    </PanelIconButton>
                  </div>
                  {palette === option.id && showColors && (
                    <div
                      role="group"
                      aria-label={`选项 ${index + 1} 颜色选择`}
                      className="ml-8 mt-1 flex flex-wrap gap-1 rounded-md border border-ui-border bg-ui-panel p-1.5"
                    >
                      {DROPDOWN_COLORS.map((color, colorIndex) => (
                        <button
                          key={color}
                          type="button"
                          aria-label={`颜色 ${colorIndex + 1}`}
                          aria-pressed={option.color === color}
                          onClick={() => {
                            setOptions((current) =>
                              current.map((item) =>
                                item.id === option.id ? { ...item, color } : item,
                              ),
                            );
                            setPalette(null);
                          }}
                          className={`size-7 rounded border focus-visible:outline-2 focus-visible:outline-ui-ring ${option.color === color ? "border-ui-accent" : "border-black/10"}`}
                          style={{ backgroundColor: color }}
                        />
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
            <button
              type="button"
              className={`${formButton} ${subtleButton} mt-2 self-start`}
              onClick={() => {
                setOptions((current) => [
                  ...current,
                  {
                    id: makeRuleId("option"),
                    text: "",
                    color: DROPDOWN_COLORS[current.length % DROPDOWN_COLORS.length],
                  },
                ]);
                requestAnimationFrame(() => {
                  const inputs =
                    root.current?.querySelectorAll<HTMLInputElement>('input[type="text"]');
                  inputs?.[inputs.length - 1]?.focus();
                });
              }}
            >
              <Plus size={18} />
              新增选项
            </button>
            {more && (
              <div className="mt-3 space-y-3 rounded-md bg-ui-canvas p-3">
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={strict}
                    onChange={(event) => setStrict(event.target.checked)}
                    className="accent-ui-accent"
                  />
                  拒绝列表以外的输入
                </label>
                <label className="grid gap-1.5">
                  校验提示
                  <input
                    aria-label="下拉列表校验提示"
                    value={hint}
                    onChange={(event) => setHint(event.target.value)}
                    className={inputControl}
                  />
                </label>
              </div>
            )}
            {error && (
              <p role="alert" className="mt-3 text-ui-danger">
                {error}
              </p>
            )}
            <footer className="mt-4 flex items-center justify-end gap-2">
              {rule && (
                <button
                  type="button"
                  onClick={() => void save(true)}
                  className={`${formButton} ${secondaryButton} mr-auto`}
                >
                  移除列表
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className={`${formButton} ${secondaryButton}`}
              >
                取消
              </button>
              <button type="submit" className={`${formButton} ${primaryButton} min-w-16`}>
                {saving ? "保存中…" : "确认"}
              </button>
            </footer>
          </fieldset>
        </form>
      </DialogSurface>
    </div>,
    document.body,
  );
}

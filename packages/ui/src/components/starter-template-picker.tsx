import { useRef, useState, type ReactNode } from "react";
import { motion, useReducedMotion } from "motion/react";
import { cn } from "@folio/components/utils";
import { X } from "@folio/components/icons";
import { controlFocus, formButton, subtleButton } from "@folio/components/styles";
import { Tooltip } from "@folio/components/tooltip";
import { ViewState } from "@folio/components/view-state";

export interface StarterTemplateInfo {
  id: string;
  name: string;
  tag: string;
  description: string;
  accent: string;
  features: string[];
}

/** Optional starter cards stay below the editor and never take focus from the canvas. */
export function StarterTemplatePicker<T extends StarterTemplateInfo>({
  open,
  kind,
  templates,
  preview,
  onApply,
  onClose,
}: {
  open: boolean;
  kind: "doc" | "sheet";
  templates: readonly T[];
  preview: (template: T) => ReactNode;
  onApply: (template: T) => Promise<boolean | void> | boolean | void;
  onClose: () => void;
}) {
  const [page, setPage] = useState(0);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const applying = useRef(false);
  const reducedMotion = useReducedMotion();
  if (!open) return null;
  const pages = Math.ceil(templates.length / 3);
  const visible = templates.slice(
    (page % Math.max(1, pages)) * 3,
    (page % Math.max(1, pages)) * 3 + 3,
  );
  const apply = async (template: T) => {
    if (applying.current) return;
    applying.current = true;
    setBusyId(template.id);
    setError("");
    try {
      if ((await onApply(template)) === false) throw new Error("内容可能已更新，请检查后重试。");
      onClose();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "应用模板失败，请重试");
    } finally {
      applying.current = false;
      setBusyId(null);
    }
  };
  return (
    <motion.section
      initial={reducedMotion ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: reducedMotion ? 0 : 0.2 }}
      aria-label={`${kind === "sheet" ? "表格" : "文档"}模板`}
      aria-busy={!!busyId}
      className="pointer-events-none absolute inset-x-0 bottom-12 z-20 flex justify-center px-3 sm:px-4 print:hidden"
    >
      <div className="w-full max-w-[720px] p-1">
        <div className="mb-2 flex items-center justify-between gap-3">
          <span className="text-[11px] text-ui-muted">从模板开始</span>
          <div className="pointer-events-auto flex items-center gap-1">
            {pages > 1 && (
              <button
                type="button"
                disabled={!!busyId}
                onClick={() => setPage((value) => (value + 1) % pages)}
                className={`${formButton} ${subtleButton} text-[11px]`}
              >
                换一组
              </button>
            )}
            <Tooltip title="收起模板">
              <button
                type="button"
                aria-label="收起模板"
                disabled={!!busyId}
                onClick={onClose}
                className={`grid size-6 place-items-center rounded-md text-ui-muted hover:bg-ui-hover ${controlFocus}`}
              >
                <X size={14} />
              </button>
            </Tooltip>
          </div>
        </div>
        <div className="flex gap-3 overflow-x-auto p-1 -m-1">
          {visible.map((template) => (
            <motion.button
              key={template.id}
              type="button"
              disabled={!!busyId}
              aria-label={`使用${template.name}模板`}
              onClick={() => void apply(template)}
              initial={reducedMotion ? false : { opacity: 0, y: 5 }}
              animate={{ opacity: 1, y: 0 }}
              whileHover={reducedMotion || busyId ? undefined : { y: -4 }}
              whileTap={reducedMotion || busyId ? undefined : { y: -1 }}
              transition={{ duration: reducedMotion ? 0 : 0.18, ease: [0.22, 1, 0.36, 1] }}
              className={cn(
                controlFocus,
                "pointer-events-auto group min-w-44 flex-1 overflow-hidden rounded-lg border border-ui-border bg-ui-panel p-3 text-left shadow-[0_3px_12px_rgba(31,35,41,0.06)] transition-[box-shadow,border-color] duration-200 hover:border-ui-accent/40 hover:shadow-[0_8px_24px_rgba(76,109,63,0.12)]",
              )}
            >
              <span className="mb-2 block truncate text-xs font-medium text-ui-text transition-colors duration-200 motion-reduce:transition-none group-hover:text-ui-accent">
                {busyId === template.id ? "正在应用…" : template.name}
              </span>
              <div
                aria-hidden="true"
                className="pointer-events-none h-20 overflow-hidden rounded-md border border-ui-border/50 bg-ui-canvas/50 opacity-80 transition-opacity duration-200 motion-reduce:transition-none group-hover:opacity-100"
              >
                <div className="origin-top-left scale-[0.65]">{preview(template)}</div>
              </div>
              <span className="mt-2 block truncate text-[10px] text-ui-muted">
                {template.tag} · {template.features.slice(0, 2).join(" / ")}
              </span>
            </motion.button>
          ))}
        </div>
        {error && (
          <ViewState
            className="pointer-events-auto mt-2 rounded-lg bg-ui-panel"
            layout="inline"
            variant="error"
            title="模板未能应用"
            description={error}
          />
        )}
      </div>
    </motion.section>
  );
}

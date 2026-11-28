import { DialogBackdrop, DialogSurface, DialogPresence } from "./dialog-motion";
import { secondaryButton, formButton, inputControl, primaryButton } from "./control-styles";
import { useLayoutEffect, useState } from "react";
import { cn } from "../../lib/utils";

/**
 * 全局确认/输入对话框（替代原生 confirm/prompt）。
 * 用法：`if (await ask("删除？")) …` / `const v = await askText("重命名", undefined, old)`
 */
type ConfirmReq = {
  title: string;
  description?: string;
  danger?: boolean;
  resolve: (ok: boolean) => void;
};
type PromptReq = {
  title: string;
  placeholder?: string;
  initial?: string;
  resolve: (v: string | null) => void;
};
type AreaReq = PromptReq;

let confirmReq: ConfirmReq | null = null;
let promptReq: PromptReq | null = null;
let areaReq: AreaReq | null = null;
const subs = new Set<() => void>();
let version = 0;

function emit() {
  version++;
  for (const fn of subs) fn();
}

export function ask(title: string, description?: string, danger = true): Promise<boolean> {
  return new Promise((resolve) => {
    confirmReq = { title, description, danger, resolve };
    emit();
  });
}

export function askText(
  title: string,
  placeholder?: string,
  initial?: string,
): Promise<string | null> {
  return new Promise((resolve) => {
    promptReq = { title, placeholder, initial, resolve };
    emit();
  });
}

/** 多行文本对话框（流程图/长源码）。 */
export function askArea(
  title: string,
  placeholder?: string,
  initial?: string,
): Promise<string | null> {
  return new Promise((resolve) => {
    areaReq = { title, placeholder, initial, resolve };
    emit();
  });
}

/** 挂在 App 根部 once。 */
export function closeArea(v: string | null) {
  areaReq?.resolve(v);
  areaReq = null;
  emit();
}

/** A dialog belongs to its mounted app session; never carry it to another account. */
export function cancelOutstandingAsks() {
  const c = confirmReq,
    p = promptReq,
    a = areaReq;
  confirmReq = null;
  promptReq = null;
  areaReq = null;
  c?.resolve(false);
  p?.resolve(null);
  a?.resolve(null);
  if (c || p || a) emit();
}

/** Register the single session host and catch a cancellation between render and mount. */
export function subscribeAskHost(onChange: () => void, renderedVersion: number): () => void {
  subs.add(onChange);
  if (renderedVersion !== version) onChange();
  return () => {
    subs.delete(onChange);
    cancelOutstandingAsks();
  };
}

export function AskHost() {
  const [, bump] = useState(0);
  const renderedVersion = version;
  useLayoutEffect(() => {
    const fn = () => bump((x) => x + 1);
    // The previous session may have unmounted after this host rendered but
    // before it subscribed. Re-render before paint if it cancelled a dialog.
    // Unmount on account change cancels unresolved promises, so an old async
    // continuation cannot submit under the next session's cookie.
    return subscribeAskHost(fn, renderedVersion);
  }, []);
  const c = confirmReq;
  const p = promptReq;
  const a = areaReq;
  const closeConfirm = (ok: boolean) => {
    confirmReq = null;
    c?.resolve(ok);
    emit();
  };
  const closePrompt = (v: string | null) => {
    promptReq = null;
    p?.resolve(v);
    emit();
  };

  return (
    <DialogPresence>
      {(c || p || a) && (
        <DialogBackdrop
          className="fixed inset-0 z-[200] grid place-items-center bg-black/30"
          onMouseDown={() => (c ? closeConfirm(false) : p ? closePrompt(null) : closeArea(null))}
          data-ask
        >
          <DialogSurface
            className="w-[min(360px,calc(100vw-32px))] rounded-xl bg-surface p-5 shadow-2xl"
            role={c ? "alertdialog" : "dialog"}
            aria-modal="true"
            aria-label={c?.title ?? p?.title ?? a?.title}
            onMouseDown={(e) => e.stopPropagation()}
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                event.preventDefault();
                event.stopPropagation();
                if (c) closeConfirm(false);
                else if (p) closePrompt(null);
                else closeArea(null);
                return;
              }
              if (event.key !== "Tab") return;
              const buttons = [
                ...event.currentTarget.querySelectorAll<HTMLElement>(
                  "button:not([disabled]), input:not([disabled]), textarea:not([disabled])",
                ),
              ];
              if (!buttons.length) return;
              const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
              if (
                index < 0 ||
                (event.shiftKey && index === 0) ||
                (!event.shiftKey && index === buttons.length - 1)
              ) {
                event.preventDefault();
                buttons[event.shiftKey ? buttons.length - 1 : 0].focus();
              }
            }}
          >
            {c && (
              <>
                <h3 className="text-[16px] font-semibold text-foreground">{c.title}</h3>
                {c.description && (
                  <p className="mt-2 text-[13px] leading-5 text-muted-foreground">
                    {c.description}
                  </p>
                )}
                <div className="mt-5 flex justify-end gap-2">
                  <button
                    autoFocus
                    className={`${formButton} ${secondaryButton} `}
                    onClick={() => closeConfirm(false)}
                  >
                    {"取消"}
                  </button>
                  <button
                    className={cn(
                      formButton,
                      c.danger ? "border border-ui-danger bg-ui-danger text-white" : primaryButton,
                    )}
                    onClick={() => closeConfirm(true)}
                    data-ask-ok
                  >
                    {"确定"}
                  </button>
                </div>
              </>
            )}
            {p && <PromptBody req={p} onDone={closePrompt} />}
            {a && <AreaBody req={a} onDone={closeArea} />}
          </DialogSurface>
        </DialogBackdrop>
      )}
    </DialogPresence>
  );
}

function PromptBody({ req, onDone }: { req: PromptReq; onDone: (v: string | null) => void }) {
  const [v, setV] = useState(req.initial ?? "");
  return (
    <>
      <h3 className="text-[16px] font-semibold text-foreground">{req.title}</h3>
      <input
        autoFocus
        value={v}
        placeholder={req.placeholder}
        onChange={(e) => setV(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && v.trim()) onDone(v.trim());
          if (e.key === "Escape") onDone(null);
        }}
        className={`${inputControl} mt-3 w-full`}
        data-ask-input
      />
      <div className="mt-5 flex justify-end gap-2">
        <button className={`${formButton} ${secondaryButton} `} onClick={() => onDone(null)}>
          {"取消"}
        </button>
        <button
          className={`${formButton} ${primaryButton} `}
          disabled={!v.trim()}
          onClick={() => v.trim() && onDone(v.trim())}
        >
          {"确定"}
        </button>
      </div>
    </>
  );
}

export const _askVersion = () => version;

function AreaBody({ req, onDone }: { req: AreaReq; onDone: (v: string | null) => void }) {
  const [v, setV] = useState(req.initial ?? "");
  return (
    <>
      <h3 className="text-[16px] font-semibold text-foreground">{req.title}</h3>
      <textarea
        autoFocus
        rows={8}
        value={v}
        placeholder={req.placeholder}
        onChange={(e) => setV(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape") onDone(null);
          e.stopPropagation(); // Enter 换行，不触发全局快捷键
        }}
        className={`${inputControl} mt-3 w-full resize-y font-mono leading-5 p-0`}
        data-ask-area
      />
      <div className="mt-3 flex justify-end gap-2">
        <button className={`${formButton} ${secondaryButton} `} onClick={() => onDone(null)}>
          {"取消"}
        </button>
        <button
          className={`${formButton} ${primaryButton} `}
          disabled={!v.trim()}
          onClick={() => onDone(v)}
          data-ask-area-ok
        >
          {"确定"}
        </button>
      </div>
    </>
  );
}

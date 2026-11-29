import type { HTMLAttributes } from "react";
import { Check, Clock, Lock, AlertTriangle } from "@folio/components/icons";
import { Tooltip } from "@folio/components/tooltip";

export function ResourceSaveStatus({
  state,
  description,
  ...props
}: {
  state: "saved" | "saving" | "connecting" | "offline" | "error" | "readonly";
  description: string;
} & HTMLAttributes<HTMLSpanElement>) {
  const label = {
    saved: "已保存",
    saving: "保存中",
    connecting: "连接中",
    offline: "离线暂存",
    error: "保存异常",
    readonly: "只读",
  }[state];
  const warning = state === "offline" || state === "error";
  const Icon =
    state === "saved" ? Check : state === "readonly" ? Lock : warning ? AlertTriangle : Clock;
  return (
    <Tooltip title={description}>
      <span
        {...props}
        role="status"
        aria-label={description}
        data-save-state={state}
        className={`inline-flex h-7 shrink-0 items-center justify-center gap-1.5 rounded-md px-1.5 text-[11px] leading-none ${warning ? "bg-amber-50 text-amber-700" : "text-ui-muted"}`}
      >
        <Icon size={14} className={`shrink-0 ${state === "saved" ? "text-ui-accent" : ""}`} />
        <span className="hidden whitespace-nowrap sm:inline">{label}</span>
      </span>
    </Tooltip>
  );
}

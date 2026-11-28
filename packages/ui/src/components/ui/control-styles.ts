export const controlFocus =
  "outline-none transition-colors duration-150 ease-out motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ui-ring disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-40";
export const toolbarIcon = `grid size-7 shrink-0 place-items-center rounded-md text-ui-muted enabled:hover:bg-ui-hover enabled:hover:text-ui-accent enabled:active:bg-ui-pressed ${controlFocus}`;
export const utilityIcon =
  "grid size-7 shrink-0 place-items-center rounded-md border border-ui-border bg-ui-panel text-ui-muted outline-none transition-colors duration-100 ease-out enabled:hover:border-ui-accent enabled:hover:bg-ui-hover enabled:hover:text-ui-accent enabled:active:bg-ui-pressed focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ui-ring disabled:pointer-events-none disabled:opacity-40 motion-reduce:transition-none";
export const compactUtilityIcon = utilityIcon
  .replace("size-7", "size-[22px]")
  .replace("rounded-md", "rounded-[4px]");
export const toolbarAction = `flex h-[50px] min-w-11 shrink-0 flex-col items-center justify-center gap-1 rounded-md px-2 text-xs leading-4 text-ui-muted enabled:hover:bg-ui-hover enabled:hover:text-ui-accent enabled:active:bg-ui-pressed ${controlFocus}`;
export const menuPanel =
  "folio-menu fixed z-[120] max-h-[min(360px,80dvh)] overflow-y-auto overscroll-contain bg-white";
export const menuItem =
  "flex w-full items-center gap-2 outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ui-ring disabled:cursor-not-allowed";
export const selectedControl = "bg-ui-accent-soft text-ui-accent-strong";
export const panelSection = "space-y-3 rounded-lg border border-ui-border bg-ui-canvas/60 p-3";
export const panelRuleCard = "rounded-lg border border-ui-border bg-white p-3";
export const inputControl = `min-h-7 min-w-0 rounded-md border border-ui-border bg-ui-panel px-2 py-1 text-xs leading-4 text-ui-text placeholder:text-ui-muted focus:border-ui-accent read-only:bg-ui-canvas disabled:bg-ui-canvas disabled:text-ui-muted aria-invalid:border-ui-danger ${controlFocus}`;
export const formButton = `inline-flex min-h-7 items-center justify-center gap-1.5 rounded-md px-2 py-1 text-xs leading-4 ${controlFocus}`;
export const primaryButton =
  "border border-ui-accent bg-ui-accent text-white enabled:hover:border-[#4096ff] enabled:hover:bg-[#4096ff] enabled:active:bg-ui-accent-strong";
export const secondaryButton =
  "border border-ui-border bg-ui-panel text-ui-text enabled:hover:border-ui-accent enabled:hover:text-ui-accent enabled:hover:bg-ui-accent-soft enabled:active:bg-ui-pressed";
export const subtleButton =
  "text-ui-muted enabled:hover:bg-ui-hover enabled:hover:text-ui-accent enabled:active:bg-ui-pressed";

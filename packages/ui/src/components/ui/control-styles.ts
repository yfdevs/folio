export const controlFocus =
  "outline-none transition-colors duration-150 ease-out motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ui-ring disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-40";
const toolbarButton = `folio-sheet-toolbar-control shrink-0 rounded-md text-ui-muted enabled:hover:text-ui-accent-strong ${controlFocus}`;
export const toolbarIcon = `grid h-[var(--toolbar-row-height)] w-[26px] place-items-center ${toolbarButton}`;
export const toolbarRowButton = `flex h-[var(--toolbar-row-height)] items-center text-xs ${toolbarButton}`;
export const toolbarUtilityIcon = `grid size-7 place-items-center border border-ui-border bg-ui-panel ${toolbarButton}`;
export const compactToolbarUtilityIcon = toolbarUtilityIcon.replace("size-7", "size-[22px]");
export const selectedToolbarControl = "folio-sheet-toolbar-selected text-ui-accent-strong";
export const toolbarAction = `folio-sheet-toolbar-action w-[60px] px-0.5 text-[11px] leading-4 ${toolbarButton}`;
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

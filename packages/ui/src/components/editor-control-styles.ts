import { controlFocus } from "@folio/components/styles";

const toolbarButton = `sheet-toolbar-control shrink-0 rounded-md text-ui-muted enabled:hover:text-ui-accent-strong ${controlFocus}`;
export const toolbarIcon = `grid h-[var(--toolbar-row-height)] w-[26px] place-items-center ${toolbarButton}`;
export const toolbarColorControl = toolbarIcon;
export const toolbarRowButton = `flex h-[var(--toolbar-row-height)] items-center text-xs ${toolbarButton}`;
export const toolbarUtilityIcon = `grid size-7 place-items-center border border-ui-border bg-ui-panel ${toolbarButton}`;
export const compactToolbarUtilityIcon = toolbarUtilityIcon.replace("size-7", "size-[22px]");
export const selectedToolbarControl = "sheet-toolbar-selected text-ui-accent-strong";
export const toolbarAction = `sheet-toolbar-action w-[60px] px-0.5 text-[11px] leading-4 ${toolbarButton}`;

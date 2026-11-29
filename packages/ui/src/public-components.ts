/** Compatibility for existing @folio/ui/dialogs and @folio/ui/view-state consumers. */
export {
  ConfirmDialogHost,
  ConfirmDialogHost as AskHost,
  ask,
  askText,
  askArea,
  closeArea,
  cancelOutstandingAsks,
  subscribeAskHost,
  _askVersion,
} from "@folio/components/confirm-dialog";
export { ViewState } from "@folio/components/view-state";

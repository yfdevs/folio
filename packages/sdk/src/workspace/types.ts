import type * as Y from "yjs";
import type {
  SheetVersionMeta,
  SheetSnapshot,
  SheetDefinedNameRecord,
  SheetComment,
} from "@folio/core/sheet";

export type Room = { doc: Y.Doc };
export type Version = {
  meta: SheetVersionMeta;
  snapshot: SheetSnapshot;
  definedNames?: SheetDefinedNameRecord[];
  comments?: SheetComment[];
};

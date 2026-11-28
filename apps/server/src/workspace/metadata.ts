import type { SheetSnapshot } from "@folio/core/sheet";
import type { DocMeta } from "@folio/core";

export function toDocumentMetadata(snapshot: SheetSnapshot): DocMeta {
  return {
    id: snapshot.nodeId,
    workspaceId: 1,
    workspaceName: "本地协作空间",
    parentId: null,
    title: snapshot.title,
    icon: "",
    kind: "sheet",
    creatorId: 1,
    creatorName: "本地协作",
    createdAt: snapshot.updatedAt,
    updatedAt: snapshot.updatedAt,
    role: "edit",
    driveRevision: snapshot.driveRevision,
    copyMinRole: "view",
    downloadMinRole: "view",
    commentMinRole: "edit",
    permissionsRevision: 1,
  };
}

/** Shared document metadata and permissions; independent of transport and UI. */
export type Role = "view" | "edit" | "manage";

export interface DocMeta {
  id: number;
  workspaceId: number;
  parentId: number | null;
  title: string;
  icon: string;
  creatorId: number;
  creatorName: string;
  createdAt: string;
  updatedAt: string;
  role?: Role;
  kind?: "doc" | "base" | "folder" | "slides" | "file" | "sheet" | "survey";
  docType?: string;
  workspaceName?: string;
  copyProtected?: boolean;
  copyMinRole?: Role;
  downloadMinRole?: Role;
  /** Missing on older servers, which only permit editors to comment. */
  commentMinRole?: "view" | "edit";
  permissionsRevision?: number;
  inheritParentAcl?: boolean;
  /** Versioned-drive optimistic concurrency (move/trash/restore); 0 on nodes never touched by the drive API. */
  driveRevision?: number;
  /** Groups the subtree of one guarded trash operation; 0 for legacy deletions. */
  trashBatchId?: number;
  wikiSpaceId?: number | null;
  wikiSpaceName?: string;
}

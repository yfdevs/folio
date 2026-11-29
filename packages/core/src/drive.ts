export type DriveKind = "doc" | "sheet" | "folder";
export interface DriveItem {
  id: string;
  name: string;
  kind: DriveKind;
  parentId: string | null;
  revision: number;
  createdAt: string;
  updatedAt: string;
  creatorName: string;
  starred: boolean;
  lastOpenedAt?: string;
  deletedAt?: string;
  canManage: boolean;
}
export interface DriveQuery {
  parentId?: string | null;
  recursive?: boolean;
  includeTrashed?: boolean;
  query?: string;
  kind?: DriveKind;
  view?: "all" | "starred" | "recent" | "trash";
  offset?: number;
  limit?: number;
}
export interface DrivePage {
  items: DriveItem[];
  total: number;
  offset: number;
  limit: number;
}

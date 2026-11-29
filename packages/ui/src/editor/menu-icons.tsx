import {
  BarChart3,
  Bell,
  ChevronRight,
  ClipboardList,
  Code2,
  Columns2,
  FileSpreadsheet,
  FileText,
  FolderTree,
  Heading1,
  Heading2,
  Heading3,
  Heading4,
  Heading5,
  Heading6,
  Heading7,
  Heading8,
  Heading9,
  FileQuestion,
  GripHorizontal,
  Square,
  Image as ImageIcon,
  Lightbulb,
  Minus,
  Link2,
  List,
  ListCollapse,
  ListOrdered,
  ListTodo,
  ListTree,
  PanelsTopLeft,
  Paperclip,
  Play,
  Presentation,
  Quote,
  Repeat2,
  DiagramFlowVertical,
  Sigma,
  SquareCheck,
  Table2,
  Tag,
  Timer,
  Type,
  Volume2,
  Workflow,
} from "@folio/components/icons";
import type { ReactNode } from "react";

/** Slash-menu glyphs use the shared Solar Linear library. */
export const MENU_ICONS: Record<string, React.ComponentType<{ size?: number; strokeWidth?: number; className?: string }>> = {
  paragraph: Type,
  h1: Heading1,
  h2: Heading2,
  h3: Heading3,
  h4: Heading4,
  h5: Heading5,
  h6: Heading6,
  h7: Heading7,
  h8: Heading8,
  h9: Heading9,
  bullet: List,
  ordered: ListOrdered,
  todo: SquareCheck,
  toggle: ListCollapse,
  toc: ListTree,
  status: Tag,
  quote: Quote,
  code: Code2,
  image: ImageIcon,
  file: Paperclip,
  callout: Lightbulb,
  math: Sigma,
  diagram: DiagramFlowVertical,
  flowchart: Workflow,
  video: Play,
  audio: Volume2,
  poll: BarChart3,
  countdown: Timer,
  tabs: PanelsTopLeft,
  bookmark: Link2,
  link: Link2,
  table: Table2,
  columns: Columns2,
  divider: Minus,
  synced: Repeat2,
  subpages: FolderTree,
  reminder: Bell,
  embed: FileSpreadsheet,
  "embed-sheet": FileSpreadsheet,
  "embed-base": Table2,
  "embed-survey": ClipboardList,
  "embed-slides": Presentation,
  doc: FileText, // @ 提及文档
};

/** 渲染斜杠菜单项 icon；未知 id 使用 Solar 文件占位图标。 */
export function MenuGlyph({ id, size = 14 }: { id: string; fallback?: string; size?: number }) {
  const key = id.startsWith("doc:") ? "doc" : id;
  const Icon = MENU_ICONS[key] ?? FileQuestion;
  return <Icon size={size} strokeWidth={1.7} />;
}

/** @文档提及内联标记（Solar 文件图标）。 */
export function MentionMark({ size = 11, className }: { size?: number; className?: string }) {
  return <FileSpreadsheet size={size} className={className} />;
}

export function TodoCheck({ checked }: { checked: boolean }) {
  const Icon = checked ? SquareCheck : Square;
  return <Icon size={16} />;
}

export function GripDots({ className }: { className?: string }) {
  return <GripHorizontal size={14} className={className} />;
}

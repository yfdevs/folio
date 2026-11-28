import { forwardRef } from "react";
import type { IconifyIcon, IconProps } from "@iconify/react";
import solarAdd from "@iconify-icons/solar/add-linear";
import solarAltArrowDown from "@iconify-icons/solar/alt-arrow-down-linear";
import solarAltArrowRight from "@iconify-icons/solar/alt-arrow-right-linear";
import solarAltArrowUp from "@iconify-icons/solar/alt-arrow-up-linear";
import solarArrowDownToLine from "@iconify-icons/solar/arrow-down-to-line-linear";
import solarArrowLeft from "@iconify-icons/solar/arrow-left-linear";
import solarArrowRight from "@iconify-icons/solar/arrow-right-linear";
import solarArrowToDownLeft from "@iconify-icons/solar/arrow-to-down-left-linear";
import solarBell from "@iconify-icons/solar/bell-linear";
import solarBuildings2 from "@iconify-icons/solar/buildings-2-linear";
import solarCalculatorMinimalistic from "@iconify-icons/solar/calculator-minimalistic-linear";
import solarChart from "@iconify-icons/solar/chart-linear";
import solarChatSquare from "@iconify-icons/solar/chat-square-linear";
import solarChatSquareAdd from "@iconify-icons/solar/chat-square-add-linear";
import solarQuote from "@iconify-icons/solar/quote-linear";
import solarCheck from "@iconify-icons/solar/check-linear";
import solarCheckSquare from "@iconify-icons/solar/check-square-linear";
import solarChecklist from "@iconify-icons/solar/checklist-linear";
import solarClipboardList from "@iconify-icons/solar/clipboard-list-linear";
import solarClockCircle from "@iconify-icons/solar/clock-circle-linear";
import solarCloseSquare from "@iconify-icons/solar/close-square-linear";
import solarCode from "@iconify-icons/solar/code-linear";
import solarColumns2 from "@iconify-icons/solar/columns-2-linear";
import solarColumns3 from "@iconify-icons/solar/columns-3-linear";
import solarCopy from "@iconify-icons/solar/copy-linear";
import solarDangerTriangle from "@iconify-icons/solar/danger-triangle-linear";
import solarDatabase from "@iconify-icons/solar/database-linear";
import solarDiagramDown from "@iconify-icons/solar/diagram-down-linear";
import solarDiagramUp from "@iconify-icons/solar/diagram-up-linear";
import solarDocumentText from "@iconify-icons/solar/document-text-linear";
import solarDoubleAltArrowLeft from "@iconify-icons/solar/double-alt-arrow-left-linear";
import solarDoubleAltArrowUp from "@iconify-icons/solar/double-alt-arrow-up-linear";
import solarDownloadMinimalistic from "@iconify-icons/solar/download-minimalistic-linear";
import solarEraser from "@iconify-icons/solar/eraser-linear";
import solarFileSpreadsheet from "@iconify-icons/solar/file-spreadsheet-linear";
import solarFileDownload from "@iconify-icons/solar/file-download-linear";
import solarFileQuestionMark from "@iconify-icons/solar/file-question-mark-linear";
import solarFilter from "@iconify-icons/solar/filter-linear";
import solarFolder from "@iconify-icons/solar/folder-linear";
import solarFolderTree from "@iconify-icons/solar/folder-tree-linear";
import solarGallery from "@iconify-icons/solar/gallery-linear";
import solarGitMerge from "@iconify-icons/solar/git-merge-linear";
import solarGrip from "@iconify-icons/solar/grip-linear";
import solarHamburgerMenu from "@iconify-icons/solar/hamburger-menu-linear";
import solarHighlighter from "@iconify-icons/solar/highlighter-linear";
import solarHistory from "@iconify-icons/solar/history-linear";
import solarHome2 from "@iconify-icons/solar/home-2-linear";
import solarLayers from "@iconify-icons/solar/layers-linear";
import solarLightbulb from "@iconify-icons/solar/lightbulb-linear";
import solarLink from "@iconify-icons/solar/link-linear";
import solarListCheck from "@iconify-icons/solar/list-check-linear";
import solarListCollapse from "@iconify-icons/solar/list-collapse-linear";
import solarListIndentDecrease from "@iconify-icons/solar/list-indent-decrease-linear";
import solarListIndentIncrease from "@iconify-icons/solar/list-indent-increase-linear";
import solarListOrdered from "@iconify-icons/solar/list-ordered-linear";
import solarListUnordered from "@iconify-icons/solar/list-unordered-linear";
import solarListVertical from "@iconify-icons/solar/list-vertical-linear";
import solarLockKeyhole from "@iconify-icons/solar/lock-keyhole-linear";
import solarMagicStick3 from "@iconify-icons/solar/magic-stick-3-linear";
import solarMagnifer from "@iconify-icons/solar/magnifer-linear";
import solarMaximize from "@iconify-icons/solar/maximize-linear";
import solarMenuDots from "@iconify-icons/solar/menu-dots-linear";
import solarMinimize from "@iconify-icons/solar/minimize-linear";
import solarMinus from "@iconify-icons/solar/minus-linear";
import solarPaintBrush from "@iconify-icons/solar/paint-brush-linear";
import solarPaintBucket from "@iconify-icons/solar/paint-bucket-linear";
import solarPalette from "@iconify-icons/solar/palette-linear";
import solarPaperclip from "@iconify-icons/solar/paperclip-linear";
import solarReply2 from "@iconify-icons/solar/reply-2-linear";
import solarPaintRoller from "@iconify-icons/solar/paint-roller-linear";
import solarPen from "@iconify-icons/solar/pen-linear";
import solarPenNewSquare from "@iconify-icons/solar/pen-new-square-linear";
import solarPin from "@iconify-icons/solar/pin-linear";
import solarPlay from "@iconify-icons/solar/play-linear";
import solarPresentationGraph from "@iconify-icons/solar/presentation-graph-linear";
import solarPrinter from "@iconify-icons/solar/printer-linear";
import solarPulse from "@iconify-icons/solar/pulse-linear";
import solarQrCode from "@iconify-icons/solar/qr-code-linear";
import solarQuestionCircle from "@iconify-icons/solar/question-circle-linear";
import solarRefresh from "@iconify-icons/solar/refresh-linear";
import solarRefreshCircle from "@iconify-icons/solar/refresh-circle-linear";
import solarRepeat from "@iconify-icons/solar/repeat-linear";
import solarRestart from "@iconify-icons/solar/restart-linear";
import solarRows3 from "@iconify-icons/solar/rows-3-linear";
import solarScissors from "@iconify-icons/solar/scissors-linear";
import solarSettings from "@iconify-icons/solar/settings-linear";
import solarShare from "@iconify-icons/solar/share-linear";
import solarShieldCheck from "@iconify-icons/solar/shield-check-linear";
import solarSidebar from "@iconify-icons/solar/sidebar-linear";
import solarSidebarClose from "@iconify-icons/solar/sidebar-close-linear";
import solarSortAlphabetically from "@iconify-icons/solar/sort-alphabetically-linear";
import solarSortFromBottomToTop from "@iconify-icons/solar/sort-from-bottom-to-top-linear";
import solarExport from "@iconify-icons/solar/export-linear";
import solarStars from "@iconify-icons/solar/stars-linear";
import solarStop from "@iconify-icons/solar/stop-linear";
import solarStopwatch from "@iconify-icons/solar/stopwatch-linear";
import solarStructure from "@iconify-icons/solar/structure-linear";
import solarTable from "@iconify-icons/solar/table-linear";
import solarTableCellsMerge from "@iconify-icons/solar/table-cells-merge-linear";
import solarTableProperties from "@iconify-icons/solar/table-properties-linear";
import solarTag from "@iconify-icons/solar/tag-linear";
import solarText from "@iconify-icons/solar/text-linear";
import solarTextAlignCenter from "@iconify-icons/solar/text-align-center-linear";
import solarTextAlignLeft from "@iconify-icons/solar/text-align-left-linear";
import solarTextAlignRight from "@iconify-icons/solar/text-align-right-linear";
import solarTextBold from "@iconify-icons/solar/text-bold-linear";
import solarTextCross from "@iconify-icons/solar/text-cross-linear";
import solarTextHeading from "@iconify-icons/solar/text-heading-linear";
import solarTextItalic from "@iconify-icons/solar/text-italic-linear";
import solarTextUnderline from "@iconify-icons/solar/text-underline-linear";
import solarTranslation from "@iconify-icons/solar/translation-linear";
import solarTrashBinTrash from "@iconify-icons/solar/trash-bin-trash-linear";
import solarUndoLeft from "@iconify-icons/solar/undo-left-linear";
import solarUndoRight from "@iconify-icons/solar/undo-right-linear";
import solarUploadMinimalistic from "@iconify-icons/solar/upload-minimalistic-linear";
import solarUploadSquare from "@iconify-icons/solar/upload-square-linear";
import solarUsersGroupRounded from "@iconify-icons/solar/users-group-rounded-linear";
import solarVolumeLoud from "@iconify-icons/solar/volume-loud-linear";
import solarWidget from "@iconify-icons/solar/widget-linear";
import solarWidget2 from "@iconify-icons/solar/widget-2-linear";
import solarWidget3 from "@iconify-icons/solar/widget-3-linear";

export type AppIconProps = Omit<IconProps, "icon"> & { size?: number | string };
export function createIcon(data: IconifyIcon, tint?: string) {
  // Local, bundled SVG data is immutable. Reuse the glyph subtree so Iconify's
  // TrustedHTML conversion cannot replace every path on unrelated sheet updates.
  const glyph = (
    <g
      dangerouslySetInnerHTML={{
        __html: data.body.replace(/stroke-width="[\d.]+"/g, 'stroke-width="inherit"'),
      }}
    />
  );
  const Component = forwardRef<SVGSVGElement, AppIconProps>(
    ({ size = 18, strokeWidth = 1.5, color, ...props }, ref) => (
      <svg
        data-icon-family="solar"
        strokeWidth={strokeWidth}
        ref={ref}
        xmlns="http://www.w3.org/2000/svg"
        viewBox={`0 0 ${data.width ?? 16} ${data.height ?? 16}`}
        width={size}
        height={size}
        color={color ?? tint}
        aria-hidden="true"
        {...props}
      >
        {glyph}
      </svg>
    ),
  );
  return Component;
}
export const Activity = /* @__PURE__ */ createIcon(solarPulse);
export const AlertTriangle = /* @__PURE__ */ createIcon(solarDangerTriangle);
export const AlignCenter = /* @__PURE__ */ createIcon(solarTextAlignCenter);
export const AlignLeft = /* @__PURE__ */ createIcon(solarTextAlignLeft);
export const AlignRight = /* @__PURE__ */ createIcon(solarTextAlignRight);
export const ArrowDownAZ = /* @__PURE__ */ createIcon(solarSortAlphabetically);
export const ArrowDownToLine = /* @__PURE__ */ createIcon(solarArrowDownToLine);
export const ArrowLeft = /* @__PURE__ */ createIcon(solarArrowLeft);
export const ArrowRight = /* @__PURE__ */ createIcon(solarArrowRight);
export const ArrowUpAZ = /* @__PURE__ */ createIcon(solarSortFromBottomToTop);
export const BarChart3 = /* @__PURE__ */ createIcon(solarChart);
export const Bell = /* @__PURE__ */ createIcon(solarBell);
export const Bold = /* @__PURE__ */ createIcon(solarTextBold);
export const Brush = /* @__PURE__ */ createIcon(solarPaintBrush);
export const Check = /* @__PURE__ */ createIcon(solarCheck);
export const ChevronDown = /* @__PURE__ */ createIcon(solarAltArrowDown);
export const ChevronRight = /* @__PURE__ */ createIcon(solarAltArrowRight);
export const ChevronUp = /* @__PURE__ */ createIcon(solarAltArrowUp);
export const ClipboardList = /* @__PURE__ */ createIcon(solarClipboardList);
export const Clock = /* @__PURE__ */ createIcon(solarClockCircle);
export const Code2 = /* @__PURE__ */ createIcon(solarCode);
export const Columns2 = /* @__PURE__ */ createIcon(solarColumns2);
export const Columns3 = /* @__PURE__ */ createIcon(solarColumns3);
export const Copy = /* @__PURE__ */ createIcon(solarCopy);
export const CornerDownLeft = /* @__PURE__ */ createIcon(solarArrowToDownLeft);
export const DiagramFlowVertical = /* @__PURE__ */ createIcon(solarDiagramDown);
export const Download = /* @__PURE__ */ createIcon(solarDownloadMinimalistic);
export const Eraser = /* @__PURE__ */ createIcon(solarEraser);
export const ExternalLink = /* @__PURE__ */ createIcon(solarExport);
export const FileDown = /* @__PURE__ */ createIcon(solarFileDownload);
export const FileQuestion = /* @__PURE__ */ createIcon(solarFileQuestionMark);
export const FileSpreadsheet = /* @__PURE__ */ createIcon(solarFileSpreadsheet);
export const FileText = /* @__PURE__ */ createIcon(solarDocumentText);
export const FileUp = /* @__PURE__ */ createIcon(solarUploadSquare);
export const Filter = /* @__PURE__ */ createIcon(solarFilter);
export const FolderTree = /* @__PURE__ */ createIcon(solarFolderTree);
export const FoldHorizontal = /* @__PURE__ */ createIcon(solarDoubleAltArrowLeft);
export const FoldVertical = /* @__PURE__ */ createIcon(solarDoubleAltArrowUp);
export const GitMerge = /* @__PURE__ */ createIcon(solarGitMerge);
export const Grid2X2 = /* @__PURE__ */ createIcon(solarWidget);
export const GripHorizontal = /* @__PURE__ */ createIcon(solarGrip);
export const Heading1 = /* @__PURE__ */ createIcon(solarTextHeading);
export const Heading2 = /* @__PURE__ */ createIcon(solarTextHeading);
export const Heading3 = /* @__PURE__ */ createIcon(solarTextHeading);
export const Heading4 = /* @__PURE__ */ createIcon(solarTextHeading);
export const Heading5 = /* @__PURE__ */ createIcon(solarTextHeading);
export const Heading6 = /* @__PURE__ */ createIcon(solarTextHeading);
export const Heading7 = /* @__PURE__ */ createIcon(solarTextHeading);
export const Heading8 = /* @__PURE__ */ createIcon(solarTextHeading);
export const Heading9 = /* @__PURE__ */ createIcon(solarTextHeading);
export const Highlighter = /* @__PURE__ */ createIcon(solarHighlighter);
export const FontColor = /* @__PURE__ */ createIcon(solarText);
export const PaintRoller = /* @__PURE__ */ createIcon(solarPaintRoller);
export const PaintBucket = /* @__PURE__ */ createIcon(solarPaintBucket);
export const History = /* @__PURE__ */ createIcon(solarHistory);
export const Home = /* @__PURE__ */ createIcon(solarHome2);
export const Image = /* @__PURE__ */ createIcon(solarGallery);
export const IndentDecrease = /* @__PURE__ */ createIcon(solarListIndentDecrease);
export const IndentIncrease = /* @__PURE__ */ createIcon(solarListIndentIncrease);
export const Italic = /* @__PURE__ */ createIcon(solarTextItalic);
export const Languages = /* @__PURE__ */ createIcon(solarTranslation);
export const Layers = /* @__PURE__ */ createIcon(solarLayers);
export const LayoutTemplate = /* @__PURE__ */ createIcon(solarWidget2);
export const Lightbulb = /* @__PURE__ */ createIcon(solarLightbulb);
export const Link2 = /* @__PURE__ */ createIcon(solarLink);
export const List = /* @__PURE__ */ createIcon(solarListUnordered);
export const ListChecks = /* @__PURE__ */ createIcon(solarChecklist);
export const ListCollapse = /* @__PURE__ */ createIcon(solarListCollapse);
export const ListOrdered = /* @__PURE__ */ createIcon(solarListOrdered);
export const ListTodo = /* @__PURE__ */ createIcon(solarListCheck);
export const ListTree = /* @__PURE__ */ createIcon(solarListVertical);
export const Loader2 = /* @__PURE__ */ createIcon(solarRefreshCircle);
export const Lock = /* @__PURE__ */ createIcon(solarLockKeyhole);
export const Maximize2 = /* @__PURE__ */ createIcon(solarMaximize);
export const Menu = /* @__PURE__ */ createIcon(solarHamburgerMenu);
export const Merge = /* @__PURE__ */ createIcon(solarTableCellsMerge);
export const MessageSquare = /* @__PURE__ */ createIcon(solarChatSquare);
export const MessageSquarePlus = /* @__PURE__ */ createIcon(solarChatSquareAdd);
export const Minimize2 = /* @__PURE__ */ createIcon(solarMinimize);
export const Minus = /* @__PURE__ */ createIcon(solarMinus);
export const MoreHorizontal = /* @__PURE__ */ createIcon(solarMenuDots);
export const Network = /* @__PURE__ */ createIcon(solarStructure);
export const Palette = /* @__PURE__ */ createIcon(solarPalette);
export const PanelsTopLeft = /* @__PURE__ */ createIcon(solarWidget3);
export const PanelTop = /* @__PURE__ */ createIcon(solarSidebar);
export const Paperclip = /* @__PURE__ */ createIcon(solarPaperclip);
export const Pencil = /* @__PURE__ */ createIcon(solarPen);
export const Pin = /* @__PURE__ */ createIcon(solarPin);
export const Play = /* @__PURE__ */ createIcon(solarPlay);
export const Plus = /* @__PURE__ */ createIcon(solarAdd);
export const Presentation = /* @__PURE__ */ createIcon(solarPresentationGraph);
export const Printer = /* @__PURE__ */ createIcon(solarPrinter);
export const QrCode = /* @__PURE__ */ createIcon(solarQrCode);
export const Quote = /* @__PURE__ */ createIcon(solarQuote);
export const Redo2 = /* @__PURE__ */ createIcon(solarUndoRight);
export const RefreshCw = /* @__PURE__ */ createIcon(solarRefresh);
export const Repeat2 = /* @__PURE__ */ createIcon(solarRepeat);
export const RotateCcw = /* @__PURE__ */ createIcon(solarRestart);
export const Rows3 = /* @__PURE__ */ createIcon(solarRows3);
export const Scissors = /* @__PURE__ */ createIcon(solarScissors);
export const Search = /* @__PURE__ */ createIcon(solarMagnifer);
export const Share2 = /* @__PURE__ */ createIcon(solarShare);
export const ShieldCheck = /* @__PURE__ */ createIcon(solarShieldCheck);
export const Sigma = /* @__PURE__ */ createIcon(solarCalculatorMinimalistic);
export const Sparkles = /* @__PURE__ */ createIcon(solarStars);
export const SquareCheck = /* @__PURE__ */ createIcon(solarCheckSquare);
export const Square = /* @__PURE__ */ createIcon(solarStop);
export const Strikethrough = /* @__PURE__ */ createIcon(solarTextCross);
export const Table2 = /* @__PURE__ */ createIcon(solarTable);
export const TableProperties = /* @__PURE__ */ createIcon(solarTableProperties);
export const Tag = /* @__PURE__ */ createIcon(solarTag);
export const Timer = /* @__PURE__ */ createIcon(solarStopwatch);
export const Trash2 = /* @__PURE__ */ createIcon(solarTrashBinTrash);
export const Type = /* @__PURE__ */ createIcon(solarText);
export const Underline = /* @__PURE__ */ createIcon(solarTextUnderline);
export const Undo2 = /* @__PURE__ */ createIcon(solarUndoLeft);
export const Upload = /* @__PURE__ */ createIcon(solarUploadMinimalistic);
export const Users = /* @__PURE__ */ createIcon(solarUsersGroupRounded);
export const Volume2 = /* @__PURE__ */ createIcon(solarVolumeLoud);
export const Wand2 = /* @__PURE__ */ createIcon(solarMagicStick3);
export const Workflow = /* @__PURE__ */ createIcon(solarDiagramUp);
export const WrapText = /* @__PURE__ */ createIcon(solarReply2);
export const X = /* @__PURE__ */ createIcon(solarCloseSquare);
export const SidebarClose = /* @__PURE__ */ createIcon(solarSidebarClose);
export const Folder = /* @__PURE__ */ createIcon(solarFolder);
export const Building = /* @__PURE__ */ createIcon(solarBuildings2);
export const Settings = /* @__PURE__ */ createIcon(solarSettings);
export const Database = /* @__PURE__ */ createIcon(solarDatabase);
export const Whiteboard = /* @__PURE__ */ createIcon(solarPenNewSquare);
export const HelpCircle = /* @__PURE__ */ createIcon(solarQuestionCircle);

export const resourceIcons = {
  SidebarFoldIcon: { data: solarSidebarClose },
  DriveNavIcon: { data: solarFolder },
  BuildingIcon: { data: solarBuildings2 },
  LinkIcon: { data: solarLink },
  ArrowDownIcon: { data: solarAltArrowDown },
  ArrowRightIcon: { data: solarArrowRight },
  EditIcon: { data: solarPen },
  DownBoldIcon: { data: solarAltArrowDown },
  BellIcon: { data: solarBell },
  MoreIcon: { data: solarMenuDots },
  SearchIcon: { data: solarMagnifer },
  AddIcon: { data: solarAdd },
  SettingIcon: { data: solarSettings },
  DocColorIcon: { data: solarDocumentText, color: "#336df4" },
  BaseColorIcon: { data: solarDatabase, color: "#8046f3" },
  SlidesColorIcon: { data: solarPresentationGraph, color: "#ed6d0c" },
  SheetColorIcon: { data: solarTable, color: "#16a34a" },
  WhiteboardIcon: { data: solarPenNewSquare },
  HelpIcon: { data: solarQuestionCircle },
};

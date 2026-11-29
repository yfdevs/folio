import { useState } from "react";
import type { Editor } from "@tiptap/core";
import { toolbarRowButton } from "../../../components/editor-control-styles";
import { Network, GitMerge, Plus } from "@folio/components/icons";
import { DocDialog } from "../doc-panels";
import { insertDiagram } from "./diagram-document";
import { diagramToSvg, type DiagramKind } from "./diagram-model";
import { createDiagramTemplate, DIAGRAM_TEMPLATES } from "./diagram-templates";

export function DiagramInsertButton({ editor, kind }: { editor: Editor; kind: DiagramKind }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        className={`${toolbarRowButton} w-[72px] justify-center gap-1 px-1 text-[11px] leading-4`}
        aria-label={kind === "mindmap" ? "插入思维导图" : "插入流程图"}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => setOpen(true)}
      >
        {kind === "mindmap" ? <Network size={14} /> : <GitMerge size={14} />}
        <span>{kind === "mindmap" ? "思维导图" : "流程图"}</span>
      </button>
      {open && (
        <DocDialog
          title={kind === "mindmap" ? "选择思维导图模板" : "选择流程图模板"}
          close={() => setOpen(false)}
        >
          <p className="mb-4 text-xs leading-6 text-ui-muted">
            选择起点，插入后可直接编辑。Tab 添加子主题，Enter 添加同级。
          </p>
          <div className="grid max-h-[60dvh] grid-cols-2 gap-3 overflow-y-auto">
            {DIAGRAM_TEMPLATES.filter((item) => item.kind === kind).map((template) => (
              <button
                key={template.id}
                type="button"
                className="group overflow-hidden rounded-lg border border-ui-border text-left hover:border-ui-accent focus-visible:ring-2 focus-visible:ring-ui-ring"
                onClick={() => {
                  insertDiagram(editor, kind, createDiagramTemplate(template.id));
                  setOpen(false);
                }}
              >
                <div className="flex h-24 items-center justify-center border-b border-ui-border bg-ui-canvas p-3">
                  <img
                    className="max-h-full max-w-full"
                    src={`data:image/svg+xml,${encodeURIComponent(diagramToSvg(createDiagramTemplate(template.id)))}`}
                    alt=""
                  />
                </div>
                <div className="p-3">
                  <span className="flex items-center justify-between text-xs font-medium">
                    {template.name}
                    <Plus size={13} className="text-ui-accent" />
                  </span>
                  <span className="mt-1 block text-[10px] leading-5 text-ui-muted">
                    {template.detail}
                  </span>
                </div>
              </button>
            ))}
          </div>
        </DocDialog>
      )}
    </>
  );
}

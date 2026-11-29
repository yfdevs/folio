import { useState } from "react";
import type { Editor } from "@tiptap/core";
import { DocDialog } from "../doc-panels";
import { formButton, primaryButton, secondaryButton } from "@folio/components/styles";
import { diagramOutline, type DiagramData } from "./diagram-model";
import { parseDiagramOutline } from "./diagram-templates";
import { applyDiagramOutline, readDiagramNode } from "./diagram-document";

export function DiagramOutlineEditor({
  editor,
  getPos,
  data,
  close,
}: {
  editor: Editor;
  getPos: () => number | undefined;
  data: DiagramData;
  close: () => void;
}) {
  const [text, setText] = useState(() => diagramOutline(data)),
    [error, setError] = useState("");
  const [original] = useState(() => JSON.stringify(data));
  return (
    <DocDialog title="大纲编辑" close={close}>
      <p className="mb-3 text-xs leading-6 text-ui-muted">
        每行一个主题，用 Tab 或两个空格缩进。粘贴已有大纲，可一次建立多个分支。
      </p>
      <textarea
        aria-label="导图大纲"
        className="h-72 w-full resize-y rounded-md border border-ui-border bg-ui-canvas p-3 font-mono text-xs leading-6 outline-none focus:border-ui-accent"
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Tab") {
            event.preventDefault();
            const element = event.currentTarget,
              start = element.selectionStart,
              end = element.selectionEnd;
            setText(text.slice(0, start) + "  " + text.slice(end));
            requestAnimationFrame(() => {
              element.selectionStart = element.selectionEnd = start + 2;
            });
          }
        }}
      />
      {error && (
        <p role="alert" className="mt-2 text-xs text-red-600">
          {error}
        </p>
      )}
      <div className="mt-4 flex justify-end gap-2">
        <button className={`${formButton} ${secondaryButton}`} onClick={close}>
          取消
        </button>
        <button
          className={`${formButton} ${primaryButton}`}
          onClick={() => {
            try {
              const pos = getPos(),
                live = typeof pos === "number" ? editor.state.doc.nodeAt(pos) : null;
              if (!live || JSON.stringify(readDiagramNode(live)) !== original)
                throw new Error("导图已被其他操作更新，请关闭后重新打开大纲，避免覆盖更新");
              const next = parseDiagramOutline(text, data.kind, data);
              if (applyDiagramOutline(editor, getPos, next)) close();
              else throw new Error("当前无法编辑导图");
            } catch (failure) {
              setError(failure instanceof Error ? failure.message : "大纲应用失败");
            }
          }}
        >
          应用大纲
        </button>
      </div>
    </DocDialog>
  );
}

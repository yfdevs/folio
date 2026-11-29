// @vitest-environment happy-dom
import { expect, test } from "vite-plus/test";
import { Editor } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import { TableKit } from "@tiptap/extension-table";
import TaskList from "@tiptap/extension-task-list";
import TaskItem from "@tiptap/extension-task-item";
import {
  DOC_STARTER_TEMPLATES,
  applyDocStarterTemplate,
} from "../packages/ui/src/pages/doc/doc-templates";
import {
  DiagramNode,
  DiagramTopicNode,
} from "../packages/ui/src/pages/doc/diagram/diagram-extension";
import { readDiagramNode } from "../packages/ui/src/pages/doc/diagram/diagram-document";
import { normalizeDiagram } from "../packages/ui/src/pages/doc/diagram/diagram-model";
import {
  SHEET_STARTER_TEMPLATES,
  templateWorksheet,
} from "../packages/ui/src/pages/sheet/workbook-templates";
import { calculateWorkbook } from "../packages/ui/src/pages/sheet/workbook-engine";

test.each(SHEET_STARTER_TEMPLATES)(
  "Sheet template $name evaluates every formula and references existing cells",
  (template) => {
    const sheet = templateWorksheet(template),
      values = calculateWorkbook([sheet]).get(sheet.id)!;
    const keys = template.cells.map((cell) => `${cell.row}:${cell.col}`);
    expect(new Set(keys).size).toBe(keys.length);
    for (const cell of template.cells.filter((cell) => cell.raw.startsWith("="))) {
      expect(values[`${cell.row}:${cell.col}`]?.kind, `${template.id}: ${cell.raw}`).not.toBe(
        "error",
      );
      expect(values[`${cell.row}:${cell.col}`]).toBeDefined();
    }
    if (template.id === "department-budget")
      expect(values["6:1"]).toEqual({ kind: "number", value: 47000 });
    if (template.id === "inventory-restock")
      expect(values["2:6"]).toEqual({ kind: "number", value: 25 });
  },
);

test.each(DOC_STARTER_TEMPLATES)(
  "Doc template $name creates valid editable content and never overwrites an existing document",
  (template) => {
    const editor = new Editor({
      element: document.createElement("div"),
      extensions: [StarterKit, TableKit, TaskList, TaskItem, DiagramNode, DiagramTopicNode],
      content: "<p></p>",
    });
    try {
      expect(applyDocStarterTemplate(editor, template)).toBe(true);
      editor.state.doc.check();
      expect(editor.getText().length).toBeGreaterThan(100);
      let diagrams = 0;
      editor.state.doc.descendants((node) => {
        if (node.type.name === "diagram") {
          diagrams++;
          expect(normalizeDiagram(readDiagramNode(node))).not.toBeNull();
        }
      });
      if (template.id === "brainstorm-map") expect(diagrams).toBe(1);
      const before = editor.getJSON();
      expect(applyDocStarterTemplate(editor, template)).toBe(false);
      expect(editor.getJSON()).toEqual(before);
      editor.commands.undo();
      expect(editor.isEmpty).toBe(true);
      editor.setEditable(false);
      expect(applyDocStarterTemplate(editor, template)).toBe(false);
    } finally {
      editor.destroy();
    }
  },
);

import { useMemo, type ReactNode } from "react";
import type { JSONContent } from "@tiptap/core";
import type { DocStarterTemplate } from "./doc-templates";

function text(node: JSONContent): string {
  return node.text ?? (node.content ?? []).map(text).join("");
}
function render(node: JSONContent, key: number): ReactNode {
  const children = node.content?.map(render);
  if (node.type === "heading")
    return (
      <h4 key={key} className="mb-2 mt-5 text-[12px] font-semibold">
        {children}
      </h4>
    );
  if (node.type === "paragraph")
    return (
      <p key={key} className="my-2 text-[10px] leading-5 text-ui-muted">
        {children || <br />}
      </p>
    );
  if (node.type === "bulletList" || node.type === "taskList")
    return (
      <ul key={key} className="my-2 list-disc space-y-1 pl-4 text-[10px] leading-5 text-ui-muted">
        {children}
      </ul>
    );
  if (node.type === "listItem" || node.type === "taskItem") return <li key={key}>{children}</li>;
  if (node.type === "table")
    return (
      <div key={key} className="my-3 overflow-x-auto">
        <table className="w-full border-collapse text-[9px]">
          <tbody>{children}</tbody>
        </table>
      </div>
    );
  if (node.type === "tableRow") return <tr key={key}>{children}</tr>;
  if (node.type === "tableCell" || node.type === "tableHeader")
    return (
      <td
        key={key}
        className={`border border-ui-border px-2 py-1 align-top [&>p]:m-0 [&>p]:text-[9px] ${node.type === "tableHeader" ? "bg-ui-accent-soft font-medium" : ""}`}
      >
        {children}
      </td>
    );
  if (node.type === "diagram")
    return (
      <div key={key} className="my-3 rounded-md border border-ui-border bg-ui-canvas p-3">
        <p className="mb-3 text-center text-[11px] font-semibold text-ui-accent">
          {text(node.content![0])}
        </p>
        <div className="grid grid-cols-2 gap-2">
          {node
            .content!.filter((topic) => topic.attrs?.parent === node.content![0].attrs?.id)
            .map((topic, i) => (
              <span
                key={i}
                className="rounded border border-ui-accent/20 bg-ui-panel px-2 py-1 text-center text-[9px] text-ui-accent"
              >
                {text(topic)}
              </span>
            ))}
        </div>
      </div>
    );
  return node.text ?? <span key={key}>{children}</span>;
}
export function DocTemplatePreview({ template }: { template: DocStarterTemplate }) {
  const content = useMemo(() => template.createContent(), [template]);
  return (
    <article className="p-5">
      <h3 className="mb-4 border-b border-ui-border pb-3 text-base font-semibold">
        {template.name}
      </h3>
      {content.content?.map(render)}
    </article>
  );
}

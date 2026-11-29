import CodeBlock from "@tiptap/extension-code-block";
import {
  NodeViewContent,
  NodeViewWrapper,
  ReactNodeViewRenderer,
  type NodeViewProps,
  useEditorState,
} from "@tiptap/react";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { useEffect, useRef, useState } from "react";
import { Check, Copy } from "@folio/components/icons";
import { Select } from "@folio/components/select";
import { DocButton } from "./doc-toolbar";
import { codeLanguages, normalizeCodeLanguage } from "./doc-code-languages";

const highlightKey = new PluginKey<DecorationSet>("doc-code-highlight");
export const DocCodeBlock = CodeBlock.extend({
  addNodeView: () => ReactNodeViewRenderer(CodeBlockView),
  addProseMirrorPlugins() {
    return [
      ...(this.parent?.() ?? []),
      new Plugin({
        key: highlightKey,
        state: {
          init: () => DecorationSet.empty,
          apply: (transaction, decorations) =>
            transaction.getMeta(highlightKey) ??
            decorations.map(transaction.mapping, transaction.doc),
        },
        props: { decorations: (state) => highlightKey.getState(state) },
        view(view) {
          let timer: ReturnType<typeof setTimeout>;
          let disposed = false;
          async function refresh() {
            const doc = view.state.doc;
            const blocks: { position: number; text: string; language: string }[] = [];
            doc.descendants((node, position) => {
              const language = normalizeCodeLanguage(node.attrs.language);
              if (
                node.type.name === "codeBlock" &&
                language !== "text" &&
                codeLanguages.some((option) => option.value === language)
              ) {
                blocks.push({ position, text: node.textContent, language: node.attrs.language });
                return false;
              }
            });
            if (!blocks.length) {
              if (highlightKey.getState(view.state)?.find().length) {
                view.dispatch(
                  view.state.tr
                    .setMeta(highlightKey, DecorationSet.empty)
                    .setMeta("addToHistory", false),
                );
              }
              return;
            }
            try {
              const { highlightCode } = await import("./doc-code-highlight");
              const parts = await Promise.all(
                blocks.map(async (block) =>
                  (await highlightCode(block.text, block.language).catch(() => [])).map((token) =>
                    Decoration.inline(
                      block.position + 1 + token.from,
                      block.position + 1 + token.to,
                      { style: `color: ${token.color}` },
                    ),
                  ),
                ),
              );
              if (!disposed && view.state.doc === doc) {
                view.dispatch(
                  view.state.tr
                    .setMeta(highlightKey, DecorationSet.create(doc, parts.flat()))
                    .setMeta("addToHistory", false),
                );
              }
            } catch {
              // A failed grammar download must never prevent editing or saving plain code.
            }
          }
          function schedule() {
            clearTimeout(timer);
            timer = setTimeout(() => void refresh(), 100);
          }
          schedule();
          return {
            update: (next, previous) => {
              if (next.state.doc !== previous.doc) schedule();
            },
            destroy: () => {
              disposed = true;
              clearTimeout(timer);
            },
          };
        },
      }),
    ];
  },
}).configure({ enableTabIndentation: true, tabSize: 2, defaultLanguage: "text" });

function CodeBlockView({ node, updateAttributes, editor, selected }: NodeViewProps) {
  const language = normalizeCodeLanguage(node.attrs.language);
  const editable = useEditorState({
    editor,
    selector: ({ editor: current }) => current.isEditable,
  });
  const [wrap, setWrap] = useState(false);
  const [copyState, setCopyState] = useState("");
  const body = useRef<HTMLDivElement>(null);
  const copyTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(copyTimer.current), []);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const animation = body.current?.animate?.([{ opacity: 0.45 }, { opacity: 1 }], {
      duration: 200,
      easing: "ease-out",
    });
    void animation?.finished.catch(() => {});
    return () => animation?.cancel();
  }, [language]);
  const options = codeLanguages.some((option) => option.value === language)
    ? codeLanguages
    : [...codeLanguages, { value: language, label: language }];
  async function copy() {
    try {
      await navigator.clipboard.writeText(node.textContent);
      setCopyState("已复制");
    } catch {
      setCopyState("复制失败，请选中代码复制");
    }
    clearTimeout(copyTimer.current);
    copyTimer.current = setTimeout(() => setCopyState(""), 2200);
  }
  return (
    <NodeViewWrapper
      className={`doc-code-block${selected ? " is-selected" : ""}`}
      data-language={language}
      data-wrap={wrap}
    >
      <div className="doc-code-toolbar" contentEditable={false}>
        <div className="doc-code-language">
          {editable ? (
            <Select
              value={language}
              options={options}
              onChange={(value) => {
                if (editor.isEditable) updateAttributes({ language: value });
              }}
              ariaLabel="代码语言"
              className="doc-code-select"
            />
          ) : (
            <span>{options.find((option) => option.value === language)?.label}</span>
          )}
        </div>
        <div className="doc-code-actions">
          <button
            type="button"
            className="doc-code-wrap"
            aria-label="代码自动换行"
            aria-pressed={wrap}
            onClick={() => setWrap(!wrap)}
          >
            自动换行
          </button>
          <DocButton
            label={copyState || "复制代码"}
            icon={copyState === "已复制" ? <Check size={15} /> : <Copy size={15} />}
            onClick={() => void copy()}
          />
        </div>
      </div>
      <div ref={body} className="doc-code-body">
        <div className="doc-code-gutter" contentEditable={false} aria-hidden="true">
          {Array.from({ length: node.textContent.split("\n").length }, (_, index) => (
            <div key={index}>{index + 1}</div>
          ))}
        </div>
        <pre spellCheck={false}>
          <NodeViewContent<"code"> as="code" style={{ whiteSpace: wrap ? "pre-wrap" : "pre" }} />
        </pre>
      </div>
      <span className="sr-only" role="status" contentEditable={false}>
        {copyState}
      </span>
    </NodeViewWrapper>
  );
}

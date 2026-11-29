import { normalizeCodeLanguage } from "./doc-code-languages";
import { createHighlighterCore } from "shiki/core";
import { createJavaScriptRegexEngine } from "shiki/engine/javascript";

const languages = {
  javascript: () => import("shiki/dist/langs/javascript.mjs"),
  typescript: () => import("shiki/dist/langs/typescript.mjs"),
  tsx: () => import("shiki/dist/langs/tsx.mjs"),
  jsx: () => import("shiki/dist/langs/jsx.mjs"),
  json: () => import("shiki/dist/langs/json.mjs"),
  html: () => import("shiki/dist/langs/html.mjs"),
  css: () => import("shiki/dist/langs/css.mjs"),
  python: () => import("shiki/dist/langs/python.mjs"),
  bash: () => import("shiki/dist/langs/bash.mjs"),
  sql: () => import("shiki/dist/langs/sql.mjs"),
  yaml: () => import("shiki/dist/langs/yaml.mjs"),
  markdown: () => import("shiki/dist/langs/markdown.mjs"),
  go: () => import("shiki/dist/langs/go.mjs"),
  rust: () => import("shiki/dist/langs/rust.mjs"),
  java: () => import("shiki/dist/langs/java.mjs"),
  cpp: () => import("shiki/dist/langs/cpp.mjs"),
};
let highlighter: ReturnType<typeof createHighlighterCore> | undefined;
function getHighlighter() {
  return (highlighter ??= createHighlighterCore({
    themes: [import("shiki/dist/themes/github-light.mjs")],
    langs: [],
    engine: createJavaScriptRegexEngine(),
  }).catch((error) => {
    highlighter = undefined;
    throw error;
  }));
}
export interface CodeColor {
  from: number;
  to: number;
  color: string;
}
const cache = new Map<string, CodeColor[]>();
export async function highlightCode(code: string, value: string): Promise<CodeColor[]> {
  const language = normalizeCodeLanguage(value);
  if (!Object.hasOwn(languages, language) || code.length > 100_000) return [];
  const key = `${language}:${code}`;
  const cached = cache.get(key);
  if (cached) return cached;
  const engine = await getHighlighter();
  await engine.loadLanguage(languages[language as keyof typeof languages]);
  const { tokens } = engine.codeToTokens(code, { lang: language, theme: "github-light" });
  const colors = tokens.flatMap((line) =>
    line
      .filter((token) => token.content.length && token.color)
      .map((token) => ({
        from: token.offset,
        to: token.offset + token.content.length,
        color: token.color!,
      })),
  );
  if (cache.size >= 80) cache.delete(cache.keys().next().value!);
  cache.set(key, colors);
  return colors;
}

export const codeLanguages = [
  { value: "text", label: "纯文本" },
  ...[
    "javascript",
    "typescript",
    "tsx",
    "jsx",
    "json",
    "html",
    "css",
    "python",
    "bash",
    "sql",
    "yaml",
    "markdown",
    "go",
    "rust",
    "java",
    "cpp",
  ].map((value) => ({
    value,
    label:
      (
        {
          javascript: "JavaScript",
          typescript: "TypeScript",
          python: "Python",
          bash: "Shell",
          markdown: "Markdown",
          rust: "Rust",
          java: "Java",
          go: "Go",
          cpp: "C++",
        } as Record<string, string>
      )[value] ?? value.toUpperCase(),
  })),
];
export function normalizeCodeLanguage(value: string | null | undefined) {
  const language = value?.toLowerCase() || "text";
  const aliases: Record<string, string> = {
    js: "javascript",
    ts: "typescript",
    py: "python",
    sh: "bash",
    shell: "bash",
    yml: "yaml",
    md: "markdown",
    cxx: "cpp",
    "c++": "cpp",
    plaintext: "text",
  };
  return Object.hasOwn(aliases, language) ? aliases[language] : language;
}

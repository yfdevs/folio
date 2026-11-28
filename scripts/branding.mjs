/** Product wording only. Package imports, wire headers, storage keys and legal notices keep their upstream identities. */
export function applyProductBranding(source, path) {
  let result = source.replace(/(?<![A-Za-z0-9_/@:-])Jiange(?![A-Za-z0-9_/-])/g, "Folio");
  if (path === "components/brand.tsx") {
    result = result.replace(/^const asset = .*;\r?\n/m, "");
    if (!result.includes("import { Grid2X2 }"))
      result = 'import { Grid2X2 } from "./icons";\n' + result;
    const start = result.indexOf("export function Logo(");
    const end = result.indexOf("export function Avatar(");
    if (start < 0 || end < 0) throw new Error("Unexpected upstream Logo component");
    const component = `export function Logo({ className, withText = true, markClassName, wordmarkClassName, appearance = "auto" }: { className?: string; withText?: boolean; markClassName?: string; wordmarkClassName?: string; appearance?: "auto" | "light" }) {
  return (
    <span role="img" aria-label="Folio" className={cn("inline-flex shrink-0 items-center gap-2.5", className)}>
      <Grid2X2 aria-hidden="true" className={cn("size-7 shrink-0 text-[#3370ff]", markClassName)} />
      {withText && <span className={cn("whitespace-nowrap text-[18px] font-semibold tracking-tight", appearance === "light" ? "text-white" : "text-[#1f2329] dark:text-white", wordmarkClassName)}>Folio</span>}
    </span>
  );
}

`;
    result = result.slice(0, start) + component + result.slice(end);
  }
  return result;
}

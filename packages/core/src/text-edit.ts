/** Minimal UTF-16 replacement that never splits a Unicode surrogate pair. */
export function textReplacement(before: string, after: string) {
  const old = Array.from(before),
    next = Array.from(after);
  let prefix = 0,
    suffix = 0;
  while (prefix < old.length && prefix < next.length && old[prefix] === next[prefix]) prefix++;
  while (
    suffix < old.length - prefix &&
    suffix < next.length - prefix &&
    old[old.length - 1 - suffix] === next[next.length - 1 - suffix]
  )
    suffix++;
  return {
    start: old.slice(0, prefix).join("").length,
    deleteCount: old.slice(prefix, old.length - suffix).join("").length,
    insert: next.slice(prefix, next.length - suffix).join(""),
  };
}

/** Keep display names within the server limit without splitting a visible character. */
export function normalizeGuestName(value: string): string {
  const segments = new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(value.trim());
  let name = "";
  let count = 0;
  for (const { segment } of segments) {
    if (count === 20 || name.length + segment.length > 30) break;
    name += segment;
    count++;
  }
  return name;
}

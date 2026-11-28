/** Stable numeric document key for a local workspace link. This is not an authorization token. */
export function workspaceNodeId(room: string): number {
  return (
    (room.split("").reduce((n, c) => (Math.imul(n, 31) + c.charCodeAt(0)) >>> 0, 7) % 2000000000) +
    1
  );
}

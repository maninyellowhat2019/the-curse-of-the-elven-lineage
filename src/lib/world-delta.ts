/** Compare sets, including links retained on behalf of a viewer who cannot see them. */
export function linkDelta(previous: string[], next: string[]) {
  const before = new Set(previous);
  const after = new Set(next);
  return {
    add: [...after].filter(id => !before.has(id)),
    remove: [...before].filter(id => !after.has(id))
  };
}
export function changesHierarchy(current: {
  type: string;
  title: string;
  parentId: string | null;
  raceId: string | null;
  visibility: string;
}, next: typeof current) {
  return current.type !== next.type || current.title !== next.title || current.parentId !== next.parentId || current.raceId !== next.raceId || current.visibility !== next.visibility;
}

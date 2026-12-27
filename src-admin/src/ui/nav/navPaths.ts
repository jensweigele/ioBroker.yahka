// Folder paths in the nav: compared without regard to case, and moved along when a folder is renamed or moved.

/** True for the same folder, whatever the spelling. */
export const sameFolder = (a: readonly string[], b: readonly string[]): boolean =>
    a.length === b.length && a.every((s, i) => s.toLowerCase() === b[i].toLowerCase());

export const startsWithPath = (path: readonly string[], prefix: readonly string[]): boolean =>
    path.length >= prefix.length && sameFolder(path.slice(0, prefix.length), prefix);

export const idOfPath = (path: readonly string[]): string => path.map(s => s.toLowerCase()).join("/");

/** Follows a folder that was renamed or moved: gives the new path of anything inside it. */
export const rebasePath = (path: string[], from: readonly string[], to: readonly string[]): string[] =>
    startsWithPath(path, from) ? [...to, ...path.slice(from.length)] : path;

/** The ids of the folder `path` and of all folders above it. */
const idsDownTo = (path: readonly string[]): string[] => path.map((_, i) => idOfPath(path.slice(0, i + 1)));

/** Opens a folder and all folders above it. */
export function withOpen(collapsed: Set<string>, path: readonly string[]): Set<string> {
    const ids = idsDownTo(path);
    if (!ids.some(id => collapsed.has(id))) {
        return collapsed;
    }
    const next = new Set(collapsed);
    ids.forEach(id => next.delete(id));
    return next;
}

/** Keeps folders open or closed when one of them is renamed or moved. */
export function rebaseIds(collapsed: Set<string>, from: readonly string[], to: readonly string[]): Set<string> {
    const oldId = idOfPath(from);
    const newId = idOfPath(to);
    if (oldId === newId) {
        return collapsed;
    }
    const next = new Set<string>();
    for (const id of collapsed) {
        next.add(id === oldId || id.startsWith(`${oldId}/`) ? newId + id.slice(oldId.length) : id);
    }
    return next;
}

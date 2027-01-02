// The rules of the nav's drag and drop: what is dragged, where it may land, how the target is shown. Pure: the rects
// of the rows come from the caller.
import { canMoveFolder, type listFolders, type NavRow } from "../../lib/grouping";
import { targetAt } from "./hitTest";
import { idOfPath } from "./navPaths";
import { rowId, type DropHint } from "./rowFacts";

/** the drag data of a folder (item keys never start with this) */
export const FOLDER_DRAG = "folder:";

/** the zone at the top and bottom edge of the tree that scrolls it while dragging (px) */
const SCROLL_EDGE = 44;

type Folders = ReturnType<typeof listFolders>;

/** Marks what is being dragged, a folder or an entry. */
export const dragValueOf = (row: NavRow): string => (row.kind === "item" ? row.key : `${FOLDER_DRAG}${row.id}`);

/** The folder being dragged; undefined when it is an entry. */
export const draggedFolder = (value: string | undefined, folders: Folders): string[] | undefined =>
    value?.startsWith(FOLDER_DRAG)
        ? folders.find(f => idOfPath(f.path) === value.slice(FOLDER_DRAG.length))?.path
        : undefined;

/** True when the dragged entry may be moved out of all folders. */
export function canDropOnRoot(value: string | undefined, folders: Folders): boolean {
    if (value === undefined) {
        return false;
    }
    const moving = draggedFolder(value, folders);
    return moving ? canMoveFolder(moving, []) : true;
}

export interface IRowHit {
    row: NavRow;
    position: "before" | "after";
}

/** Finds the row under the pointer. Measured each time, because rows move while scrolling. */
export function hitRow(
    rows: readonly NavRow[],
    rectOf: (id: string) => { top: number; bottom: number } | undefined,
    clientY: number,
): IRowHit | undefined {
    const live = rows.flatMap(r => {
        const rect = rectOf(rowId(r));
        return rect ? [{ id: rowId(r), kind: r.kind, top: rect.top, bottom: rect.bottom }] : [];
    });
    const hit = targetAt(live, clientY);
    const row = hit ? rows.find(r => rowId(r) === hit.id) : undefined;
    return hit && row ? { row, position: hit.zone === "after" ? "after" : "before" } : undefined;
}

/** True when the pointer is below the last row, which means "no folder". */
export function belowRows(
    rows: readonly NavRow[],
    rectOf: (id: string) => { bottom: number } | undefined,
    clientY: number,
): boolean {
    let bottom = -Infinity;
    for (const r of rows) {
        const rect = rectOf(rowId(r));
        if (rect) {
            bottom = Math.max(bottom, rect.bottom);
        }
    }
    return clientY >= bottom;
}

/** Where the entry would land, to show it before the drop. Undefined when it cannot go there. */
export function hintOver(hit: IRowHit, moving: string[] | undefined): DropHint {
    const { row } = hit;
    if (moving) {
        // a folder lands in a folder: over an item row it means the folder of that item
        const targetPath = row.kind === "folder" ? row.path : row.folderPath;
        if (!canMoveFolder(moving, targetPath)) {
            return undefined;
        }
        return { id: targetPath.length === 0 ? "root" : `f:${idOfPath(targetPath)}`, position: "into" };
    }
    return { id: rowId(row), position: row.kind === "folder" ? "into" : hit.position };
}

/** True for rows that light up because their folder is the target. */
export function inHintedFolder(hint: DropHint, row: NavRow): boolean {
    if (hint?.position !== "into" || !hint.id.startsWith("f:")) {
        return false;
    }
    const folderId = hint.id.slice(2);
    const own = row.kind === "folder" ? idOfPath(row.path) : idOfPath(row.folderPath);
    return (own === folderId || own.startsWith(`${folderId}/`)) && !(row.kind === "folder" && own === folderId);
}

/**
 * How fast the tree scrolls while something is dragged near its edge: pixels per step, negative is up, 0 is not at all.
 */
export function scrollSpeed(
    rect: { top: number; bottom: number },
    box: { scrollTop: number; clientHeight: number; scrollHeight: number },
    clientY: number,
): number {
    const fromTop = clientY - rect.top;
    const fromBottom = rect.bottom - clientY;
    if (fromTop < SCROLL_EDGE && box.scrollTop > 0) {
        return -Math.ceil(((SCROLL_EDGE - fromTop) / SCROLL_EDGE) * 14);
    }
    if (fromBottom < SCROLL_EDGE && box.scrollTop + box.clientHeight < box.scrollHeight) {
        return Math.ceil(((SCROLL_EDGE - fromBottom) / SCROLL_EDGE) * 14);
    }
    return 0;
}

// What a key on a row of the tree does. Pure: the caller runs the command.
import type { NavRow } from "../../lib/grouping";

/** What the tree does after a key. `none`: the key belongs to the tree, but there is nothing to do. */
export type NavKeyCommand =
    | { type: "focus"; index: number }
    | { type: "reorder"; delta: -1 | 1 }
    | { type: "toggle"; id: string }
    | { type: "activate" | "rename" | "menu" | "none" };

export interface INavKey {
    key: string;
    altKey: boolean;
    shiftKey: boolean;
}

export interface INavKeyContext {
    searching: boolean;
    editable: boolean;
}

/** ArrowRight: opens a closed folder, then steps into it */
function inward(rows: readonly NavRow[], index: number): NavKeyCommand | undefined {
    const row = rows[index];
    if (row.kind !== "folder") {
        return undefined;
    }
    if (!row.open) {
        return { type: "toggle", id: row.id };
    }
    return rows[index + 1]?.depth === row.depth + 1 ? { type: "focus", index: index + 1 } : { type: "none" };
}

/** ArrowLeft: closes an open folder, else goes up to the parent folder */
function outward(rows: readonly NavRow[], index: number, searching: boolean): NavKeyCommand | undefined {
    const row = rows[index];
    if (row.kind === "folder" && row.open && !searching) {
        return { type: "toggle", id: row.id };
    }
    if (row.depth > 0) {
        for (let i = index - 1; i >= 0; i--) {
            if (rows[i].kind === "folder" && rows[i].depth === row.depth - 1) {
                return { type: "focus", index: i };
            }
        }
    }
    return undefined;
}

/** What a key does in the tree, for example an arrow or Enter. Undefined for keys the tree does not use. */
export function navKeyCommand(
    event: INavKey,
    rows: readonly NavRow[],
    index: number,
    context: INavKeyContext,
): NavKeyCommand | undefined {
    switch (event.key) {
        case "ArrowDown":
        case "ArrowUp": {
            const delta = event.key === "ArrowDown" ? 1 : -1;
            return event.altKey ? { type: "reorder", delta } : { type: "focus", index: index + delta };
        }
        case "Home":
            return { type: "focus", index: 0 };
        case "End":
            return { type: "focus", index: rows.length - 1 };
        case "ArrowRight":
            return inward(rows, index);
        case "ArrowLeft":
            return outward(rows, index, context.searching);
        case "Enter":
        case " ":
            return { type: "activate" };
        case "F2":
            return rows[index].kind === "folder" && context.editable ? { type: "rename" } : undefined;
        case "ContextMenu":
        case "F10":
            return (event.key === "ContextMenu" || event.shiftKey) && context.editable ? { type: "menu" } : undefined;
        default:
            return undefined;
    }
}

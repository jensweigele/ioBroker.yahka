// Everything the nav writes: patches only (`groupString` / `treeOrder`), an empty list (a no-op drop, an unchanged
// name) writes nothing.
import {
    dissolveFolder,
    formatFolderPath,
    moveItem,
    parseFolderPath,
    renameFolder,
    type IItemPatch,
} from "@yahka/shared-config";
import {
    canMoveFolder,
    moveFolder as movedFolder,
    reorderTarget,
    type IDropTarget,
    type INavModel,
    type NavRow,
} from "../../lib/grouping";
import { idOfPath } from "./navPaths";
import { rowId } from "./rowFacts";
import type { INavFolders } from "./useNavFolders";
import type { IRowFocus } from "./useRowFocus";

type Node = Record<string, any>;

export interface INavActionContext {
    items: readonly Node[];
    keys: readonly string[];
    root: INavModel["root"];
    searching: boolean;
    editable: boolean;
    onPatches: (patches: IItemPatch[]) => void;
    folders: INavFolders;
    restoreAfterWrite: IRowFocus["restoreAfterWrite"];
}

export interface INavActions {
    move: (key: string, target: IDropTarget) => void;

    /** one step up or down among its neighbours */
    reorder: (row: NavRow, delta: -1 | 1) => void;

    /** moves the item into the folder, which may not exist yet ("Move to folder") */
    moveToFolder: (key: string, path: string[]) => void;
    rename: (path: string[], name: string) => void;
    dissolve: (path: string[]) => void;
    addFolder: (parent: string[], name: string) => void;

    /** moves a folder (and all below it) into `target`; the open/closed state and empty folders follow it */
    moveFolder: (path: string[], target: string[]) => void;
}

/** What the user can do in the tree: move, rename and remove folders, and move entries. */
export function useNavActions(context: INavActionContext): INavActions {
    const { items, keys, root, searching, editable, folders, restoreAfterWrite } = context;
    const inputs = items.map((item, index) => ({ key: keys[index], item }));

    const commit = (patches: IItemPatch[]): boolean => {
        if (patches.length === 0) {
            // nothing will change, so there is no write to restore the focus after
            restoreAfterWrite(undefined);
            return false;
        }
        context.onPatches(patches);
        return true;
    };

    const move = (key: string, target: IDropTarget): void => {
        if (!editable) {
            return;
        }
        folders.expand(target.path);
        commit(moveItem(inputs, key, target.path, target.beforeKey));
    };

    const reorder = (row: NavRow, delta: -1 | 1): void => {
        if (row.kind !== "item" || !editable || searching) {
            return;
        }
        const target = reorderTarget(root, row.key, delta);
        if (target) {
            restoreAfterWrite(rowId(row));
            move(row.key, target);
        }
    };

    const moveToFolder = (key: string, path: string[]): void => {
        const normalized = parseFolderPath(formatFolderPath(path));
        if (normalized.length > 0) {
            folders.keep(normalized);
        }
        restoreAfterWrite(`i:${key}`);
        move(key, { path: normalized });
    };

    const rename = (path: string[], name: string): void => {
        const label = name.trim();
        const patches = renameFolder(inputs, path, label);
        const renamed = [...path.slice(0, -1), label];
        if (patches.length > 0) {
            restoreAfterWrite(`f:${idOfPath(renamed)}`);
        }
        folders.relocate(path, renamed);
        commit(patches);
    };

    const dissolve = (path: string[]): void => {
        folders.drop(path);
        commit(dissolveFolder(inputs, path));
    };

    const addFolder = (parent: string[], name: string): void => {
        const path = [...parent, name.trim()];
        folders.keep(path);
        folders.expand(path);
        folders.setActiveFolder(path);
    };

    const moveFolder = (path: string[], target: string[]): void => {
        if (!canMoveFolder(path, target)) {
            return;
        }
        const moved = [...target, path[path.length - 1]];
        restoreAfterWrite(`f:${idOfPath(moved)}`);
        folders.relocate(path, moved);
        folders.expand(target);
        commit(movedFolder(inputs, path, target));
    };

    return { move, reorder, moveToFolder, rename, dissolve, addFolder, moveFolder };
}

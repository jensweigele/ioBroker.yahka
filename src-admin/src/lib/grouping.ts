// Navigation model of the tree: pure and DOM free. Folders and order come from the shared folder model
// (src/shared/config/folders.ts); this file adds what the view needs on top: search, duplicate marks, empty folders
// that only exist in component state, the flat list of visible rows and the drop/reorder target calculations.
import {
    buildFolderTree,
    findFolder,
    folderId,
    labelInFolder,
    canMoveFolder,
    moveFolder,
    type IFolderEntry,
    type IFolderNode,
} from "@yahka/shared-config";
import { nameOf } from "./value";

type Node = Record<string, any>;

export interface INavEntry {
    key: string;
    item: Node;

    /** undefined for a missing or non-string name (#521): the UI shows a placeholder, nothing is written */
    name: string | undefined;

    /** how to name the entry in labels: with its folder when the name is not unique (undefined without a name) */
    label: string | undefined;

    /** another item of this list in the same folder has the name */
    duplicate: boolean;
    enabled: boolean;
}

export interface IFolderRow {
    kind: "folder";

    /** lower-cased path, also the id used for collapsing */
    id: string;
    path: string[];
    label: string;
    depth: number;
    open: boolean;

    /** items in the folder and below */
    count: number;
}

export interface IItemRow {
    kind: "item";
    key: string;
    entry: INavEntry;
    depth: number;

    /** the folder the item sits in ([] = top level) */
    folderPath: string[];
}

export type NavRow = IFolderRow | IItemRow;

export interface INavModel {
    rows: NavRow[];

    /** unfiltered tree including the empty folders */
    root: IFolderNode<Node>;
    searching: boolean;
}

const normalize = (text: string): string => text.toLowerCase().replace(/\s+/g, "");
const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

/**
 * Shows folders the user just created. Empty folders are not stored, because folders exist only through their devices.
 */
export function graftFolders<T>(root: IFolderNode<T>, paths: readonly (readonly string[])[]): void {
    for (const wanted of paths) {
        let node = root;
        for (const segment of wanted) {
            const id = [...node.path, segment].map(s => s.toLowerCase()).join("/");
            let child = node.folders.find(f => f.id === id);
            if (!child) {
                child = { id, path: [...node.path, segment], label: segment, folders: [], entries: [] };
                node.folders.push(child);
                node.folders.sort((a, b) => collator.compare(a.label, b.label));
            }
            node = child;
        }
    }
}

const countItems = (node: IFolderNode<Node>): number =>
    node.entries.length + node.folders.reduce((sum, f) => sum + countItems(f), 0);

export interface IBuildOptions {
    items: readonly unknown[];
    keys: readonly string[];
    search: string;
    isEnabled?: (item: Node) => boolean;

    /** how labels name the top level */
    topLevel?: string;

    /** ids of the folders that are collapsed */
    collapsed: ReadonlySet<string>;

    /** empty folders held in component state */
    extraFolders?: readonly (readonly string[])[];
}

/** Turns the stored list into the rows of the tree, filtered by the search. Works with broken entries too. */
export function buildNavModel(options: IBuildOptions): INavModel {
    const { items, keys, search, collapsed, extraFolders = [] } = options;
    const isEnabled = options.isEnabled ?? ((item: Node) => item.enabled !== false);
    const counts = new Map<string, number>();
    const inFolder = (item: unknown, name: string): string =>
        JSON.stringify([folderId((item as Node | null)?.groupString), name]);
    for (const item of items) {
        const name = nameOf(item);
        if (name !== undefined) {
            const id = inFolder(item, name);
            counts.set(id, (counts.get(id) ?? 0) + 1);
        }
    }
    const root = buildFolderTree<Node>(items.map((item, index) => ({ key: keys[index], item: item as Node })));
    graftFolders(root, extraFolders);

    const needle = normalize(search);
    const searching = needle !== "";
    const toEntry = (e: IFolderEntry<Node>): INavEntry => ({
        key: e.key,
        item: e.item,
        name: e.name,
        label: labelInFolder(items, e.item, options.topLevel ?? "") || undefined,
        duplicate: e.name !== undefined && (counts.get(inFolder(e.item, e.name)) ?? 0) > 1,
        enabled: isEnabled(e.item),
    });
    const visibleEntries = (node: IFolderNode<Node>): INavEntry[] =>
        node.entries.map(toEntry).filter(e => !searching || normalize(e.name ?? "").includes(needle));
    const hasMatch = (node: IFolderNode<Node>): boolean =>
        visibleEntries(node).length > 0 || node.folders.some(hasMatch);

    const rows: NavRow[] = [];
    const walk = (node: IFolderNode<Node>, depth: number): void => {
        for (const folder of node.folders) {
            if (searching && !hasMatch(folder)) {
                continue;
            }
            const open = searching || !collapsed.has(folder.id);
            rows.push({
                kind: "folder",
                id: folder.id,
                path: folder.path,
                label: folder.label,
                depth,
                open,
                count: countItems(folder),
            });
            if (open) {
                walk(folder, depth + 1);
            }
        }
        for (const entry of visibleEntries(node)) {
            rows.push({ kind: "item", key: entry.key, entry, depth, folderPath: node.path });
        }
    };
    walk(root, 0);
    return { rows, root, searching };
}

/**
 * Turns the folder tree into a flat list, parents before their subfolders, for example to choose a folder in a
 * dropdown. `depth` is how far to indent an entry.
 */
export function listFolders(root: IFolderNode<Node>): { path: string[]; depth: number; label: string }[] {
    const out: { path: string[]; depth: number; label: string }[] = [];
    const walk = (node: IFolderNode<Node>, depth: number): void => {
        for (const folder of node.folders) {
            out.push({ path: folder.path, depth, label: folder.label });
            walk(folder, depth + 1);
        }
    };
    walk(root, 0);
    return out;
}

/** The ids of all folders, so that "collapse all" can close them. */
export function allFolderIds(root: IFolderNode<Node>): string[] {
    return listFolders(root).map(f => f.path.map(s => s.toLowerCase()).join("/"));
}

export interface IDropTarget {
    path: string[];

    /** insert before this item; undefined = at the end of the folder */
    beforeKey?: string;
}

/** Works out where a dragged entry ends up when it is dropped on a row. */
export function dropTarget(root: IFolderNode<Node>, over: NavRow, position: "before" | "after"): IDropTarget {
    if (over.kind === "folder") {
        return { path: over.path };
    }
    const folder = findFolder(root, over.folderPath);
    const entries = folder?.entries ?? [];
    const at = entries.findIndex(e => e.key === over.key);
    if (position === "before") {
        return { path: over.folderPath, beforeKey: over.key };
    }
    return { path: over.folderPath, beforeKey: at >= 0 ? entries[at + 1]?.key : undefined };
}

/** Works out the new place when the user moves an entry with Alt+Up or Alt+Down; undefined at the edge. */
export function reorderTarget(root: IFolderNode<Node>, key: string, delta: -1 | 1): IDropTarget | undefined {
    const stack = [root];
    for (let node = stack.pop(); node; node = stack.pop()) {
        const at = node.entries.findIndex(e => e.key === key);
        if (at >= 0) {
            const to = at + delta;
            if (to < 0 || to >= node.entries.length) {
                return undefined;
            }
            return {
                path: node.path,
                beforeKey: delta < 0 ? node.entries[to].key : node.entries[to + 1]?.key,
            };
        }
        stack.push(...node.folders);
    }
    return undefined;
}

export { canMoveFolder, moveFolder };

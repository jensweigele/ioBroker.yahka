/**
 * Folders and order of the devices in the settings page. The folder is stored in `groupString` ("EG/Küche"), the order
 * in `treeOrder`. The lists themselves are never sorted: every function only returns the changes to these two fields,
 * so identities and pairings stay.
 */

import { isObject } from "./is-object";
import { nameText } from "./name-text";

export const FOLDER_SEPARATOR = "/";

/**
 * Distance between the order numbers in a folder. It leaves room to move an item in between without numbering all of
 * them again.
 */
export const TREE_ORDER_STEP = 10;

/**
 * Smallest distance between two order numbers. When there is no room for an item in between, the folder is numbered
 * again.
 */
export const TREE_ORDER_MIN_GAP = 1e-6;

export interface IFolderInput<T = unknown> {
    key: string;
    item: T;
}

export interface IFolderEntry<T = unknown> extends IFolderInput<T> {
    /** undefined for a missing or non-string name (#521) */
    name: string | undefined;

    /** finite `treeOrder`, otherwise undefined */
    order: number | undefined;
}

export interface IFolderNode<T = unknown> {
    /** lower-cased path segments joined by "/"; `''` for the root */
    id: string;

    /** the segments as first written (case of the first spelling seen) */
    path: string[];

    /** last segment; `''` for the root */
    label: string;

    /** sub folders, alphabetical (natural sort) */
    folders: IFolderNode<T>[];

    /** items directly in this folder, in display order */
    entries: IFolderEntry<T>[];
}

/** The fields a move or folder operation may write. */
export interface IFolderPatch {
    groupString?: string;
    treeOrder?: number;
}

export interface IItemPatch {
    key: string;
    patch: IFolderPatch;
}

/** Splits a stored folder such as "Upstairs/Bathroom" into its parts. */
export function parseFolderPath(value: unknown): string[] {
    if (typeof value !== "string") {
        return [];
    }
    return value
        .split(FOLDER_SEPARATOR)
        .map(segment => segment.trim())
        .filter(segment => segment !== "");
}

/** Puts the parts of a folder together in the form that is stored. */
export function formatFolderPath(path: readonly string[]): string {
    return path.join(FOLDER_SEPARATOR);
}

/** True when a folder may have this name: not empty and without "/". */
export function isValidFolderName(name: unknown): name is string {
    return typeof name === "string" && name.trim() !== "" && !name.includes(FOLDER_SEPARATOR);
}

const idOf = (path: readonly string[]): string => path.map(s => s.toLowerCase()).join(FOLDER_SEPARATOR);

/** Gives a folder an id for comparing: "EG / Bad" and "eg/bad" are the same folder and get the same id. */
export function folderId(groupString: unknown): string {
    return idOf(parseFolderPath(groupString));
}

/** Names a device in a message so that the user can find it: with its folder when the name exists twice. */
export function labelInFolder(items: readonly unknown[], item: unknown, topLevel: string): string {
    const name = isObject(item) ? nameText(item.name) : undefined;
    if (!isObject(item) || name === undefined) {
        return "";
    }
    if (!items.some(other => other !== item && isObject(other) && nameText(other.name) === name)) {
        return name;
    }
    return `${name} (${formatFolderPath(parseFolderPath(item.groupString)) || topLevel})`;
}

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });
const byText = (a: string, b: string): number => collator.compare(a, b) || (a < b ? -1 : a > b ? 1 : 0);

function toEntry<T>(input: IFolderInput<T>): IFolderEntry<T> {
    const raw: Record<string, unknown> = isObject(input.item) ? input.item : {};
    const name = typeof raw.name === "string" && raw.name !== "" ? raw.name : undefined;
    const order = typeof raw.treeOrder === "number" && Number.isFinite(raw.treeOrder) ? raw.treeOrder : undefined;
    return { ...input, name, order };
}

/** Sorts a folder as the user arranged it; entries never moved by hand follow by name. */
export function sortEntries<T>(entries: readonly IFolderEntry<T>[]): IFolderEntry<T>[] {
    return entries
        .map((entry, index) => ({ entry, index }))
        .sort((a, b) => {
            const ao = a.entry.order;
            const bo = b.entry.order;
            if (ao !== undefined && bo !== undefined && ao !== bo) {
                return ao - bo;
            }
            if ((ao === undefined) !== (bo === undefined)) {
                return ao === undefined ? 1 : -1;
            }
            return byText(a.entry.name ?? "", b.entry.name ?? "") || a.index - b.index;
        })
        .map(x => x.entry);
}

/** Builds the folder tree of the settings page from the devices, which only store their own folder. */
export function buildFolderTree<T>(items: readonly IFolderInput<T>[]): IFolderNode<T> {
    const root: IFolderNode<T> = { id: "", path: [], label: "", folders: [], entries: [] };
    const nodes = new Map<string, IFolderNode<T>>([["", root]]);
    const ensure = (path: readonly string[]): IFolderNode<T> => {
        const id = idOf(path);
        let node = nodes.get(id);
        if (!node) {
            const parent = ensure(path.slice(0, -1));
            node = {
                id,
                path: [...parent.path, path[path.length - 1]],
                label: path[path.length - 1],
                folders: [],
                entries: [],
            };
            nodes.set(id, node);
            parent.folders.push(node);
        }
        return node;
    };
    for (const input of items) {
        if (!isObject(input.item)) {
            continue;
        }
        ensure(parseFolderPath(input.item.groupString)).entries.push(toEntry(input));
    }
    for (const node of nodes.values()) {
        node.folders.sort((a, b) => byText(a.label, b.label));
        node.entries = sortEntries(node.entries);
    }
    return root;
}

/** Finds a folder in the tree; undefined when it does not exist. */
export function findFolder<T>(root: IFolderNode<T>, path: readonly string[]): IFolderNode<T> | undefined {
    let node: IFolderNode<T> | undefined = root;
    for (const segment of path) {
        const id = idOf([...node.path, segment]);
        node = node.folders.find(f => f.id === id);
        if (!node) {
            return undefined;
        }
    }
    return node;
}

function findEntry<T>(
    root: IFolderNode<T>,
    key: string,
): { folder: IFolderNode<T>; entry: IFolderEntry<T> } | undefined {
    const stack = [root];
    for (let node = stack.pop(); node; node = stack.pop()) {
        const entry = node.entries.find(e => e.key === key);
        if (entry) {
            return { folder: node, entry };
        }
        stack.push(...node.folders);
    }
    return undefined;
}

/**
 * Works out what to store when a device is dragged to another place or folder. Returns nothing when it stays where it
 * is.
 */
export function moveItem<T>(
    items: readonly IFolderInput<T>[],
    key: string,
    targetPath: readonly string[],
    beforeKey?: string | null,
): IItemPatch[] {
    const root = buildFolderTree(items);
    const found = findEntry(root, key);
    if (!found) {
        return [];
    }
    const wanted = targetPath.map(s => s.trim()).filter(s => s !== "");
    const target = findFolder(root, wanted);
    // a new folder takes the spelling the caller gave; an existing one keeps its first spelling
    const targetLabels = target ? target.path : wanted;
    const sameFolder = found.folder.id === idOf(wanted);
    const others = (target?.entries ?? []).filter(e => e.key !== key);
    let at = beforeKey ? others.findIndex(e => e.key === beforeKey) : -1;
    if (at < 0) {
        at = others.length;
    }
    // dropped where it already is (onto itself or into its own gap): nothing to write
    if (sameFolder && (beforeKey === key || at === found.folder.entries.findIndex(e => e.key === key))) {
        return [];
    }

    const patch: IFolderPatch = {};
    if (!sameFolder) {
        patch.groupString = formatFolderPath(targetLabels);
    }
    const result: IItemPatch[] = [{ key, patch }];
    if (others.length === 0) {
        return result;
    }

    const prev = at > 0 ? others[at - 1] : undefined;
    const next = at < others.length ? others[at] : undefined;
    const allOrdered = others.every(e => e.order !== undefined);
    const prevOrder = prev?.order;
    const nextOrder = next?.order;
    let order: number | undefined;
    if (allOrdered) {
        if (prevOrder !== undefined && nextOrder !== undefined) {
            order = (prevOrder + nextOrder) / 2;
            if (nextOrder - prevOrder < TREE_ORDER_MIN_GAP * 2 || order <= prevOrder || order >= nextOrder) {
                order = undefined;
            }
        } else if (prevOrder !== undefined) {
            order = prevOrder + TREE_ORDER_STEP;
        } else if (nextOrder !== undefined) {
            order = nextOrder - TREE_ORDER_STEP;
        }
    }
    if (order !== undefined) {
        patch.treeOrder = order;
        return result;
    }

    // renumber the whole folder once, in the new display order
    const sequence = [...others.slice(0, at).map(e => e.key), key, ...others.slice(at).map(e => e.key)];
    const byKey = new Map(others.map(e => [e.key, e] as const));
    const renumbered: IItemPatch[] = [];
    sequence.forEach((k, index) => {
        const value = (index + 1) * TREE_ORDER_STEP;
        if (k === key) {
            patch.treeOrder = value;
            renumbered.push(result[0]);
        } else if (byKey.get(k)?.order !== value) {
            renumbered.push({ key: k, patch: { treeOrder: value } });
        }
    });
    return renumbered;
}

function rewritePrefix<T>(
    items: readonly IFolderInput<T>[],
    folderPath: readonly string[],
    newPrefix: readonly string[],
): IItemPatch[] {
    const prefix = idOf(folderPath);
    const result: IItemPatch[] = [];
    for (const input of items) {
        if (!isObject(input.item)) {
            continue;
        }
        const path = parseFolderPath(input.item.groupString);
        if (path.length < folderPath.length || idOf(path.slice(0, folderPath.length)) !== prefix) {
            continue;
        }
        result.push({
            key: input.key,
            patch: { groupString: formatFolderPath([...newPrefix, ...path.slice(folderPath.length)]) },
        });
    }
    return result;
}

/**
 * Works out what to store when a folder is renamed: every device in it gets the new path. An existing folder of that
 * name is merged.
 */
export function renameFolder<T>(
    items: readonly IFolderInput<T>[],
    folderPath: readonly string[],
    newName: string,
): IItemPatch[] {
    if (folderPath.length === 0 || !isValidFolderName(newName)) {
        return [];
    }
    const name = newName.trim();
    if (name === folderPath[folderPath.length - 1]) {
        return [];
    }
    const parent = folderPath.slice(0, -1);
    return rewritePrefix(items, folderPath, [...parent, name]);
}

/** Prevents pointless moves: a folder cannot go into itself or to where it already is. */
export function canMoveFolder(folderPath: readonly string[], targetPath: readonly string[]): boolean {
    if (folderPath.length === 0) {
        return false;
    }
    const folder = idOf(folderPath);
    const target = idOf(targetPath);
    if (target === folder || target.startsWith(folder + FOLDER_SEPARATOR)) {
        return false;
    }
    return target !== idOf(folderPath.slice(0, -1));
}

/** Works out what to store when a folder is moved with everything in it. An existing folder of that name is merged. */
export function moveFolder<T>(
    items: readonly IFolderInput<T>[],
    folderPath: readonly string[],
    targetPath: readonly string[],
): IItemPatch[] {
    if (!canMoveFolder(folderPath, targetPath)) {
        return [];
    }
    const target = targetPath.map(s => s.trim()).filter(s => s !== "");
    return rewritePrefix(items, folderPath, [...target, folderPath[folderPath.length - 1]]);
}

/** Works out what to store when a folder is removed but its devices are kept: they move up one level. */
export function dissolveFolder<T>(items: readonly IFolderInput<T>[], folderPath: readonly string[]): IItemPatch[] {
    if (folderPath.length === 0) {
        return [];
    }
    const parent = folderPath.slice(0, -1);
    return rewritePrefix(items, folderPath, parent);
}

/** Applies the changes that the move and rename functions return to a copy of the list. Only used by tests. */
export function applyItemPatches<T>(
    items: readonly IFolderInput<T>[],
    patches: readonly IItemPatch[],
): IFolderInput<T>[] {
    const byKey = new Map(patches.map(p => [p.key, p.patch] as const));
    return items.map(input => {
        const patch = byKey.get(input.key);
        return patch ? { key: input.key, item: { ...(input.item as object), ...patch } as T } : input;
    });
}

// The writes on a whole item of the list: copy, delete, move. Each is one write of the new list.
import type { IItemPatch } from "@yahka/shared-config";
import { collect, duplicateNode } from "../../lib/identity";
import type { KeyRegistry } from "../../lib/keys";
import { duplicateByKey, removeByKey, updateManyByKey } from "../../lib/tree";
import { folderSiblings } from "./entityItems";

type Node = Record<string, any>;

export interface IEntityActionContext {
    registry: KeyRegistry;
    items: Node[];

    /** the bridge identifier */
    ident: string;
    writeItems: (items: Node[]) => void;

    /** the usernames in use, also outside the list: a copy gets a new one */
    usernames: string[];
    selected: string | undefined;
    select: (key: string | undefined) => void;
}

export interface IEntityActions {
    duplicate: (key: string) => void;
    remove: (key: string) => void;

    /** Stores new folders and positions, all at once. Nothing else of the entries changes. */
    applyPatches: (patches: IItemPatch[]) => void;
}

/**
 * Copies, deletes and moves devices or cameras for the tree. A copy is selected afterwards; deleting the selected entry
 * clears the selection.
 */
export function useEntityActions(context: IEntityActionContext): IEntityActions {
    const { registry, items, writeItems, selected, select } = context;

    const duplicate = (key: string): void => {
        const result = duplicateByKey(registry, items, key, source =>
            duplicateNode(source, {
                ident: context.ident,
                // the copy lands in the folder of the source
                names: collect("name", [source, ...folderSiblings(items, source)]),
                usernames: context.usernames,
                seeds: collect("hapUuidSeed", items),
            }),
        );
        if (result.key !== undefined) {
            select(result.key);
            writeItems(result.items);
        }
    };
    const remove = (key: string): void => {
        const next = removeByKey(registry, items, key);
        if (selected === key) {
            select(undefined);
        }
        writeItems(next);
    };
    const applyPatches = (patches: IItemPatch[]): void => {
        if (patches.length > 0) {
            writeItems(
                updateManyByKey(
                    registry,
                    items,
                    patches.map(p => ({ key: p.key, patch: { ...p.patch } })),
                ),
            );
        }
    };

    return { duplicate, remove, applyPatches };
}

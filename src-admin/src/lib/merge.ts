// What a save writes: the stored native with only the changes made on the page. The page may be older than what is
// stored (the adapter fills the bridge on its first start), so it must never write back what it merely loaded.
import { isPlainObject } from "./value";

type Node = Record<string, unknown>;

/** Lists that cannot be merged: if both sides changed them, one side would be lost. */
const LISTS = ["bridge.devices", "cameras"];

const sortKeys = (_key: string, value: unknown): unknown =>
    isPlainObject(value) ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1))) : value;

/** True when two configs have the same content, to tell whether there is something to save. */
export const equal = (a: unknown, b: unknown): boolean =>
    a === b || JSON.stringify(a, sortKeys) === JSON.stringify(b, sortKeys);

/**
 * Combines the user's unsaved changes with a config that changed elsewhere in the meantime. `conflicts` names lists
 * changed on both sides, which must not be written.
 */
export function merge(base: Node, mine: Node, theirs: Node, path = ""): { value: Node; conflicts: string[] } {
    const value: Node = { ...theirs };
    const conflicts: string[] = [];
    for (const key of new Set([...Object.keys(base), ...Object.keys(mine)])) {
        const before = base[key];
        const here = mine[key];
        const there = theirs[key];
        const name = `${path}${key}`;
        if (!equal(here, there)) {
            if (name === "bridge" && isPlainObject(here) && isPlainObject(there)) {
                const bridge = merge(isPlainObject(before) ? before : {}, here, there, "bridge.");
                value[key] = bridge.value;
                conflicts.push(...bridge.conflicts);
                continue;
            }
            if (equal(before, here)) {
                continue;
            }
            if (LISTS.includes(name) && !equal(before, there)) {
                conflicts.push(name);
            }
        }
        if (here === undefined) {
            delete value[key];
        } else {
            value[key] = here;
        }
    }
    return { value, conflicts };
}

import type { KeyRegistry } from "./keys";

// Pure list operations on a config array (devices, cameras, services). Every operation returns a new array and
// never mutates its input. Items are addressed by their stable key, never by index.

/** Finds an entry by its key; -1 when it is gone. */
export function indexOfKey(registry: KeyRegistry, items: readonly unknown[], key: string): number {
    return registry.sync(items).indexOf(key);
}

/** Changes one entry of a list. It keeps its key, so the page stays on it. */
export function updateByKey<T>(registry: KeyRegistry, items: readonly T[], key: string, updater: (item: T) => T): T[] {
    const index = indexOfKey(registry, items, key);
    if (index < 0) {
        return [...items];
    }
    const next = updater(items[index]);
    registry.transfer(items[index], next);
    const result = [...items];
    result[index] = next;
    return result;
}

/**
 * Changes several entries at once, for example when a folder is moved. The order stays; an `undefined` value removes
 * the field.
 */
export function updateManyByKey<T extends object>(
    registry: KeyRegistry,
    items: readonly T[],
    updates: readonly { key: string; patch: Record<string, unknown> }[],
): T[] {
    const keys = registry.sync(items);
    const patches = new Map<string, Record<string, unknown>>();
    for (const { key, patch } of updates) {
        patches.set(key, { ...patches.get(key), ...patch });
    }
    return items.map((item, index) => {
        const patch = patches.get(keys[index]);
        if (!patch) {
            return item;
        }
        const next = setFields(item, patch);
        registry.transfer(item, next);
        return next;
    });
}

export function addItem<T>(items: readonly T[], item: T): T[] {
    return [...items, item];
}

export function removeByKey<T>(registry: KeyRegistry, items: readonly T[], key: string): T[] {
    const index = indexOfKey(registry, items, key);
    if (index < 0) {
        return [...items];
    }
    return items.filter((_item, i) => i !== index);
}

/**
 * Adds a copy at the end of the list. Putting it elsewhere could change the identity of old devices with the same name.
 */
export function duplicateByKey<T extends object>(
    registry: KeyRegistry,
    items: readonly T[],
    key: string,
    makeCopy: (source: T) => T,
): { items: T[]; key: string | undefined } {
    const index = indexOfKey(registry, items, key);
    if (index < 0) {
        return { items: [...items], key: undefined };
    }
    const copy = makeCopy(items[index]);
    return { items: [...items, copy], key: registry.keyOf(copy) };
}

/** Sets a value in a copy of the object; `undefined` removes it. */
export function setField<T extends object>(node: T, field: string, value: unknown): T {
    if (value === undefined) {
        if (!(field in node)) {
            return node;
        }
        const { [field]: _removed, ...rest } = node as Record<string, unknown>;
        return rest as T;
    }
    return { ...node, [field]: value };
}

export function setFields<T extends object>(node: T, patch: Record<string, unknown>): T {
    let result = node;
    for (const [field, value] of Object.entries(patch)) {
        result = setField(result, field, value);
    }
    return result;
}

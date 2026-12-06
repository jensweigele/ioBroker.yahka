export type StoredInputValue = string | number | boolean | undefined;

/**
 * Convert the raw string of a text input into the value that Yahka stores in its
 * configuration. This mirrors the behaviour of the legacy `Utils.getInputValue`.
 */
export function parseInputValue(value: string): StoredInputValue {
    if (value === "") {
        return undefined;
    }
    const asNumber = Number(value);
    if (!Number.isNaN(asNumber)) {
        return asNumber;
    }
    return value;
}

/**
 * Convert a stored value into a string for a text input.
 */
export function toInputString(value: unknown): string {
    if (value === undefined || value === null) {
        return "";
    }
    return String(value);
}

export function clone<T>(value: T): T {
    return structuredClone(value);
}

export function moveItem<T>(array: T[], from: number, to: number): T[] {
    if (from < 0 || to < 0 || from >= array.length || to >= array.length || from === to) {
        return array;
    }
    const result = array.slice();
    const [item] = result.splice(from, 1);
    result.splice(to, 0, item);
    return result;
}

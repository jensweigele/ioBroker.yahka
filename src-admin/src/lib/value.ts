export type StoredInputValue = string | number | boolean | undefined;

/** Turns typed text into what is stored: numbers as numbers, empty as undefined. This is how 1.1.6 did it. */
export function parseInputValue(value: string): StoredInputValue {
    if (value === "") {
        return undefined;
    }
    const asNumber = Number(value);
    // Infinity, -Infinity and 1e400 are not JSON numbers (they would be stored as null): keep the text
    return Number.isFinite(asNumber) ? asNumber : value;
}

/** Turns a stored value into text for an input. */
export function toInputString(value: unknown): string {
    if (value === undefined || value === null) {
        return "";
    }
    if (typeof value === "string") {
        return value;
    }
    if (typeof value === "number" || typeof value === "boolean" || typeof value === "bigint") {
        return String(value);
    }
    return JSON.stringify(value);
}

export const isPlainObject = (value: unknown): value is Record<string, any> =>
    value !== null && typeof value === "object" && !Array.isArray(value);

export function sameValue(left: unknown, right: unknown): boolean {
    if (left === right) {
        return true;
    }
    try {
        return JSON.stringify(left) === JSON.stringify(right);
    } catch {
        return false;
    }
}

/** The name to show; undefined when there is none, so that a placeholder can be shown. */
export function nameOf(node: unknown): string | undefined {
    const name = isPlainObject(node) ? node.name : undefined;
    return typeof name === "string" && name !== "" ? name : undefined;
}

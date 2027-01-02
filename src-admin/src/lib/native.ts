/**
 * Changes one value and returns the whole config, because the page always has to save all of it. The original stays
 * unchanged.
 */
export function writeAttr<T extends Record<string, any>>(data: T, path: string, value: unknown): T {
    const parts = path.split(".");
    const set = (node: unknown, index: number): unknown => {
        const base =
            node !== null && typeof node === "object" && !Array.isArray(node) ? (node as Record<string, unknown>) : {};
        const key = parts[index];
        const child = index === parts.length - 1 ? value : set(base[key], index + 1);
        const next = { ...base };
        if (child === undefined) {
            delete next[key];
        } else {
            next[key] = child;
        }
        return next;
    };
    return set(data, 0) as T;
}

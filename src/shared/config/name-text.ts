/**
 * The name of a device for display, also when it is stored as a number; undefined when there is none. Never use it for
 * identities.
 */
export function nameText(name: unknown): string | undefined {
    if (typeof name === "number" || typeof name === "boolean") {
        return String(name);
    }
    return typeof name === "string" && name !== "" ? name : undefined;
}

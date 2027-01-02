/** False for values HomeKit cannot use (undefined, null, NaN); HAP would replace them with its own. */
export function isUsableHapValue(value: unknown): boolean {
    return value !== undefined && value !== null && !(typeof value === "number" && !Number.isFinite(value));
}

/** Shows an unusable value in the log as it is (`JSON.stringify` would turn NaN into null). */
export function describeInvalid(value: unknown): string {
    return typeof value === "number" ? String(value) : value === undefined ? "undefined" : JSON.stringify(value);
}

/** Refuses the result of an asynchronous user script, which is not supported and could otherwise stop the adapter. */
export function refusePromise(result: unknown): void {
    if (result !== null && typeof result === "object" && typeof (result as PromiseLike<unknown>).then === "function") {
        (result as PromiseLike<unknown>).then(undefined, () => undefined);
        throw new Error("returns a Promise, which is not supported");
    }
}

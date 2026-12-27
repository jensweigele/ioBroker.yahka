// Rules of the Bridge tab fields that block saving; the field shows the same text.
import { USERNAME_PATTERN } from "@yahka/shared-config";

/**
 * Checks the format of the bridge's address. An empty one is not reported here: the adapter fills it in on its first
 * start, and later the validation reports it.
 */
export function usernameError(username: unknown): string | undefined {
    return !username || (typeof username === "string" && USERNAME_PATTERN.test(username))
        ? undefined
        : "Format: AA:BB:CC:DD:EE:FF";
}

/** Checks a port: a number from 0 to 65535, or nothing. */
export function portError(port: unknown): string | undefined {
    if (port === undefined || port === null) {
        return undefined;
    }
    const text = typeof port === "string" || typeof port === "number" ? String(port).trim().replace(",", ".") : "?";
    if (text === "") {
        return undefined;
    }
    const value = parseFloat(text);
    return value >= 0 && value <= 65535 ? undefined : "Port: 0 - 65535";
}

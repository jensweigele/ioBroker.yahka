/**
 * HomeKit's rule for names. Pure and DOM free: the backend and the admin use the same code.
 */

/**
 * The names Apple allows: a letter or digit first and last, and only certain characters in between. Same rule as in
 * HAP-NodeJS.
 */
export const HAP_NAME_PATTERN = /^[\p{L}\p{N}](?:[\p{L}\p{N}\p{Zs}\u2019'&!._:;()/,-]*[\p{L}\p{N}])?$/u;

/** True when the Home app accepts the name. */
export function isValidHapName(name: unknown): boolean {
    return typeof name === "string" && HAP_NAME_PATTERN.test(name);
}

/** Turns a name into one the Home app accepts, for example without emoji. Never use it for identities. */
export function sanitizeHapName(name: string): string {
    if (isValidHapName(name)) {
        return name;
    }
    // decomposed characters (letter + combining mark) fail HAP's pattern; composed they are letters
    const composed = name.normalize("NFC");
    if (isValidHapName(composed)) {
        return composed;
    }
    name = composed;
    let result = name.replace(/[^\p{L}\p{N}\p{Zs}\u2019'&!._:;()/,-]/gu, " ");
    if (/\)\p{Zs}*$/u.test(result)) {
        // "Bad (OG)" must not become "Bad (OG"
        result = result.replace(/[()]/g, " ");
    }
    result = result
        .replace(/^[^\p{L}\p{N}]+/u, "")
        .replace(/[^\p{L}\p{N}]+$/u, "")
        .replace(/\p{Zs}{2,}/gu, " ");
    return result === "" || !isValidHapName(result) ? name : result;
}

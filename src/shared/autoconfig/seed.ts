/** Creates the HomeKit identity of new and copied devices. Existing devices are never touched. */

/** Gives secure random bytes. */
export type RandomBytes = (length: number) => Uint8Array;

/** Length of the random part. That is enough, because it is also compared with the ones in use. */
const SEED_BYTES = 4;

/**
 * Creates the identity of a new device. It is random, so the device can be renamed later without losing its room and
 * automations.
 */
export function createRandomSeed(ident: string, random: RandomBytes, taken: Iterable<string>): string {
    const used = new Set(taken);
    let seed: string;
    do {
        seed = `${ident}:${Array.from(random(SEED_BYTES), b => b.toString(16).padStart(2, "0")).join("")}`;
    } while (used.has(seed));
    return seed;
}

/** Lists the identities already in use, so that a new device never gets one of them. */
export function seedsOf(devices: readonly unknown[]): string[] {
    return devices.flatMap(d => {
        const seed = typeof d === "object" && d !== null ? (d as { hapUuidSeed?: unknown }).hapUuidSeed : undefined;
        return typeof seed === "string" && seed !== "" ? [seed] : [];
    });
}

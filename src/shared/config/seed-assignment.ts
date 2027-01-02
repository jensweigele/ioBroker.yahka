/**
 * Predicts which identity the bridge will give each device, for warnings and previews. Has to follow the same rules as
 * `deviceIdentity`.
 */
export function assignSeeds(
    ident: string,
    devices: readonly Record<string, unknown>[],
): { seed: string; pinned: boolean }[] {
    const taken = new Set<string>();
    const pinnedSeeds = devices.map(({ hapUuidSeed: seed }) => {
        if (typeof seed !== "string" || seed === "" || taken.has(seed)) {
            return undefined;
        }
        taken.add(seed);
        return seed;
    });
    return devices.map((device, index) => {
        const pinned = pinnedSeeds[index];
        if (pinned !== undefined) {
            return { seed: pinned, pinned: true };
        }
        // the bridge puts the stored name into the seed as it is, also when it is missing or a number
        const derived = `${ident}:${String(device.name)}`;
        let seed = derived;
        for (let n = 1; taken.has(seed); n++) {
            seed = `${derived}_${n}`;
        }
        taken.add(seed);
        return { seed, pinned: false };
    });
}

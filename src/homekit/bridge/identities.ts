import { uuid } from "@homebridge/hap-nodejs";
import type { ILogger } from "../../lib/interfaces";
import { nameText } from "../../shared/config/name-text";
import type { Configuration } from "../../shared/config/types";

/** Name for a device without one. Contains no position, so that sorting the list changes nothing. */
export const FALLBACK_DEVICE_NAME = "Device";

/** The stored identity of a device. */
export interface IPinnedIdentity {
    uuid: string;
    displayName: string;
}

export interface IPinnedIdentities {
    pinned: Map<Configuration.IDeviceConfig, IPinnedIdentity>;

    /** pinned UUIDs are reserved so that unpinned devices can never take them */
    reserved: Set<string>;
}

/**
 * Reserves the stored HomeKit identities before any device is built, so that no other device can take one and break
 * rooms and automations. If two devices have the same one, the first keeps it.
 */
export function collectPinnedIdentities(
    ident: string,
    devices: Configuration.IDeviceConfig[],
    logger: ILogger,
    label: (device: Configuration.IDeviceConfig) => string,
): IPinnedIdentities {
    const pinned = new Map<Configuration.IDeviceConfig, IPinnedIdentity>();
    const reserved = new Set<string>();
    const prefix = `${ident}:`;
    for (const device of devices) {
        // an entry that is no device is reported when the devices are built
        if (!device || device.enabled === false || device.publishAsOwnDevice) {
            continue;
        }
        const seed = device.hapUuidSeed;
        if (typeof seed !== "string" || seed === "") {
            continue;
        }
        const deviceUuid = uuid.generate(seed);
        if (reserved.has(deviceUuid)) {
            logger.warn(
                `device ${label(device)}: pinned hapUuidSeed ${seed} is already in use (copied device?); deriving the identity from the name`,
            );
            continue;
        }
        reserved.add(deviceUuid);
        // the display name keeps the pinned `_n` suffix, but follows a rename of the device
        const pinnedName = seed.startsWith(prefix) ? seed.slice(prefix.length) : undefined;
        const suffix = pinnedName ? /_\d+$/.exec(pinnedName) : null;
        const name = nameText(device.name) ?? FALLBACK_DEVICE_NAME;
        const displayName = suffix && pinnedName === `${device.name}${suffix[0]}` ? `${name}${suffix[0]}` : name;
        pinned.set(device, { uuid: deviceUuid, displayName });
    }
    return { pinned, reserved };
}

/** Decides which HomeKit identity a device gets: its stored one, otherwise one made from its name. */
export function deviceIdentity(
    ident: string,
    device: Configuration.IDeviceConfig,
    pinned: IPinnedIdentity | undefined,
    isTaken: (uuid: string) => boolean,
): { devName: string; deviceID: string; seed: string } {
    if (pinned) {
        // only devices with a seed are pinned
        return { devName: pinned.displayName, deviceID: pinned.uuid, seed: device.hapUuidSeed as string };
    }
    // the seed takes the stored value, as it always has; only the shown name may be the fallback
    const name = nameText(device.name) ?? FALLBACK_DEVICE_NAME;
    let devName = name;
    let seed = `${ident}:${device.name}`;
    let deviceID = uuid.generate(seed);
    let i = 0;
    while (isTaken(deviceID)) {
        devName = `${name}_${++i}`;
        seed = `${ident}:${device.name}_${i}`;
        deviceID = uuid.generate(seed);
    }
    return { devName, deviceID, seed };
}

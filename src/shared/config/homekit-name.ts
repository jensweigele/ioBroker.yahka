/**
 * The setting `folderNamesInHomeKit`: puts the folder in front of the names in the Home app. Never affects identities.
 */
import { parseFolderPath } from "./folders";
import { isValidHapName, sanitizeHapName } from "./hap-name";
import { nameText } from "./name-text";
import { assignSeeds } from "./seed-assignment";

/** Longest name HomeKit accepts, in bytes. */
export const HOMEKIT_NAME_MAX_BYTES = 63;

/** Length at which HAP cuts a name. */
const HAP_MAX_LENGTH = 64;

/** Stands between folder and device name. */
const SEPARATOR = " / ";

type Node = Record<string, unknown>;

/** True when the user wants the folder in front of the device names. */
export function folderNamesEnabled(bridge: unknown): boolean {
    return (bridge as Node | null | undefined)?.folderNamesInHomeKit === true;
}

/**
 * True for the device name itself, or a name that starts with it, such as "Light 2" or "Light Ceiling" for "Light".
 * Only these get the folder in front.
 */
export function isDeviceNameOrContinuation(name: string, deviceName: unknown): boolean {
    return (
        typeof deviceName === "string" &&
        deviceName !== "" &&
        (name === deviceName || name.startsWith(`${deviceName} `))
    );
}

/** Cuts a name like HAP does, without breaking an emoji in half. */
function cutLikeHap(name: string): string {
    return name.slice(0, HAP_MAX_LENGTH).replace(/[\uD800-\uDBFF]$/, "");
}

/**
 * Puts the folders in front of a name, for example "Kitchen / Light". If it gets too long, folders are left out, never
 * parts of the name.
 */
export function withFolderNames(groupString: unknown, name: string): string {
    const plain = sanitizeHapName(cutLikeHap(name));
    // nothing HomeKit could show: the folders alone must not take its place
    if (!isValidHapName(plain)) {
        return plain;
    }
    // a folder without a letter or digit (an emoji) would leave an empty level
    const folders = parseFolderPath(groupString).filter(folder => /[\p{L}\p{N}]/u.test(folder));
    const encoder = new TextEncoder();
    for (let first = 0; first < folders.length; first++) {
        const full = sanitizeHapName([...folders.slice(first), plain].join(SEPARATOR));
        if (isValidHapName(full) && encoder.encode(full).length <= HOMEKIT_NAME_MAX_BYTES) {
            return full;
        }
    }
    return plain;
}

/**
 * The name the bridge gives a device: its own, or with `_n` when another one has the same. Has to follow the same rules
 * as the bridge.
 */
function addedName(devices: readonly unknown[], device: unknown, ident: unknown): string | undefined {
    // a disabled device: the name it gets once it is switched on
    const target: Node = { ...(device as Node), enabled: true };
    const list = devices
        .map(item => (item === device ? target : (item as Node)))
        .filter(item => item && item.enabled !== false && !item.publishAsOwnDevice);
    const seed = assignSeeds(String(ident), list)[list.indexOf(target)]?.seed;
    if (seed === undefined) {
        return undefined;
    }
    const name = target.name as string;
    const seedName = seed.slice(`${ident as string}:`.length);
    const suffix = /_\d+$/.exec(seedName);
    return suffix && seed === `${ident as string}:${name}${suffix[0]}` ? seedName : name;
}

/** Shows the user in advance which name the Home app will get. `device` must be an element of `devices`. */
export function homeKitDeviceName(devices: readonly unknown[], device: unknown, ident: unknown): string | undefined {
    const node = device as Node;
    if (nameText(node?.name) === undefined || node.publishAsOwnDevice) {
        return undefined;
    }
    const name = addedName(devices, device, ident);
    return name === undefined ? undefined : withFolderNames(node.groupString, String(name));
}

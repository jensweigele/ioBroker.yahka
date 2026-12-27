import { createRandomSeed, type RandomBytes } from "@yahka/autoconfig";
import { generatePincode, generateUsername, type Rng } from "@yahka/shared-config";
import { advertiserPatch } from "./advertiser";
import { FFMPEG_DEFAULT } from "./defaults";
import { isPlainObject } from "./value";

type Node = Record<string, any>;

/** Random numbers for PINs and addresses. */
export const browserRng: Rng = () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;

/** Secure random numbers for the identity of new devices, because two devices must never get the same. */
export const browserRandomBytes: RandomBytes = length => crypto.getRandomValues(new Uint8Array(length));

/** Names a copy: "Lamp copy", then "Lamp copy 2". */
export function uniqueCopyName(name: string, taken: Iterable<string>): string {
    const used = new Set(taken);
    const base = `${name} copy`;
    if (!used.has(base)) {
        return base;
    }
    for (let n = 2; ; n++) {
        const candidate = `${base} ${n}`;
        if (!used.has(candidate)) {
            return candidate;
        }
    }
}

/** Creates an address that no other device uses yet. */
export function freshUsername(taken: Iterable<string>, rng: Rng = browserRng): string {
    const used = new Set([...taken].map(u => u.toLowerCase()));
    for (let attempt = 0; attempt < 1000; attempt++) {
        const candidate = generateUsername(rng);
        if (!used.has(candidate.toLowerCase())) {
            return candidate;
        }
    }
    return generateUsername(rng);
}

/** Start of the identity of a new camera. Cameras are not on the bridge, so they do not use its identifier. */
export const CAMERA_SEED_PREFIX = "Camera";

export interface IDuplicateContext {
    /** the bridge identifier, the first part of the `hapUuidSeed` */
    ident: string;

    /** names in the folder of the copy, which must not be used again */
    names: Iterable<string>;

    /** usernames of the bridge, own devices and cameras */
    usernames: Iterable<string>;

    /** every `hapUuidSeed` in use */
    seeds?: Iterable<string>;
}

/**
 * Copies a device or camera and gives the copy its own identity and address, because two devices with the same ones
 * would break the pairing.
 */
export function duplicateNode(
    source: Node,
    context: IDuplicateContext,
    rng: Rng = browserRng,
    random: RandomBytes = browserRandomBytes,
): Node {
    const copy: Node = structuredClone(source);
    delete copy.hapUuidSeed;
    if (typeof copy.name === "string" && copy.name !== "") {
        copy.name = uniqueCopyName(copy.name, context.names);
    }
    const isCamera = copy.configType === "ipcamera";
    if (isCamera || copy.publishAsOwnDevice === true) {
        copy.username = freshUsername(context.usernames, rng);
        copy.port = 0;
    }
    copy.hapUuidSeed = createRandomSeed(isCamera ? CAMERA_SEED_PREFIX : context.ident, random, context.seeds ?? []);
    return copy;
}

/** The default settings of a new camera with its own address and PIN. `createItem.ts` adds the HomeKit identity. */
export function newCamera(count: number, usernames: Iterable<string>, rng: Rng = browserRng): Node {
    return {
        configType: "ipcamera",
        manufacturer: "",
        model: "",
        name: `<new camera ${count}>`,
        serial: "",
        firmware: "",
        port: 0,
        username: freshUsername(usernames, rng),
        pincode: generatePincode(rng),
        enabled: true,
        source: "",
        codec: "libx264",
        maxWidth: 1920,
        maxHeight: 1080,
        maxFPS: 60,
        verboseLogging: false,
        ffmpegCommandLine: structuredClone(FFMPEG_DEFAULT),
        enableAudio: false,
        devices: [],
        services: [],
        ...advertiserPatch("ciao"),
    };
}

/** Fills in address and PIN when a device is published on its own for the first time. */
export function ownDevicePatch(
    device: Node,
    usernames: Iterable<string>,
    rng: Rng = browserRng,
): Record<string, unknown> {
    const patch: Record<string, unknown> = {};
    if (typeof device.username !== "string" || device.username === "") {
        patch.username = freshUsername(usernames, rng);
    }
    if (typeof device.pincode !== "string" || device.pincode === "") {
        patch.pincode = generatePincode(rng);
    }
    if (device.port === undefined) {
        patch.port = 0;
    }
    if (device.advertiser === undefined) {
        Object.assign(patch, advertiserPatch("ciao"));
    }
    return patch;
}

/** Lists the values in use, for example all addresses, to avoid using one twice. */
export function collect(field: string, ...lists: unknown[][]): string[] {
    const result: string[] = [];
    for (const list of lists) {
        for (const item of list) {
            if (isPlainObject(item) && typeof item[field] === "string" && item[field] !== "") {
                result.push(item[field]);
            }
        }
    }
    return result;
}

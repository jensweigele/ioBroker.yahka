// APPLY API (pure, append-only; for the wizard in src-admin):
//
//   applyProposals(native, accepted, options?) -> { ok: true, native, added } | { ok: false, error, detail? }
//     native:    the FULL instance native object (admin replaces its data with whatever is passed to onChange, so the
//                result is the full object: everything except `bridge.devices` is carried over by reference).
//     accepted:  confirmed proposals (`isComplete`); `name` and `room` are the user's edits.
//     Result:    `bridge.devices` = the existing array element for element (same references, same order) followed by
//                the new devices. Nothing is edited, removed or reordered; `native` and `accepted` are not mutated.
//     errors:    `bridge-ident-missing` (no/empty `bridge.ident`), `proposal-incomplete`.
//     New device: customdevice, enabled, publishAsOwnDevice false, groupString = room, a random hapUuidSeed (`options.random`,
//                see seed.ts): the identity never depends on the name.
//     Names:     unique within their folder (suffix " 2", " 3", ...), see `uniqueDeviceName`.
//   createEmptyDevice(native, name, folder, options?) -> TApplyResult   the blank-device path of the New device modal:
//                the same rules (append-only, unique name, random `hapUuidSeed`), no services; `folder` is the
//                `groupString` ('' = top level)
//   uniqueDeviceName(native, name, folder) -> string      live check for the name field
//   isNameTaken(native, name, folder) -> boolean
import { folderId } from "../config/folders";
import type { Configuration, INativeConfig } from "../config/types";
import { freeName } from "./helpers";
import { isComplete } from "./propose";
import { createRandomSeed, seedsOf, type RandomBytes } from "./seed";
import type { IDeviceIdentity, IProposal } from "./types";

export interface IApplyOptions {
    /** secure random generator for the identity of the new devices */
    random: RandomBytes;

    /** createEmptyDevice only: identity fields taken from the picked ioBroker object (fallback of the modal) */
    identity?: IDeviceIdentity;
}

export type TApplyError = "bridge-ident-missing" | "proposal-incomplete";

export type TApplyResult =
    | {
          ok: true;
          native: INativeConfig;
          added: Configuration.IDeviceConfig[];
      }
    | {
          ok: false;
          error: TApplyError;
          detail?: string;
      };

const isObject = (v: unknown): v is Record<string, any> => typeof v === "object" && v !== null && !Array.isArray(v);

function identOf(native: INativeConfig | undefined | null): string | undefined {
    const ident = isObject(native?.bridge) ? native.bridge.ident : undefined;
    return typeof ident === "string" && ident !== "" ? ident : undefined;
}

// Names are unique within ONE folder only (the same normalised path, see config/folders.ts), because the identity of a
// new device does not depend on its name. Cameras and the bridge are separate and reserve nothing.
function namesIn(devices: readonly unknown[], folder: string): Set<string> {
    const id = folderId(folder);
    return new Set(
        devices.flatMap(d =>
            isObject(d) && typeof d.name === "string" && folderId(d.groupString) === id ? [d.name] : [],
        ),
    );
}

const devicesOf = (native: INativeConfig): Configuration.IDeviceConfig[] =>
    Array.isArray(native.bridge?.devices) ? native.bridge.devices : [];

/** True when the folder already has a device with this name. */
export function isNameTaken(native: INativeConfig, name: string, folder: string): boolean {
    return namesIn(devicesOf(native), folder).has(name);
}

/** Finds a free name in the folder: "Lamp", then "Lamp 2", "Lamp 3". */
export function uniqueDeviceName(native: INativeConfig, name: string, folder: string): string {
    return freeName(name.trim(), namesIn(devicesOf(native), folder));
}

interface INewDevice {
    name: string;
    folder: string;
    category: number;
    identity?: IDeviceIdentity;
    availability?: IProposal["availability"];

    /** gets the final name */
    services(name: string): Configuration.IServiceConfig[];
}

function appendDevices(native: INativeConfig, wanted: INewDevice[], random: RandomBytes): TApplyResult {
    const ident = identOf(native);
    const bridge = native.bridge;
    if (!ident || !bridge) {
        return { ok: false, error: "bridge-ident-missing" };
    }
    const existing = devicesOf(native);
    const added: Configuration.IDeviceConfig[] = [];
    const seeds = seedsOf(existing);
    for (const { folder, category, identity, availability, ...device } of wanted) {
        const name = freeName(device.name, namesIn([...existing, ...added], folder));
        const hapUuidSeed = createRandomSeed(ident, random, seeds);
        seeds.push(hapUuidSeed);
        added.push({
            configType: "customdevice",
            enabled: true,
            name,
            category,
            manufacturer: identity?.manufacturer ?? "",
            model: identity?.model ?? "",
            serial: identity?.serial ?? "",
            firmware: identity?.firmware ?? "",
            groupString: folder,
            availableState: availability?.state ?? "",
            ...(availability?.conversion ? { availableStateConversionFunction: availability.conversion } : {}),
            publishAsOwnDevice: false,
            hapUuidSeed,
            services: device.services(name),
        });
    }
    return { ok: true, native: { ...native, bridge: { ...bridge, devices: [...existing, ...added] } }, added };
}

/** Adds the suggested devices the user accepted. Adds none if one of them is incomplete. */
export function applyProposals(native: INativeConfig, accepted: IProposal[], options: IApplyOptions): TApplyResult {
    const bad = accepted.find(p => !isComplete(p));
    if (bad && identOf(native)) {
        return { ok: false, error: "proposal-incomplete", detail: bad.key };
    }
    const wanted = accepted.map(p => ({
        name: (p.name ?? "").trim() || "Device",
        folder: p.room,
        category: p.category,
        identity: p,
        availability: p.availability,
        services: (name: string) =>
            (JSON.parse(JSON.stringify(p.services)) as Configuration.IServiceConfig[]).map(s => ({
                ...s,
                name: s.subType ? `${name} ${s.subType}` : name,
            })),
    }));
    return appendDevices(native, wanted, options.random);
}

/** Adds a device without services, for users who want to set it up themselves. */
export function createEmptyDevice(
    native: INativeConfig,
    name: string,
    folder: string,
    options: IApplyOptions,
): TApplyResult {
    const device = {
        name: name.trim() || "New device",
        folder,
        category: 1,
        identity: options.identity,
        services: () => [],
    };
    return appendDevices(native, [device], options.random);
}

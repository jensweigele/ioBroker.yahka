// Turns groups of controls into proposals.
import { availabilityOf } from "./availability";
import { deviceIdentity } from "./device-identity";
import { buildControl } from "./rules";
import { idsOf, nameOf, parentId, sanitizeDeviceName, uniq } from "./helpers";
import { addControl, type IGroup } from "./propose-groups";
import type { IShellyPart } from "./vendors/shelly";
import type {
    IDeviceIdentity,
    IMissingCharacteristic,
    IProposal,
    IProposeOptions,
    IService,
    TObjectMap,
} from "./types";
import { PARTIAL_NOTES, UNCHECKED_NOTES } from "./types";

function roomOf(options: IProposeOptions, ids: string[], deviceId: string): string {
    const rooms = options.rooms ?? {};
    for (const id of [...ids, ...ids.map(parentId), deviceId]) {
        if (rooms[id]) {
            return rooms[id];
        }
    }
    return "";
}

/** Decides whether a suggestion is complete and preselected. Call it again after every change to a suggestion. */
export function finalize(p: IProposal): IProposal {
    const stateIds = uniq(p.services.flatMap(s => s.characteristics.flatMap(idsOf)));
    const status =
        p.services.length === 0
            ? "unsupported"
            : p.missing.length > 0 || p.notes.some(n => PARTIAL_NOTES.includes(n))
              ? "partial"
              : "ok";
    return {
        ...p,
        stateIds,
        status,
        defaultChecked: status === "ok" && !p.notes.some(n => UNCHECKED_NOTES.includes(n)),
    };
}

function withSubTypes(services: IService[], name: string): IService[] {
    const counts = new Map<string, number>();
    services.forEach(s => counts.set(s.type, (counts.get(s.type) ?? 0) + 1));
    const seen = new Map<string, number>();
    return services.map(s => {
        if ((counts.get(s.type) ?? 0) < 2) {
            return s;
        }
        const n = (seen.get(s.type) ?? 0) + 1;
        seen.set(s.type, n);
        return { ...s, subType: String(n), name: `${name} ${n}` };
    });
}

function baseOf(
    deviceId: string,
    objects: TObjectMap,
    options: IProposeOptions,
): { deviceId: string; room: string } & IDeviceIdentity {
    return { deviceId, room: "", ...deviceIdentity(deviceId, objects, options.values) };
}

/** Shows the user a device yahka cannot suggest anything for, instead of leaving it out silently. */
export function unsupportedProposal(
    deviceId: string,
    objects: TObjectMap,
    options: IProposeOptions,
    key: string,
    notes: string[],
    detectedTypes: string[],
): IProposal {
    return finalize({
        ...baseOf(deviceId, objects, options),
        key,
        name: sanitizeDeviceName(nameOf(objects, deviceId)),
        category: 1,
        status: "unsupported",
        notes,
        missing: [],
        services: [],
        detectedTypes,
        stateIds: [],
        defaultChecked: false,
        room: roomOf(options, [], deviceId),
    });
}

/** Turns what was found for a device into a suggestion, and lists what the user still has to pick. */
export function toProposal(
    groups: IGroup[],
    objects: TObjectMap,
    options: IProposeOptions,
    key: string,
    name: string,
    extraNotes: string[] = [],
): IProposal {
    const { deviceId } = groups[0];
    const missing: IMissingCharacteristic[] = [];
    let services: IService[] = [];
    const notes: string[] = [...extraNotes];
    for (const g of groups) {
        notes.push(...g.notes);
        const names = new Set(g.characteristics.map(c => c.name));
        const serviceIndex = services.length;
        for (const req of g.required) {
            if (!names.has(req)) {
                missing.push({ serviceIndex, serviceType: g.service, characteristic: req, hint: g.unresolved });
            }
        }
        services.push({ name, type: g.service, subType: "", characteristics: g.characteristics });
        for (const x of g.extra) {
            services.push({ name, type: x.type, subType: "", characteristics: x.characteristics });
        }
    }
    services = withSubTypes(services, name);
    const relay = groups.find(g => g.relay);
    const ids = groups.flatMap(g => g.characteristics.flatMap(idsOf));
    const proposal: IProposal = {
        ...baseOf(deviceId, objects, options),
        key,
        name,
        room: roomOf(options, ids, deviceId),
        category: groups[0].category,
        status: "ok",
        notes: uniq(notes),
        missing,
        services,
        detectedTypes: uniq(groups.flatMap(g => g.types)),
        stateIds: [],
        defaultChecked: false,
    };
    const availability = availabilityOf(deviceId, objects);
    if (availability) {
        proposal.availability = availability;
    }
    if (relay) {
        proposal.socketKind = options.socketKind ?? "Switch";
        if (relay.outletInUse) {
            proposal.outletInUse = relay.outletInUse;
        }
    }
    return finalize(proposal);
}

/** Builds a suggestion for one part of a Shelly device, for example one of its relays. */
export function partProposal(
    part: IShellyPart,
    deviceId: string,
    objects: TObjectMap,
    options: IProposeOptions,
    main: boolean,
    name: string,
): IProposal {
    const own = { ...options, socketKind: options.socketKind ?? part.socketKind };
    const groups = new Map<string, IGroup>();
    for (const control of part.controls) {
        const built = buildControl(control, objects, own);
        if (built) {
            addControl(groups, deviceId, control, built, own);
        }
    }
    const list = [...groups.values()];
    const key = main ? `${deviceId}|main` : `${part.anchorId}|${list[0].service}`;
    return toProposal(list, objects, own, key, name, part.notes);
}

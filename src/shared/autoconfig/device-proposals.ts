// The proposals of one ioBroker device: its main one, what stays separate, and the parts read from its structure.
import { freeName, nameOf, sanitizeDeviceName } from "./helpers";
import { partProposal, toProposal, unsupportedProposal } from "./proposal-build";
import type { IGroup } from "./propose-groups";
import type { IShellyDevice } from "./vendors/shelly";
import type { IProposal, IProposeOptions, TObjectMap } from "./types";

const ACTUATORS = new Set(["Switch", "Outlet", "Lightbulb", "WindowCovering", "Thermostat", "LockMechanism"]);

type TFreeName = (wanted: string) => string;

// names of one device stay unique
function uniqueNames(): TFreeName {
    const taken = new Set<string>();
    return wanted => {
        const name = freeName(wanted, taken);
        taken.add(name);
        return name;
    };
}

/** All suggestions for one ioBroker device. Parts that work on their own, such as two relays, become separate ones. */
export function proposalsOfDevice(
    deviceId: string,
    mine: IGroup[],
    unsupported: Set<string> | undefined,
    device: IShellyDevice | undefined,
    objects: TObjectMap,
    options: IProposeOptions,
): IProposal[] {
    const free = uniqueNames();
    const ofParts = (extra: boolean): IProposal[] =>
        (device?.parts ?? [])
            .filter(part => part.extra === extra)
            .map((part, index) =>
                partProposal(
                    part,
                    deviceId,
                    objects,
                    options,
                    !!device?.known && !extra && index === 0,
                    free(part.name),
                ),
            );
    const proposals = ofParts(false);
    if (mine.length === 0) {
        for (const type of unsupported ?? []) {
            proposals.push(
                unsupportedProposal(
                    deviceId,
                    objects,
                    options,
                    `${deviceId}|unsupported:${type}`,
                    [`unsupported-type:${type}`],
                    [type],
                ),
            );
        }
    } else {
        proposals.push(...detectedProposals(deviceId, mine, objects, options, free));
    }
    proposals.push(...ofParts(true));
    if (device?.known && device.parts.length === 0) {
        proposals.push(
            unsupportedProposal(
                deviceId,
                objects,
                options,
                `${deviceId}|unsupported`,
                device.reason ? [device.reason] : [],
                [],
            ),
        );
    }
    return proposals;
}

// the main proposal of the detected groups, then one for every group that stays separate
function detectedProposals(
    deviceId: string,
    mine: IGroup[],
    objects: TObjectMap,
    options: IProposeOptions,
    free: TFreeName,
): IProposal[] {
    const proposals: IProposal[] = [];
    const deviceName = sanitizeDeviceName(nameOf(objects, deviceId));
    const hasCover = mine.some(g => g.service === "WindowCovering");
    const hasActuator = mine.some(g => ACTUATORS.has(g.service) && !(g.relay && hasCover));
    const secondary = (g: IGroup): string | undefined =>
        g.relay && hasCover ? "relay-in-cover-device" : g.sensor && hasActuator ? "internal-sensor" : undefined;
    const primary = mine.filter(g => !secondary(g));
    if (primary.length > 0) {
        proposals.push(toProposal(primary, objects, options, `${deviceId}|main`, free(deviceName)));
    }
    for (const g of mine) {
        const why = secondary(g);
        if (why) {
            const label = sanitizeDeviceName(nameOf(objects, g.channelId));
            proposals.push(
                toProposal(
                    [g],
                    objects,
                    options,
                    `${g.channelId}|${g.service}`,
                    free(label === deviceName ? deviceName : `${deviceName} ${label}`),
                    [why],
                ),
            );
        }
    }
    return proposals;
}

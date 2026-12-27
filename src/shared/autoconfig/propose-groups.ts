// Which detector controls belong together: one group per device, channel and HAP service.
import { buildControl } from "./rules";
import { idsOf, isSettingState, parentId, uniq } from "./helpers";
import { detectorObjects, type shellyDevices } from "./vendors/shelly";
import type { IBuildResult, ICharacteristic, IDetectedControl, IProposeOptions, TObjectMap } from "./types";

// detector states that are only device health/diagnostics: a control made of nothing else is noise, not a device type
const DIAGNOSTIC_STATES = new Set(["VOLTAGE", "UNREACH", "LOWBAT", "RSSI", "MAINTAIN", "ERROR", "UNREACH_STICKY"]);

// `electricity` over the battery voltage alone (HmIP-WRC2, HmIP-SWDM: OPERATING_VOLTAGE) is no power meter
function isDiagnosticOnly(control: IDetectedControl): boolean {
    return control.type === "electricity" && control.states.every(s => !s.id || DIAGNOSTIC_STATES.has(s.name));
}

/** Finds the device a state belongs to. */
export function deviceIdOf(stateId: string, objects: TObjectMap): string {
    const chain: string[] = [];
    for (let p = parentId(stateId); p !== ""; p = parentId(p)) {
        chain.push(p);
    }
    const device = chain.find(id => objects[id]?.type === "device");
    if (device) {
        return device;
    }
    const channel = chain.find(id => objects[id]?.type === "channel");
    if (channel) {
        const above = parentId(channel);
        return above !== "" && objects[above] ? above : channel;
    }
    return chain[0] ?? stateId;
}

function anchorOf(control: IDetectedControl): string | undefined {
    const withId = control.states.filter(s => typeof s.id === "string" && s.id !== "");
    return (withId.find(s => s.name === "SET") ?? withId.find(s => s.name === "ACTUAL") ?? withId[0])?.id;
}

export interface IGroup {
    deviceId: string;
    channelId: string;
    service: string;
    category: number;
    required: string[];
    sensor: boolean;
    relay: boolean;
    characteristics: ICharacteristic[];
    extra: NonNullable<IBuildResult["extraServices"]>;
    notes: string[];
    types: string[];
    unresolved: string[];
    outletInUse?: ICharacteristic;
}

/** Adds a detected function to its device. If the same channel already has this service, both are combined. */
export function addControl(
    groups: Map<string, IGroup>,
    deviceId: string,
    control: IDetectedControl,
    built: NonNullable<ReturnType<typeof buildControl>>,
    options: IProposeOptions,
): void {
    const anchor = anchorOf(control) ?? "";
    const { rule, result } = built;
    const resolved = rule.resolve ? rule.resolve(options) : { service: rule.service, category: rule.category };
    const channelId = parentId(anchor);
    const key = `${deviceId}|${channelId}|${resolved.service}`;
    const unresolved = control.states.filter(s => !s.id).map(s => s.name);
    const existing = groups.get(key);
    if (!existing) {
        groups.set(key, {
            deviceId,
            channelId,
            service: resolved.service,
            category: resolved.category,
            required: rule.required,
            sensor: !!rule.sensorAddons,
            relay: control.type === "socket",
            characteristics: [...result.characteristics],
            extra: [...(result.extraServices ?? [])],
            notes: [...result.notes],
            types: [control.type],
            unresolved,
            outletInUse: result.outletInUse,
        });
        return;
    }
    // merge-by-service: the first control wins per characteristic
    for (const c of result.characteristics) {
        if (!existing.characteristics.some(e => e.name === c.name)) {
            existing.characteristics.push(c);
        }
    }
    existing.extra.push(...(result.extraServices ?? []).filter(x => !existing.extra.some(e => e.type === x.type)));
    existing.notes = uniq([...existing.notes, ...result.notes]);
    existing.types = uniq([...existing.types, control.type]);
    existing.unresolved = existing.unresolved.filter(n => unresolved.includes(n));
    existing.outletInUse ??= result.outletInUse;
}

// safety net (any adapter): a setting is never a target temperature, even if the detector saw it
function targetsSetting(result: IBuildResult): boolean {
    return result.characteristics.some(c => c.name === "TargetTemperature" && idsOf(c).some(isSettingState));
}

export interface ICollectedGroups {
    groups: Map<string, IGroup>;

    /** deviceId -> detector types without rule */
    unsupported: Map<string, Set<string>>;

    /** the Shelly devices first, then in the order of their controls */
    deviceOrder: string[];
}

/** Sorts everything the detector found by device, and leaves out diagnostic values and settings. */
export function collectGroups(
    controls: Array<IDetectedControl | null | undefined>,
    objects: TObjectMap,
    options: IProposeOptions,
    shelly: ReturnType<typeof shellyDevices>,
): ICollectedGroups {
    const groups = new Map<string, IGroup>();
    const unsupported = new Map<string, Set<string>>(); // deviceId -> detector types without rule
    const visible = detectorObjects(objects);
    const deviceOrder: string[] = [...shelly.keys()];
    const touch = (deviceId: string): void => {
        if (!deviceOrder.includes(deviceId)) {
            deviceOrder.push(deviceId);
        }
    };

    for (const control of controls) {
        if (!control || !Array.isArray(control.states)) {
            continue;
        }
        if (isDiagnosticOnly(control)) {
            continue;
        }
        const anchor = anchorOf(control);
        // a state the Shelly structure replaces or hides
        if (!anchor || (objects[anchor] && !visible[anchor])) {
            continue;
        }
        const deviceId = deviceIdOf(anchor, objects);
        touch(deviceId);
        const built = buildControl(control, objects, options);
        if (!built) {
            const types = unsupported.get(deviceId) ?? new Set<string>();
            types.add(control.type);
            unsupported.set(deviceId, types);
        } else if (!targetsSetting(built.result)) {
            addControl(groups, deviceId, control, built, options);
        }
    }
    return { groups, unsupported, deviceOrder };
}

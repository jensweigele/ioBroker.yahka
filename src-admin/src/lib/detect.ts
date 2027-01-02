// Detection runner of the "New device" modal.
//
// Reads the object tree of ONE picked state, channel or device through the admin socket and runs the type detector
// and the shared mapping on it. READ-ONLY: it only calls `getObject`, `getObjectViewSystem` (prefix views) and, for the
// few states the mapping asks for (`shellyValueIds`, `identityValueIds`), `getState`; it never calls `getObjects` (all objects) and never
// writes objects or states.
//
// The detector (@iobroker/type-detector) is imported here and only here, lazily (own chunk): the pure mapping module
// src/shared/autoconfig must stay free of it (guard rail in eslint.config.mjs).
import {
    ruleFor,
    detectorObjects,
    identityValueIds,
    propose,
    shellyValueIds,
    type IDetectedControl,
    type IObjectInfo,
    type IProposal,
    type IProposeOptions,
    type TObjectMap,
} from "@yahka/autoconfig";

/** What the detection needs from the connection to ioBroker. It only reads. */
export interface IDetectSocket {
    getObject(id: string): Promise<IObjectInfo | null | undefined>;
    getObjectViewSystem(
        type: "device" | "channel" | "state",
        start?: string,
        end?: string,
    ): Promise<Record<string, IObjectInfo> | null | undefined>;

    /** optional: without it (or when a read fails) the value counts as unknown */
    getState?(id: string): Promise<{ val?: unknown } | null | undefined>;
}

/** How long the detection waits for state values. It goes on without the missing ones. */
export const VALUE_TIMEOUT_MS = 3000;

/** Sorts after every usual character of an id. As the end of a database query it means "everything below this id". */
const END_CHAR = "香";

export type TDetectProblem = "no-object" | "unsupported-object-type" | "detector-failed";

export interface IDetection {
    /** the picked id */
    pickedId: string;

    /** the object that was searched: the device or channel of the picked state, else the picked object */
    scopeId: string;
    controls: IDetectedControl[];
    proposals: IProposal[];

    /** types the detector found, but yahka has no suggestion for */
    unsupportedTypes: string[];

    /** the loaded objects (for names and labels of the preview) */
    objects: TObjectMap;

    /** the state values the mapping asked for (id -> value) */
    values?: Record<string, unknown>;
    problem?: TDetectProblem;
}

const parentOf = (id: string): string => id.slice(0, Math.max(0, id.lastIndexOf(".")));

/** The channel, device and folders above a state, to find out which device the user picked. */
export function ancestorsOf(id: string): string[] {
    const result: string[] = [];
    for (let p = parentOf(id); p.split(".").length >= 3; p = parentOf(p)) {
        result.push(p);
    }
    return result;
}

const empty = (pickedId: string, problem: TDetectProblem, objects: TObjectMap = {}): IDetection => ({
    pickedId,
    scopeId: pickedId,
    controls: [],
    proposals: [],
    unsupportedTypes: [],
    objects,
    problem,
});

/**
 * Loads only the ioBroker objects around the picked one, because loading all would take too long in big installations.
 */
export async function loadObjects(
    socket: IDetectSocket,
    pickedId: string,
): Promise<{ objects: TObjectMap; scopeId: string; picked?: IObjectInfo | null }> {
    const objects: TObjectMap = {};
    const ancestorIds = ancestorsOf(pickedId);
    const [picked, ...above] = await Promise.all([
        socket.getObject(pickedId),
        ...ancestorIds.map(id => socket.getObject(id)),
    ]);
    if (picked) {
        objects[pickedId] = picked;
    }
    ancestorIds.forEach((id, index) => {
        if (above[index]) {
            objects[id] = above[index];
        }
    });
    if (!picked) {
        return { objects, scopeId: pickedId, picked };
    }
    const deviceAbove = ancestorIds.find(id => objects[id]?.type === "device");
    const channelAbove = ancestorIds.find(id => objects[id]?.type === "channel");
    const scopeId =
        picked.type === "device"
            ? pickedId
            : (deviceAbove ?? (picked.type === "channel" ? pickedId : (channelAbove ?? pickedId)));
    const start = `${scopeId}.`;
    const end = `${scopeId}.${END_CHAR}`;
    const views = await Promise.all(
        (["device", "channel", "state"] as const).map(type => socket.getObjectViewSystem(type, start, end)),
    );
    Object.assign(objects, ...views);
    return { objects, scopeId, picked };
}

/** Lets ioBroker's type detector find out what the picked object is. */
export async function runDetector(objects: TObjectMap, id: string, detectParent = true): Promise<IDetectedControl[]> {
    const { default: ChannelDetector } = await import("@iobroker/type-detector");
    const sorted = Object.keys(objects).sort();
    const controls = new ChannelDetector().detect({
        objects: objects as never,
        id,
        _keysOptional: sorted,
        _keysOptionalSorted: true,
        ignoreCache: true,
        excludedTypes: ["info" as never],
        ignoreIndicators: ["UNREACH_STICKY"],
        // below a device the parent lookup would climb to the channel itself and then see no states
        detectParent,
    });
    return JSON.parse(JSON.stringify(controls ?? [])) as IDetectedControl[];
}

/** Reads the current values of states. Leaves out what cannot be read in time. */
async function readValues(socket: IDetectSocket, ids: string[]): Promise<Record<string, unknown>> {
    const values: Record<string, unknown> = {};
    if (!socket.getState || ids.length === 0) {
        return values;
    }
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<void>(resolve => {
        timer = setTimeout(resolve, VALUE_TIMEOUT_MS);
    });
    const reads = ids.map(async id => {
        try {
            const state = await socket.getState?.(id);
            if (state) {
                values[id] = state.val;
            }
        } catch {
            // unknown
        }
    });
    await Promise.race([Promise.all(reads), timeout]);
    clearTimeout(timer);
    return { ...values };
}

/** Picks the suggestion to show first: the one with the state the user picked. */
export function preselect(proposals: readonly IProposal[], pickedId: string): number {
    const byState = proposals.findIndex(p => p.services.length > 0 && p.stateIds.includes(pickedId));
    if (byState >= 0) {
        return byState;
    }
    const checked = proposals.findIndex(p => p.defaultChecked);
    if (checked >= 0) {
        return checked;
    }
    return Math.max(
        0,
        proposals.findIndex(p => p.services.length > 0),
    );
}

/** Finds HomeKit devices for the object the user picked. Never throws; a failure is returned as `problem`. */
export async function detectFromPick(
    socket: IDetectSocket,
    pickedId: string,
    options: IProposeOptions = {},
): Promise<IDetection> {
    try {
        const { objects, scopeId, picked } = await loadObjects(socket, pickedId);
        if (!picked) {
            return empty(pickedId, "no-object", objects);
        }
        if (picked.type !== "state" && picked.type !== "channel" && picked.type !== "device") {
            return empty(pickedId, "unsupported-object-type", objects);
        }
        const values = await readValues(socket, [...shellyValueIds(objects), ...identityValueIds(objects)]);
        const controls = await runDetector(detectorObjects(objects), scopeId, objects[scopeId]?.type === "device");
        const proposals = propose(controls, objects, { ...options, values });
        const unsupportedTypes = [
            ...new Set(controls.filter(c => c && Array.isArray(c.states) && !ruleFor(c.type)).map(c => c.type)),
        ];
        return { pickedId, scopeId, controls, proposals, unsupportedTypes, objects, values };
    } catch {
        return empty(pickedId, "detector-failed");
    }
}

// The one new item of the New device modal, appended to the list: a camera, the detected device or an empty one.
import {
    applyProposals,
    createEmptyDevice,
    createRandomSeed,
    deviceIdentity,
    isComplete,
    seedsOf,
    type IDeviceIdentity,
    type IProposal,
} from "@yahka/autoconfig";
import type { IDetection } from "../../lib/detect";
import { browserRandomBytes, CAMERA_SEED_PREFIX } from "../../lib/identity";
import { hasObject } from "./newDeviceValues";

type Node = Record<string, any>;

export interface ICreatedItem {
    items: Node[];
    created: Node;
}

export function newCamera(items: readonly Node[], base: Node, name: string, room: string): ICreatedItem {
    const hapUuidSeed = createRandomSeed(CAMERA_SEED_PREFIX, browserRandomBytes, seedsOf(items));
    const camera = { ...base, name, hapUuidSeed, ...(room !== "" ? { groupString: room } : {}) };
    return { items: [...items, camera], created: camera };
}

/** what an empty device takes over from the picked object */
function identityOf(detection: IDetection | undefined): IDeviceIdentity | undefined {
    return hasObject(detection) ? deviceIdentity(detection.scopeId, detection.objects, detection.values) : undefined;
}

/**
 * Creates the device: the suggested one when it is complete, otherwise an empty one. Undefined when the bridge has no
 * identifier.
 */
export function newDevice(
    data: Node,
    name: string,
    room: string,
    proposal: IProposal | undefined,
    detection: IDetection | undefined,
): ICreatedItem | undefined {
    const result =
        proposal && isComplete(proposal)
            ? applyProposals(data, [{ ...proposal, name, room }], { random: browserRandomBytes })
            : createEmptyDevice(data, name, room, {
                  random: browserRandomBytes,
                  identity: identityOf(detection),
              });
    if (result.ok === false) {
        return undefined;
    }
    return { items: result.native.bridge?.devices ?? [], created: result.added[0] };
}

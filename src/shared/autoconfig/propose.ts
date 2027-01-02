// PROPOSE API (pure, no I/O; for the wizard in src-admin):
//
//   propose(controls, objects, options?) -> IProposal[]
//     controls: the detector results (`ChannelDetector.detect()`), flattened over all scanned devices; `null` results
//               are the caller's to skip. `objects`: id -> ioBroker object for the states, their channels and devices
//               (`common.min/max/step/unit/states/name`; rooms are passed through `options.rooms`).
//     One proposal per ioBroker device (controls of one device are merged by HAP service), plus one separate,
//     unchecked proposal for relays inside a cover device (`relay-in-cover-device`) and for device-internal sensors
//     (`internal-sensor`). Types without a rule give `status: 'unsupported'`.
//     Shelly devices with a known layout are read from the object structure instead (vendors/shelly.ts): one proposal
//     per relay and cover, `controls` of their states are ignored. `options.values` holds the values it needs.
//   detectorObjects(objects) -> the objects to run the detector on       shellyValueIds(objects) -> the states to read
//     status `ok`: complete. `partial`: a required characteristic is missing (`missing`) or a note in PARTIAL_NOTES
//     (e.g. `mode-not-switchable`). `defaultChecked` is the wizard's default checkbox.
//   setSocketKind(proposal, 'Switch' | 'Outlet' | 'Lightbulb') -> IProposal   relay service and category (8 / 7 / 5)
//   pickState(proposal, serviceIndex, characteristic, stateId) -> IProposal    manual pick for a missing characteristic
//   removeService(proposal, serviceIndex) -> IProposal                         drop an incomplete service
//   isComplete(proposal) -> boolean                                            can be confirmed (see apply.ts)
//   deviceIdOf(stateId, objects) -> string
//   sanitizeDeviceName(name) -> string                                         HAP-valid default names
//
// All functions return new objects; inputs are never mutated.
import { nameOf, sanitizeDeviceName } from "./helpers";
import { proposalsOfDevice } from "./device-proposals";
import { collectGroups } from "./propose-groups";
import { shellyDevices } from "./vendors/shelly";
import type { IDetectedControl, IProposal, IProposeOptions, TObjectMap } from "./types";

export { nameOf, sanitizeDeviceName };
export { deviceIdOf } from "./propose-groups";
export { isComplete, pickState, removeService, setSocketKind } from "./proposal-edits";

/** Suggests complete HomeKit devices for the ioBroker object the user picked in "New device". */
export function propose(
    controls: Array<IDetectedControl | null | undefined>,
    objects: TObjectMap,
    options: IProposeOptions = {},
): IProposal[] {
    const shelly = shellyDevices(objects, options.values);
    const { groups, unsupported, deviceOrder } = collectGroups(controls, objects, options, shelly);
    return deviceOrder.flatMap(deviceId =>
        proposalsOfDevice(
            deviceId,
            [...groups.values()].filter(g => g.deviceId === deviceId),
            unsupported.get(deviceId),
            shelly.get(deviceId),
            objects,
            options,
        ),
    );
}

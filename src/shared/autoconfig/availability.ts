// The availability state of a detected device (`availableState`: true means reachable). Only states that exist among the
// loaded objects are used. Battery-powered devices sleep and get none.
import type { IProposalAvailability, TObjectMap } from "./types";

const REACHABLE_ROLE = /^indicator(\.maintenance)?\.reachable$/;

const depth = (id: string): number => id.split(".").length;

const BATTERY_ROLES = new Set([
    "value.battery",
    "indicator.lowbat",
    "indicator.maintenance.lowbat",
    "indicator.battery",
    "indicator.maintenance.battery",
]);
const BATTERY_NAMES = new Set(["LOW_BAT", "LOWBAT", "battery", "BatteryPercent", "BatteryVoltage"]);
const SHELLY_BATTERY_CHANNEL = /^DevicePower\d+$/;

// any state below the device counts, also in channels that detection does not use
function isBatteryPowered(deviceId: string, objects: TObjectMap): boolean {
    const shelly = deviceId.startsWith("shelly.");
    return Object.keys(objects).some(id => {
        if (!id.startsWith(`${deviceId}.`) || objects[id]?.type !== "state") {
            return false;
        }
        const path = id.slice(deviceId.length + 1).split(".");
        const name = path[path.length - 1];
        return (
            BATTERY_ROLES.has(String(objects[id].common?.role)) ||
            BATTERY_NAMES.has(name) ||
            (shelly && path.slice(0, -1).some(segment => SHELLY_BATTERY_CHANNEL.test(segment)))
        );
    });
}

/** Finds the state that tells whether a device can be reached. If two fit equally well, none is suggested. */
export function availabilityOf(deviceId: string, objects: TObjectMap): IProposalAvailability | undefined {
    const isState = (id: string): boolean => objects[id]?.type === "state";
    if (isBatteryPowered(deviceId, objects)) {
        return undefined;
    }
    if (deviceId.startsWith("hm-rpc.")) {
        const unreach = `${deviceId}.0.UNREACH`;
        if (isState(unreach)) {
            return { state: unreach, conversion: "invert" };
        }
    }
    if (deviceId.startsWith("shelly.") && isState(`${deviceId}.online`)) {
        return { state: `${deviceId}.online` };
    }
    // without a device object the "device" may be a folder shared by unrelated things
    if (objects[deviceId]?.type !== "device") {
        return undefined;
    }
    const [first, second] = Object.keys(objects)
        .filter(id => id.startsWith(`${deviceId}.`) && isState(id))
        .filter(id => REACHABLE_ROLE.test(String(objects[id].common?.role)))
        .sort((x, y) => depth(x) - depth(y));
    return first && (!second || depth(second) > depth(first)) ? { state: first } : undefined;
}

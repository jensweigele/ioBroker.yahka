import { createIssue, isObject, type IValidationIssue } from "./validation-issue";

/** HomeKit's limit of bridged accessories per bridge (hap-nodejs MAX_ACCESSORIES). */
export const MAX_BRIDGED_DEVICES = 149;

/** Warns when the bridge has more devices than HomeKit allows; the ones past the limit are missing in the Home app. */
export function checkDeviceCount(devices: any[]): IValidationIssue[] {
    const count = devices.filter(d => isObject(d) && d.enabled !== false && !d.publishAsOwnDevice).length;
    const over = count - MAX_BRIDGED_DEVICES;
    if (over <= 0) {
        return [];
    }
    const message = `${count} devices are enabled on the bridge, but HomeKit only takes ${MAX_BRIDGED_DEVICES}: the last ${over} are left out. Publish some of them as own devices.`;
    return [
        createIssue("too-many-devices", "warn", "bridge.devices", message, { count, max: MAX_BRIDGED_DEVICES, over }),
    ];
}

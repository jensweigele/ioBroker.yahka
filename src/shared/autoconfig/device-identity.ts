// Manufacturer, model, serial number and firmware of a new device, taken from its ioBroker objects.
import { lastSegment, nameOf } from "./helpers";
import type { IDeviceIdentity, TObjectMap } from "./types";

const SHELLY_STATES = ["class", "model", "type", "version", "versionShort"];

const isShellyDevice = (id: string, objects: TObjectMap): boolean =>
    id.startsWith("shelly.") && objects[id]?.type === "device";

/** The Shelly states to read before `deviceIdentity` can fill in model and firmware. */
export function identityValueIds(objects: TObjectMap): string[] {
    return Object.keys(objects)
        .filter(id => isShellyDevice(id, objects))
        .flatMap(id => SHELLY_STATES.map(state => `${id}.${state}`))
        .filter(id => objects[id]?.type === "state");
}

const textOf = (value: unknown): string => (typeof value === "string" ? value.trim() : "");

/**
 * Finds the firmware version of a Shelly in the form HomeKit accepts (`x.y.z`). Some devices only have it inside a
 * longer text such as "20230913-112003/v1.14.0-gcb84623".
 */
function shellyFirmware(versionShort: string, version: string): string {
    const number = /^v?(\d+\.\d+\.\d+)(?![\d.])/;
    return (number.exec(versionShort) ?? number.exec(version.slice(version.lastIndexOf("/") + 1)))?.[1] ?? "";
}

/**
 * Finds model, serial number and firmware of a Shelly. The serial number comes from its id (`<type>#<serial>#<protocol
 * version>`), the rest from its states if they are known.
 */
function shellyIdentity(deviceId: string, objects: TObjectMap, values: Record<string, unknown>): IDeviceIdentity {
    const valueOf = (state: string): string => textOf(values[`${deviceId}.${state}`]);
    const id = lastSegment(deviceId);
    const [type, serial] = id.split("#");
    // the type is only the class for Gen2 and newer; Gen1 has "SHSW-1" there
    const deviceClass = valueOf("class") || (type.startsWith("shelly") ? type : "");
    return {
        manufacturer: "Shelly",
        model: valueOf("model") || valueOf("type") || (serial ? type : nameOf(objects, deviceId)),
        serial: serial && deviceClass ? `${deviceClass}-${serial}` : id,
        firmware: shellyFirmware(valueOf("versionShort"), valueOf("version")),
    };
}

/** Finds manufacturer, model, serial number and firmware of a device, so that the user does not have to type them. */
export function deviceIdentity(
    deviceId: string,
    objects: TObjectMap,
    values: Record<string, unknown> = {},
): IDeviceIdentity {
    if (isShellyDevice(deviceId, objects)) {
        return shellyIdentity(deviceId, objects, values);
    }
    if (deviceId.startsWith("hm-rpc.") && objects[deviceId]?.type === "device") {
        const type = textOf(objects[deviceId].native?.TYPE);
        return {
            manufacturer: "eQ-3",
            model: /^hmip/i.test(type) ? "HomeMatic IP" : "HomeMatic",
            serial: lastSegment(deviceId),
            firmware: "",
        };
    }
    return {
        manufacturer: deviceId.split(".")[0] ?? "",
        model: nameOf(objects, deviceId),
        serial: deviceId,
        firmware: "",
    };
}

import * as assert from "node:assert/strict";
import { deviceIdentity, identityValueIds, type TObjectMap } from ".";

const objectsOf = (
    id: string,
    name: string,
    native: Record<string, unknown> = {},
    states: string[] = [],
): TObjectMap => ({
    [id]: { type: "device", common: { name }, native },
    ...Object.fromEntries(states.map(state => [`${id}.${state}`, { type: "state", common: {} }])),
});

function shelly(id: string, states: Record<string, unknown>) {
    const values = Object.fromEntries(Object.entries(states).map(([state, value]) => [`${id}.${state}`, value]));
    return deviceIdentity(id, objectsOf(id, "Lamp"), values);
}

describe("autoconfig: manufacturer, model, serial number and firmware of a new device", () => {
    it("Homematic: the last part of the id is the serial number", () => {
        const group = objectsOf("hm-rpc.1.INT0000001", "Heating", { TYPE: "HmIP-HEATING" });
        assert.deepEqual(deviceIdentity("hm-rpc.1.INT0000001", group), {
            manufacturer: "eQ-3",
            model: "HomeMatic IP",
            serial: "INT0000001",
            firmware: "",
        });
        const classic = objectsOf("hm-rpc.0.NEQ0000001", "Thermostat", { TYPE: "HM-CC-RT-DN" });
        assert.equal(deviceIdentity("hm-rpc.0.NEQ0000001", classic).model, "HomeMatic");
    });

    it("Shelly Gen2 and newer: model number, own id and short version", () => {
        assert.deepEqual(
            shelly("shelly.1.shellypro1pm#0000000000a1#1", {
                class: "shellypro1pm",
                type: "shellypro1pm",
                model: "SPSW-201PE16EU",
                version: "20261109-150420/2.2.0-g7968dca",
                versionShort: "2.2.0",
            }),
            { manufacturer: "Shelly", model: "SPSW-201PE16EU", serial: "shellypro1pm-0000000000a1", firmware: "2.2.0" },
        );
    });

    it("Shelly Gen1: no model, the short version is empty", () => {
        assert.deepEqual(
            shelly("shelly.0.SHSW-25#0000A1#1", {
                class: "shellyswitch25",
                type: "SHSW-25",
                version: "20230913-112234/v1.14.0-gcb84623",
                versionShort: null,
            }),
            { manufacturer: "Shelly", model: "SHSW-25", serial: "shellyswitch25-0000A1", firmware: "1.14.0" },
        );
    });

    it("Shelly: the firmware is x.y.z or empty", () => {
        const firmware = (versionShort: unknown, version: unknown): string =>
            shelly("shelly.0.shellyplugmg3#0000000000a1#1", { versionShort, version }).firmware;
        assert.equal(firmware(null, "20251209-070625/geeb7eab"), "");
        assert.equal(firmware("1.5.0-beta1", null), "1.5.0");
        assert.equal(firmware(undefined, undefined), "");
    });

    it("Shelly: values that could not be read", () => {
        assert.deepEqual(shelly("shelly.0.shellyplus1#0000000000a1#1", {}), {
            manufacturer: "Shelly",
            model: "shellyplus1",
            serial: "shellyplus1-0000000000a1",
            firmware: "",
        });
        assert.equal(shelly("shelly.0.SHSW-1#0000A1#1", {}).serial, "SHSW-1#0000A1#1");
        assert.deepEqual(shelly("shelly.0.ble.00:00:00:00:00:a1", {}), {
            manufacturer: "Shelly",
            model: "Lamp",
            serial: "00:00:00:00:00:a1",
            firmware: "",
        });
    });

    it("other adapters keep the adapter name, the object name and the id", () => {
        assert.deepEqual(deviceIdentity("zz.0.Gadget", objectsOf("zz.0.Gadget", "Gadget")), {
            manufacturer: "zz",
            model: "Gadget",
            serial: "zz.0.Gadget",
            firmware: "",
        });
    });

    it("asks only for states of Shelly devices that exist", () => {
        const id = "shelly.0.SHSW-1#0000A1#1";
        assert.deepEqual(identityValueIds(objectsOf(id, "Lamp", {}, ["type", "version", "online"])), [
            `${id}.type`,
            `${id}.version`,
        ]);
        assert.deepEqual(identityValueIds(objectsOf("zz.0.Gadget", "Gadget", {}, ["type"])), []);
    });
});

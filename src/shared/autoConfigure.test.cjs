const assert = require("node:assert/strict");
const { describe, it } = require("mocha");
const { buildAutoConfiguration } = require("../../shared/autoConfigure");

function detectorControl(type, states) {
    return { type, states };
}

function stateObject(id, common) {
    return {
        _id: id,
        type: "state",
        common: { name: id, ...common },
        native: {},
    };
}

describe("auto device configuration", () => {
    it("binds an outlet to separate readable and writable states", () => {
        const objects = {
            "test.plug.ACTUAL": stateObject("test.plug.ACTUAL", { type: "boolean", read: true, write: false }),
            "test.plug.SET": stateObject("test.plug.SET", { type: "boolean", read: true, write: true }),
        };
        const control = detectorControl("socket", [
            { name: "ACTUAL", id: "test.plug.ACTUAL", write: false },
            { name: "SET", id: "test.plug.SET", write: true },
        ]);

        const result = buildAutoConfiguration([control], objects);

        assert.equal(result.services.length, 1);
        assert.equal(result.services[0].type, "Outlet");
        assert.equal(result.services[0].characteristics[0].inOutFunction, "ioBroker.MultiState");
        assert.deepEqual(result.services[0].characteristics[0].inOutParameters, {
            readState: "test.plug.ACTUAL",
            writeState: "test.plug.SET",
        });
    });

    it("creates a read-only temperature sensor characteristic", () => {
        const objects = {
            "test.sensor.temperature": stateObject("test.sensor.temperature", {
                type: "number",
                read: true,
                write: false,
            }),
        };
        const control = detectorControl("temperature", [
            { name: "ACTUAL", id: "test.sensor.temperature", write: false },
        ]);

        const result = buildAutoConfiguration([control], objects);

        assert.equal(result.services[0].type, "TemperatureSensor");
        assert.equal(result.services[0].characteristics[0].name, "CurrentTemperature");
        assert.equal(result.services[0].characteristics[0].inOutFunction, "ioBroker.State");
        assert.equal(result.services[0].characteristics[0].inOutParameters, "test.sensor.temperature");
    });

    it("uses a readable required SET state when no separate actual state exists", () => {
        const objects = {
            "test.light.SET": stateObject("test.light.SET", { type: "boolean", read: true, write: true }),
        };
        const control = detectorControl("light", [{ name: "SET", id: "test.light.SET", write: true }]);

        const result = buildAutoConfiguration([control], objects);

        assert.equal(result.services[0].type, "Lightbulb");
        assert.equal(result.services[0].characteristics[0].inOutFunction, "ioBroker.State");
        assert.equal(result.services[0].characteristics[0].inOutParameters, "test.light.SET");
    });

    it("scales a 0-255 dimmer range to HomeKit brightness", () => {
        const objects = {
            "test.dimmer.level": stateObject("test.dimmer.level", { type: "number", min: 0, max: 255, read: true, write: true }),
            "test.dimmer.on": stateObject("test.dimmer.on", { type: "boolean", read: true, write: true }),
        };
        const control = detectorControl("dimmer", [
            { name: "SET", id: "test.dimmer.level", write: true },
            { name: "ON_SET", id: "test.dimmer.on", write: true },
        ]);

        const result = buildAutoConfiguration([control], objects);
        const brightness = result.services[0].characteristics.find(characteristic => characteristic.name === "Brightness");

        assert.equal(brightness.conversionFunction, "scaleInt");
        assert.deepEqual(brightness.conversionParameters, {
            "homekit.min": 0,
            "homekit.max": 100,
            "iobroker.min": 0,
            "iobroker.max": 255,
        });
    });

    it("uses Yahka's dimmer controls when the detected dimmer has no separate power state", () => {
        const objects = {
            "test.dimmer.level": stateObject("test.dimmer.level", {
                type: "number",
                min: 0,
                max: 255,
                read: true,
                write: true,
            }),
        };
        const control = detectorControl("dimmer", [{ name: "SET", id: "test.dimmer.level", write: true }]);

        const result = buildAutoConfiguration([control], objects);

        assert.equal(result.services.length, 1);
        assert.equal(result.services[0].type, "Lightbulb");
        const on = result.services[0].characteristics.find(characteristic => characteristic.name === "On");
        const brightness = result.services[0].characteristics.find(
            characteristic => characteristic.name === "Brightness",
        );
        assert.equal(on.inOutFunction, "ioBroker.homematic.Dimmer.On");
        assert.deepEqual(on.inOutParameters, {
            levelState: "test.dimmer.level",
            restoreToPreviousLevel: true,
            defaultSwitchOnLevel: 255,
        });
        assert.equal(brightness.inOutFunction, "ioBroker.homematic.Dimmer.Brightness");
        assert.deepEqual(brightness.inOutParameters, { levelState: "test.dimmer.level" });
        assert.deepEqual(brightness.conversionParameters, {
            "homekit.min": 0,
            "homekit.max": 100,
            "iobroker.min": 0,
            "iobroker.max": 255,
        });
    });

    it("maps an rgbSingle HTML color state to HomeKit hue, saturation and brightness", () => {
        const objects = {
            "test.rgb.color": stateObject("test.rgb.color", { type: "string", read: true, write: true }),
            "test.rgb.on": stateObject("test.rgb.on", { type: "boolean", read: true, write: true }),
        };
        const control = detectorControl("rgbSingle", [
            { name: "RGB", id: "test.rgb.color", write: true },
            { name: "ON", id: "test.rgb.on", write: true },
        ]);

        const result = buildAutoConfiguration([control], objects);

        assert.equal(result.services.length, 1);
        const characteristics = result.services[0].characteristics;
        assert.equal(characteristics.find(characteristic => characteristic.name === "On").inOutParameters, "test.rgb.on");
        for (const [name, conversion] of [
            ["Hue", "rgbHexToHomeKitHue"],
            ["Saturation", "rgbHexToHomeKitSaturation"],
            ["Brightness", "rgbHexToHomeKitBrightness"],
        ]) {
            const characteristic = characteristics.find(candidate => candidate.name === name);
            assert.equal(characteristic.inOutFunction, "ioBroker.State");
            assert.equal(characteristic.inOutParameters, "test.rgb.color");
            assert.equal(characteristic.conversionFunction, conversion);
            assert.equal(characteristic.conversionParameters, undefined);
        }
    });

    it("keeps a separate detected dimmer as the HomeKit brightness source for rgbSingle", () => {
        const objects = {
            "test.rgb.color": stateObject("test.rgb.color", { type: "string", read: true, write: true }),
            "test.rgb.on": stateObject("test.rgb.on", { type: "boolean", read: true, write: true }),
            "test.rgb.level": stateObject("test.rgb.level", { type: "number", min: 0, max: 255, read: true, write: true }),
        };
        const control = detectorControl("rgbSingle", [
            { name: "RGB", id: "test.rgb.color", write: true },
            { name: "ON", id: "test.rgb.on", write: true },
            { name: "DIMMER", id: "test.rgb.level", write: true },
        ]);

        const result = buildAutoConfiguration([control], objects);
        const characteristics = result.services[0].characteristics;
        const brightness = characteristics.find(characteristic => characteristic.name === "Brightness");

        assert.equal(brightness.inOutParameters, "test.rgb.level");
        assert.equal(brightness.conversionFunction, "scaleInt");
        assert.equal(characteristics.some(characteristic => characteristic.name === "Hue"), true);
        assert.equal(characteristics.some(characteristic => characteristic.name === "Saturation"), true);
    });

    it("maps contact labels to HomeKit contact states", () => {
        const objects = {
            "test.door.state": stateObject("test.door.state", {
                type: "boolean",
                read: true,
                write: false,
                states: { false: "closed", true: "open" },
            }),
        };
        const control = detectorControl("contact", [
            { name: "ACTUAL", id: "test.door.state", write: false },
        ]);

        const result = buildAutoConfiguration([control], objects);
        const parameters = result.services[0].characteristics[0].conversionParameters;

        assert.equal(result.services[0].type, "ContactSensor");
        assert.deepEqual(parameters.mappings, [
            { left: false, right: 0 },
            { left: true, right: 1 },
        ]);
    });

    it("does not create services for unsupported detections", () => {
        const result = buildAutoConfiguration([detectorControl("vacuumCleaner", [])], {});

        assert.equal(result.services.length, 0);
        assert.deepEqual(result.detectedTypes, ["vacuumCleaner"]);
    });
});
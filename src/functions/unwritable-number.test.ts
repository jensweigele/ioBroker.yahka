/**
 * A conversion that gives numbers must not write NaN or Infinity to ioBroker. Real conversions and in/out functions,
 * only the adapter is a fake.
 */
import assert from "node:assert/strict";
import { describe, it } from "mocha";
import { Accessory, Characteristic, HAPStatus, Service, uuid } from "@homebridge/hap-nodejs";
import { YahkaServiceInitializer } from "../homekit/service";
import { functionFactory } from "./factory";
import type { IHomeKitBridgeBindingFactory } from "../lib/interfaces";
import { createFakeLogger } from "../../test/helpers/helpers";

interface ISetup {
    characteristic?: "On" | "Brightness";
    conversion: string;
    parameters?: unknown;
    inOut?: string;
    inOutParameters?: unknown;
}

function setup({
    characteristic = "Brightness",
    conversion,
    parameters,
    inOut = "ioBroker.State",
    inOutParameters = "x.level",
}: ISetup) {
    const writes: Array<[string, unknown]> = [];
    const adapter = {
        log: { debug: () => undefined, info: () => undefined, warn: () => undefined, error: () => undefined },
        getForeignState: (_id: string, cb: (error: null, state: ioBroker.State) => void) =>
            cb(null, { val: 0 } as ioBroker.State),
        setForeignState: (id: string, value: unknown, _ack: boolean, cb: (error: null) => void) => {
            writes.push([id, value]);
            cb(null);
        },
        setTimeout: (fn: () => void) => setImmediate(fn),
    } as unknown as ioBroker.Adapter;
    const factory: IHomeKitBridgeBindingFactory = {
        CreateBinding: config => ({
            conversion: functionFactory.createConversionFunction(
                adapter,
                config.conversionFunction,
                config.conversionParameters,
            )!,
            inOut: functionFactory.createInOutFunction(adapter, config.inOutFunction, config.inOutParameters)!,
        }),
    };
    const logger = createFakeLogger();
    const accessory = new Accessory("Lamp", uuid.generate("unwritable"));
    new YahkaServiceInitializer(factory, logger).initServices(accessory, [
        {
            name: "Light",
            type: "Lightbulb",
            subType: "",
            characteristics: [
                {
                    name: characteristic,
                    enabled: true,
                    inOutFunction: inOut,
                    inOutParameters,
                    conversionFunction: conversion,
                    conversionParameters: parameters,
                },
            ],
        },
    ]);
    const target = accessory.getService(Service.Lightbulb)!.getCharacteristic(Characteristic[characteristic]);
    return { writes, logger, set: (value: number | boolean) => target.handleSetRequest(value) };
}

const refused = (promise: Promise<unknown>) =>
    assert.rejects(promise, status => status === HAPStatus.SERVICE_COMMUNICATION_FAILURE);

const script = (body: string) => ({ toHomeKit: "return value", toIOBroker: body });

describe("invalid numbers are not written to ioBroker", () => {
    it("inverse without a maximum: nothing is written, HomeKit gets an error, one warning", async () => {
        const { writes, logger, set } = setup({ conversion: "inverse" });
        await refused(set(30));
        await refused(set(40));
        assert.deepEqual(writes, []);
        assert.deepEqual(logger.messages.warn, [
            '[Lamp] [Light.Brightness] nothing was written to ioBroker: the conversion "inverse" turned the HomeKit value 30 into NaN. Please set the maximum of the conversion. (further occurrences are logged at debug level)',
        ]);
    });

    it("inverse with a maximum writes the inverted value", async () => {
        const { writes, logger, set } = setup({ conversion: "inverse", parameters: 100 });
        await set(30);
        assert.deepEqual(writes, [["x.level", 70]]);
        assert.deepEqual(logger.messages.warn, []);
    });

    it("script and passthrough results are written as before", async () => {
        for (const [body, expected] of [
            ["return undefined", undefined],
            ['return "on"', "on"],
        ] as const) {
            const { writes, logger, set } = setup({ conversion: "script", parameters: script(body) });
            await set(30);
            assert.deepEqual(writes, [["x.level", expected]], body);
            assert.deepEqual(logger.messages.warn, [], body);
        }
        const passthrough = setup({ characteristic: "On", conversion: "passthrough" });
        await passthrough.set(true);
        assert.deepEqual(passthrough.writes, [["x.level", true]]);
    });

    it("multi-state and dimmer functions write as before", async () => {
        const multi = setup({
            conversion: "script",
            parameters: script('return [value, "go"]'),
            inOut: "ioBroker.MultiState",
            inOutParameters: [{ readState: "a" }, { readState: "b" }],
        });
        await multi.set(30);
        assert.deepEqual(multi.writes, [
            ["a", 30],
            ["b", "go"],
        ]);
        const on = setup({
            characteristic: "On",
            conversion: "passthrough",
            inOut: "ioBroker.homematic.Dimmer.On",
            inOutParameters: { levelState: "d" },
        });
        await on.set(true);
        assert.deepEqual(on.writes, [["d", 100]]);
        const brightness = setup({
            conversion: "passthrough",
            inOut: "ioBroker.homematic.Dimmer.Brightness",
            inOutParameters: { levelState: "d" },
        });
        await brightness.set(30);
        assert.deepEqual(brightness.writes, [["d", 30]]);
    });
});

/**
 * scaleInt / scaleFloat with a missing bound convert between 0..1. The values stay as they are, the log says so.
 */
import assert from "node:assert/strict";
import { describe, it } from "mocha";
import { Accessory, uuid } from "@homebridge/hap-nodejs";
import { YahkaServiceInitializer } from "../homekit/service";
import { functionFactory } from "./factory";
import "./register";
import type { IHomeKitBridgeBindingFactory } from "../lib/interfaces";
import { createFakeLogger } from "../../test/helpers/helpers";

const adapter = { log: { debug: () => undefined } } as unknown as ioBroker.Adapter;
const convert = (conversion: string, parameters?: unknown) =>
    functionFactory.createConversionFunction(adapter, conversion, parameters)!;

/** Sets up one characteristic with the conversion and returns the warnings. */
function warnings(conversion: string, parameters?: unknown): string[] {
    const factory: IHomeKitBridgeBindingFactory = {
        CreateBinding: config => ({
            conversion: convert(config.conversionFunction, config.conversionParameters),
            inOut: { fromIOBroker: callback => callback(null, 0), toIOBroker: (_value, callback) => callback() },
        }),
    };
    const logger = createFakeLogger();
    new YahkaServiceInitializer(factory, logger).initServices(new Accessory("Lamp", uuid.generate("scale")), [
        {
            name: "Light",
            type: "Lightbulb",
            subType: "",
            characteristics: [
                {
                    name: "Brightness",
                    enabled: true,
                    inOutFunction: "ioBroker.State",
                    inOutParameters: "x.level",
                    conversionFunction: conversion,
                    conversionParameters: parameters,
                },
            ],
        },
    ]);
    return logger.messages.warn;
}

const bounds = (homekitMin: unknown, homekitMax: unknown, iobrokerMin: unknown, iobrokerMax: unknown) => ({
    "homekit.min": homekitMin,
    "homekit.max": homekitMax,
    "iobroker.min": iobrokerMin,
    "iobroker.max": iobrokerMax,
});

describe("scale conversion with a missing bound", () => {
    const incomplete: Array<[string, unknown, string]> = [
        ["no minimums", { "homekit.max": 500, "iobroker.max": 250 }, "homekit.min, iobroker.min"],
        ["one missing minimum", bounds(0, 100, undefined, 255), "iobroker.min"],
    ];
    for (const conversion of ["scaleInt", "scaleFloat"]) {
        for (const [label, parameters, missing] of incomplete) {
            it(`${conversion}, ${label}: converts between 0..1 as before and warns once`, () => {
                const scale = convert(conversion, parameters);
                assert.equal(scale.toHomeKit(40), 40);
                assert.equal(scale.toIOBroker(30), 30);
                assert.equal(scale.toHomeKit(0.4), conversion === "scaleInt" ? 0 : 0.4);
                assert.deepEqual(warnings(conversion, parameters), [
                    `[Lamp] [Light.Brightness] the conversion "${conversion}" has no value for ${missing}, so it converts from 0..1 to 0..1. Please fill in all four values of the conversion (a minimum is usually 0).`,
                ]);
            });
        }

        it(`${conversion}: no warning with all four values, also 0`, () => {
            assert.equal(convert(conversion, bounds(0, 100, 0, 250)).toHomeKit(100), 40);
            assert.deepEqual(warnings(conversion, bounds(0, 100, 0, 250)), []);
        });
    }
});

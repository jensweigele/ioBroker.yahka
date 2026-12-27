/**
 * HAP compliance validator, and regression tests for the confirmed causes of #613 / #610
 * (invalid values, invalid props, re-push on availability recovery) plus warning routing.
 */
import { afterEach, beforeEach, describe, it } from "mocha";
import { expect } from "chai";
import sinon from "sinon";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Accessory, AccessoryEventTypes, Bridge, Characteristic, Service, uuid } from "@homebridge/hap-nodejs";
import type { CharacteristicWarning } from "@homebridge/hap-nodejs";
import "../functions/register";
import { importHAPCommunityTypesAndFixes } from "./community-types";
import { YahkaServiceInitializer } from "./service";
import { validateHapCompliance, formatComplianceSummary, sanitizeHapName } from "./compliance";
import type {
    IHomeKitBridgeBinding,
    IHomeKitBridgeBindingFactory,
    IInOutChangeNotify,
    THapCharacteristicRegistry,
    THapServiceRegistry,
} from "../lib/interfaces";
import {
    THomeKitBridge,
    THomeKitIPCamera,
    TIOBrokerAdapter,
    createAdapterMock,
    createFakeFactory,
    createFakeLogger,
    deepFreeze,
    loadFixture,
    stubHap,
} from "../../test/helpers/helpers";

importHAPCommunityTypesAndFixes();

/** Rewires a factory so that the first read is asynchronous (like ioBroker) and yields `value`. */
function withAsyncValue(factory: IHomeKitBridgeBindingFactory, value: unknown): void {
    const create = factory.CreateBinding.bind(factory);
    factory.CreateBinding = (config, notify): IHomeKitBridgeBinding => ({
        ...create(config, notify)!,
        inOut: {
            fromIOBroker: (cb): void => {
                setImmediate(() => cb(null, value));
            },
            toIOBroker: (_v, cb): void => cb(),
        },
    });
}

const tick = async () => {
    await new Promise(r => setImmediate(r));
    await new Promise(r => setImmediate(r));
};
const codes = (acc: Accessory) => validateHapCompliance(acc).issues.map(i => i.code);

/** Collects HAP characteristic warnings of an accessory (the listener also keeps HAP from printing to the console). */
function collectWarnings(acc: Accessory): CharacteristicWarning[] {
    const list: CharacteristicWarning[] = [];
    acc.on(AccessoryEventTypes.CHARACTERISTIC_WARNING, w => list.push(w));
    return list;
}

describe("validateHapCompliance", () => {
    let sandbox: sinon.SinonSandbox;
    beforeEach(() => (sandbox = sinon.createSandbox()));
    afterEach(() => sandbox.restore());

    function build(name: string) {
        const hap = stubHap(sandbox);
        const config = loadFixture(name, "v1.expected");
        const logger = createFakeLogger();
        const factory = createFakeFactory();
        // like ioBroker: the first read is asynchronous, and a state that does not exist yet has no value
        withAsyncValue(factory, undefined);
        new THomeKitBridge(config.bridge, factory, logger);
        for (const cam of config.cameras ?? []) {
            new THomeKitIPCamera(cam, factory, logger);
        }
        const all: Accessory[] = [];
        for (const p of hap.published) {
            all.push(p.accessory);
            if (p.accessory instanceof Bridge) {
                all.push(...p.accessory.bridgedAccessories);
            }
        }
        return { all, logger };
    }

    for (const name of ["b-typical-bridge", "c-camera"]) {
        it(`fixture ${name}: 0 errors, and HAP raises no characteristic warning`, async () => {
            const { all, logger } = build(name);
            await tick();
            expect(all.length).to.be.greaterThan(0);
            for (const acc of all) {
                const report = validateHapCompliance(acc);
                expect(report.errors, formatComplianceSummary(report)).to.equal(0);
            }
            expect(
                logger.messages.warn.filter(m => m.includes("HAP:")),
                "HAP warnings",
            ).to.deep.equal([]);
            expect(
                logger.messages.error.filter(m => m.includes("HAP:")),
                "HAP errors",
            ).to.deep.equal([]);
        });
    }

    describe("log level of HAP messages raised by the configured properties", () => {
        const init = (service: string, name: string, properties: Record<string, unknown>) => {
            const logger = createFakeLogger();
            new YahkaServiceInitializer(createFakeFactory(), logger).initServices(
                new Accessory("Test", uuid.generate("m8-props")),
                [
                    {
                        type: service,
                        subType: "",
                        name: "S",
                        characteristics: [
                            {
                                name,
                                enabled: true,
                                inOutFunction: "const",
                                inOutParameters: "1",
                                conversionFunction: "passthrough",
                                properties,
                            },
                        ],
                    },
                ],
            );
            const hap = (list: string[]) => list.filter(m => m.includes("HAP:"));
            return { debug: hap(logger.messages.debug), warn: hap(logger.messages.warn) };
        };

        it("a HAP debug message (current value moved into the new validValues) is logged at debug level", () => {
            const log = init("Thermostat", "TargetHeatingCoolingState", { validValues: [1, 3] });
            expect(log.warn).to.deep.equal([]);
            expect(log.debug).to.have.length(1);
            expect(log.debug[0]).to.contain("characteristic value 0 is not contained in valid values array");
        });
    });

    describe("synthetic bad cases are detected", () => {
        const light = () => {
            const acc = new Accessory("Test", uuid.generate("m8"));
            const service = new Service.Lightbulb("Light", "");
            acc.addService(service);
            return { acc, service };
        };

        it("a clean accessory has no issues", () => {
            expect(codes(light().acc)).to.deep.equal([]);
        });

        it("a minStep that is no whole number on a whole-number characteristic", () => {
            const { acc, service } = light();
            const brightness = service.getCharacteristic(Characteristic.Brightness);
            (brightness.props as any).minStep = 0.5;
            expect(codes(acc)).to.include("props.minstep-int");
        });

        it("firmware, names, model and serial", () => {
            const acc = new Accessory("-Bad Name-", uuid.generate("m8b"));
            const info = acc.getService(Service.AccessoryInformation);
            info!.getCharacteristic(Characteristic.FirmwareRevision).value = "v2";
            (info!.getCharacteristic(Characteristic.Model) as any).value = "x";
            const found = codes(acc);
            expect(found).to.include.members(["firmware.format", "info.too-short", "name.characteristic"]);
            const ok = new Accessory("Fine Name", uuid.generate("m8c"));
            ok.getService(Service.AccessoryInformation)!.getCharacteristic(Characteristic.FirmwareRevision).value =
                "1.2.3";
            expect(codes(ok)).to.deep.equal([]);
        });

        it("several services of a type with the same name", () => {
            const same = new Accessory("Same", uuid.generate("m8d"));
            same.addService(new Service.Switch("One", "a"));
            same.addService(new Service.Switch("One", "b"));
            expect(codes(same)).to.deep.equal(["service.same-name"]);
            const distinct = new Accessory("Distinct", uuid.generate("m8e"));
            distinct.addService(new Service.Switch("One", "a"));
            distinct.addService(new Service.Switch("Two", "b"));
            expect(codes(distinct)).to.deep.equal([]);
        });

        it("bridged accessory count at the HAP limit", () => {
            const bridge = new Bridge("Bridge", uuid.generate("m8f"));
            bridge.bridgedAccessories.push(...new Array(149).fill({}));
            expect(validateHapCompliance(bridge).issues.map(i => `${i.severity}:${i.code}`)).to.deep.equal([
                "warn:bridge.count",
            ]);
        });
    });

    describe("verboseLogging summary", () => {
        it("logs one summary per accessory when verboseLogging is on, nothing when off", () => {
            stubHap(sandbox);
            const config = loadFixture("b-typical-bridge", "v1.expected");
            const off = createFakeLogger();
            new THomeKitBridge({ ...config.bridge, verboseLogging: false }, createFakeFactory(), off);
            expect(
                [...off.messages.info, ...off.messages.warn, ...off.messages.error].filter(m =>
                    m.includes("HAP compliance"),
                ),
            ).to.deep.equal([]);

            const on = createFakeLogger();
            new THomeKitBridge({ ...config.bridge, verboseLogging: true }, createFakeFactory(), on);
            const summaries = [...on.messages.info, ...on.messages.warn, ...on.messages.error].filter(m =>
                m.includes("HAP compliance"),
            );
            expect(summaries).to.have.length(1 + config.bridge.devices.length);
            expect(summaries.every(m => m.includes("0 error(s)"))).to.equal(true);
        });
    });
});

/** Factory with a controllable state; conversion maps the raw value like a script would. */
function controlledFactory(initial: unknown, conversion: (v: unknown) => unknown = v => v) {
    const state = {
        value: initial,
        available: true as any,
        notify: undefined as IInOutChangeNotify | undefined,
        availabilityNotify: undefined as IInOutChangeNotify | undefined,
        reads: 0,
    };
    const factory: IHomeKitBridgeBindingFactory = {
        CreateBinding(config, notify): IHomeKitBridgeBinding {
            if (config.name === "Dummy") {
                state.availabilityNotify = notify;
                return {
                    conversion: { toHomeKit: (v: unknown) => v, toIOBroker: (v: unknown) => v },
                    inOut: { fromIOBroker: cb => cb(null, state.available), toIOBroker: (_v, cb) => cb() },
                };
            }
            state.notify = notify;
            return {
                conversion: { toHomeKit: conversion, toIOBroker: (v: unknown) => v },
                inOut: {
                    // asynchronous like the real adapter: the first values arrive once the service is attached to the accessory
                    fromIOBroker: cb => {
                        state.reads++;
                        const value = state.value; // the value at the time of the read
                        setImmediate(() => cb(null, value));
                    },
                    toIOBroker: (v, cb) => {
                        state.value = v;
                        cb();
                    },
                },
            };
        },
    };
    return { state, factory };
}

function build(
    factory: IHomeKitBridgeBindingFactory,
    characteristic: { name: string; properties?: any },
    type = "Lightbulb",
    available?: string,
) {
    const logger = createFakeLogger();
    const acc = new Accessory("Test", uuid.generate("m8-runtime"));
    const warnings = collectWarnings(acc);
    new YahkaServiceInitializer(factory, logger).initServices(
        acc,
        [
            {
                name: "Svc",
                type,
                subType: "",
                characteristics: [
                    {
                        enabled: true,
                        inOutFunction: "x",
                        inOutParameters: "x",
                        conversionFunction: "passthrough",
                        ...characteristic,
                    },
                ],
            },
        ],
        available,
    );
    return {
        acc,
        warnings,
        logger,
        characteristic: acc
            .getService((Service as unknown as THapServiceRegistry)[type])!
            .getCharacteristic((Characteristic as unknown as THapCharacteristicRegistry)[characteristic.name]),
    };
}

describe("invalid values never reach HAP", () => {
    it("a missing state (undefined) at startup: no HAP warning, the default stays, one adapter info line", async () => {
        const { factory } = controlledFactory(undefined);
        const { characteristic, warnings, logger } = build(factory, { name: "On" });
        await tick();
        expect(warnings.map(w => w.message)).to.deep.equal([]);
        expect(characteristic.value).to.equal(false);
        expect(logger.messages.info).to.have.length(1);
        expect(logger.messages.info[0]).to.contain("not valid for HomeKit");
    });

    it("undefined, null and NaN pushes keep the last valid value (a boolean is not reset to false)", async () => {
        const { state, factory } = controlledFactory(true);
        const { characteristic, warnings, logger } = build(factory, { name: "On" });
        await tick();
        expect(characteristic.value).to.equal(true);
        for (const bad of [undefined, null, NaN]) {
            state.notify!(bad);
            await tick();
            expect(characteristic.value).to.equal(true);
        }
        expect(warnings).to.have.length(0);
        expect(logger.messages.info, "logged once per characteristic").to.have.length(1);
    });

    it("a conversion that yields NaN (scale of an empty state) is not forwarded to a numeric characteristic", async () => {
        const { state, factory } = controlledFactory(40, v => (typeof v === "number" ? v : NaN));
        const { characteristic, warnings } = build(factory, { name: "Brightness" });
        await tick();
        expect(characteristic.value).to.equal(40);
        state.notify!("not a number");
        await tick();
        expect(characteristic.value).to.equal(40);
        expect(warnings).to.have.length(0);
    });

    it("a read of a missing state answers the last known value without a HAP warning", async () => {
        const { state, factory } = controlledFactory(true);
        const { characteristic, warnings } = build(factory, { name: "On" });
        await tick();
        state.value = undefined;
        expect(await characteristic.handleGetRequest()).to.equal(true);
        expect(warnings).to.have.length(0);
    });

    it("a negative value still goes through", async () => {
        const temp = controlledFactory(21);
        const t = build(
            temp.factory,
            { name: "CurrentTemperature", properties: { minValue: -50, maxValue: 100 } },
            "TemperatureSensor",
        );
        await tick();
        temp.state.notify!(-5);
        await tick();
        expect(t.characteristic.value).to.equal(-5);
    });
});

describe("compliance: further fixes", () => {
    it("a missing state reads as the typed default: false for On, 0 for a community characteristic", async () => {
        const on = controlledFactory(undefined);
        const a = build(on.factory, { name: "On" });
        expect(await a.characteristic.handleGetRequest()).to.equal(false);
        const watts = controlledFactory(undefined);
        const b = build(watts.factory, { name: "Community: Watts" }, "Outlet");
        expect(b.characteristic.value).to.equal(null); // community characteristics start without a value
        expect(await b.characteristic.handleGetRequest()).to.equal(0);
        expect(b.warnings).to.have.length(0);
    });

    it("warning dedupe ignores quoted text and numbers; one warn for varying values", () => {
        const sandbox = sinon.createSandbox();
        try {
            stubHap(sandbox);
            const config = loadFixture("b-typical-bridge", "v1.expected");
            const logger = createFakeLogger();
            const bridge: any = new THomeKitBridge(config.bridge, createFakeFactory(), logger);
            const before = logger.messages.warn.length;
            for (const v of ["aaa", "bbb", "ccc"]) {
                bridge.handleCharacteristicWarning({
                    type: "warn-message",
                    message: `string '${v}' exceeded max length of 64`,
                    originatorChain: ["X", "Y"],
                    characteristic: undefined,
                    stack: "",
                });
            }
            expect(logger.messages.warn.length - before).to.equal(1);
        } finally {
            sandbox.restore();
        }
    });
});

describe("invalid characteristic properties", () => {
    it("minValue > maxValue does not throw (it aborted the whole device) and is ignored with a warning", async () => {
        const { factory } = controlledFactory(20);
        const properties = deepFreeze({ minValue: 50, maxValue: 10, minStep: 1 });
        let result!: ReturnType<typeof build>;
        expect(() => (result = build(factory, { name: "Brightness", properties }))).to.not.throw();
        await tick();
        expect(result.logger.messages.warn.some(m => m.includes("minValue 50 is greater than maxValue 10"))).to.equal(
            true,
        );
        expect(result.characteristic.value).to.equal(20);
        expect(result.characteristic.props.minStep).to.equal(1);
        expect(result.characteristic.props.maxValue).to.equal(100);
    });

    it("a rejected property (minValue on a boolean) is logged and does not stop the device", () => {
        const { factory } = controlledFactory(true);
        const result = build(factory, { name: "On", properties: { minValue: 0 } });
        expect(result.logger.messages.warn.some(m => m.includes("'minValue' can only be set"))).to.equal(true);
    });
});

describe("re-push on availability recovery", () => {
    it("false -> true reads every bound state and updates HomeKit; nothing is pushed while unavailable", async () => {
        const { state, factory } = controlledFactory(false);
        state.available = false;
        const { characteristic } = build(factory, { name: "On" }, "Lightbulb", "dev.available");
        await tick();
        state.availabilityNotify!(false); // the priming event of the subscription
        state.value = true; // the device changed while unavailable ...
        state.notify!(true); // ... and the push is dropped
        await tick();
        expect(characteristic.value).to.equal(false);

        state.available = true;
        state.availabilityNotify!(true);
        await tick();
        expect(characteristic.value).to.equal(true);
    });

    it("the first (priming) true does not trigger an extra read; later unchanged true events do not either", async () => {
        const { state, factory } = controlledFactory(true);
        build(factory, { name: "On" }, "Lightbulb", "dev.available");
        await tick();
        const before = state.reads;
        state.availabilityNotify!(true); // priming
        state.availabilityNotify!(true); // true -> true
        await tick();
        expect(state.reads).to.equal(before);
    });

    it("a second outage and recovery refreshes again", async () => {
        const { state, factory } = controlledFactory(true);
        const { characteristic } = build(factory, { name: "On" }, "Lightbulb", "dev.available");
        await tick();
        for (const next of [false, true, false]) {
            state.available = false;
            state.availabilityNotify!(false);
            state.value = next;
            state.notify!(next);
            await tick();
            state.available = true;
            state.availabilityNotify!(true);
            await tick();
            expect(characteristic.value).to.equal(next);
        }
    });

    it("end to end through TIOBrokerAdapter: the availability state is subscribed and its recovery re-pushes", async () => {
        const sandbox = sinon.createSandbox();
        try {
            const hap = stubHap(sandbox);
            const config = loadFixture("b-typical-bridge", "v1.expected");
            config.bridge.devices = [
                {
                    configType: "customdevice",
                    enabled: true,
                    name: "Dev",
                    category: 5,
                    manufacturer: "m",
                    model: "mm",
                    serial: "ss",
                    firmware: "",
                    groupString: "",
                    availableState: "dev.online",
                    services: [
                        {
                            name: "Dev",
                            type: "Switch",
                            subType: "",
                            characteristics: [
                                {
                                    name: "On",
                                    enabled: true,
                                    inOutFunction: "ioBroker.State",
                                    inOutParameters: "dev.on",
                                    conversionFunction: "passthrough",
                                },
                            ],
                        },
                    ],
                    hapUuidSeed: "Yahka-0:Dev",
                },
            ];
            const states: Record<string, any> = { "dev.online": false, "dev.on": false };
            const mock = createAdapterMock(config);
            const adapter = mock.adapter as any;
            adapter.getForeignState = (id: string, cb: (e: null, s: unknown) => void): void =>
                cb(null, { val: states[id], ack: true });
            adapter.getForeignStateAsync = (id: string): Promise<unknown> =>
                Promise.resolve({ val: states[id], ack: true });
            adapter.subscribeForeignStatesAsync = sinon.stub().resolves();
            new TIOBrokerAdapter(adapter, join(tmpdir(), `yahka-m8-${process.pid}`));
            await adapter.readyHandler();
            await tick();
            expect(adapter.log.error.args, "adapter errors").to.deep.equal([]);
            const characteristic = hap.published[0].accessory.bridgedAccessories[0]
                .getService(Service.Switch)!
                .getCharacteristic(Characteristic.On);
            expect(adapter.subscribeForeignStatesAsync.calledWith("dev.online")).to.equal(true);
            expect(characteristic.value).to.equal(false);

            states["dev.on"] = true; // changed while the device is offline: dropped
            adapter.stateChangeHandler("dev.on", { val: true, ack: true });
            await tick();
            expect(characteristic.value).to.equal(false);

            states["dev.online"] = true;
            adapter.stateChangeHandler("dev.online", { val: true, ack: true });
            await tick();
            await tick();
            expect(characteristic.value).to.equal(true);
        } finally {
            sandbox.restore();
        }
    });
});

describe("names HAP 2.3 calls non-compliant", () => {
    it("sanitizeHapName", () => {
        const cases: Array<[string, string]> = [
            ["Wohnzimmer Licht", "Wohnzimmer Licht"],
            ["Anna's Küche & Bad (EG) 1", "Anna's Küche & Bad (EG) 1"],
            ["A", "A"],
            ["💡 Lampe", "Lampe"],
            ["Lampe (OG)", "Lampe OG"],
            ["  -Lampe-  ", "Lampe"],
            ["Steckdose #1 +", "Steckdose 1"],
            ["Temp 21°C", "Temp 21 C"],
            ["Lampe...", "Lampe"],
        ];
        for (const [input, expected] of cases) {
            expect(sanitizeHapName(input), input).to.equal(expected);
        }
    });

    it("only the Name characteristic values change; displayName, UUID and seed do not", () => {
        const sandbox = sinon.createSandbox();
        try {
            const hap = stubHap(sandbox);
            const config = loadFixture("b-typical-bridge", "v1.expected");
            const device = config.bridge.devices[0];
            const original = device.name;
            device.name = "💡 Lampe (OG)";
            device.services[0].name = "Licht #1";
            const logger = createFakeLogger();
            new THomeKitBridge(config.bridge, createFakeFactory(), logger);
            const accessory = hap.published[0].accessory.bridgedAccessories.find(
                a => a.displayName === "💡 Lampe (OG)",
            );
            expect(accessory, `device ${original} renamed`).to.not.equal(undefined);
            // identity: derived from the unchanged name
            expect(accessory!.UUID).to.equal(uuid.generate(device.hapUuidSeed));
            const info = accessory!.getService(Service.AccessoryInformation);
            expect(info!.getCharacteristic(Characteristic.Name).value).to.equal("Lampe OG");
            const service = accessory!.getService(Service.Lightbulb);
            expect(service!.displayName).to.equal("Licht #1");
            expect(service!.getCharacteristic(Characteristic.Name).value).to.equal("Licht 1");
            expect(validateHapCompliance(accessory!).issues.filter(i => i.code.startsWith("name."))).to.deep.equal([]);
            expect(logger.messages.info.filter(m => m.includes("not a valid HomeKit name"))).to.have.length(2);
            expect(logger.messages.warn.filter(m => m.includes("not a valid HomeKit name"))).to.have.length(0);
        } finally {
            sandbox.restore();
        }
    });

    it("valid names are left alone, and a bound Name characteristic is sanitized on push", async () => {
        const { state, factory } = controlledFactory("Gute Nacht");
        const { characteristic, logger } = build(factory, { name: "ConfiguredName" }, "Switch");
        await tick();
        expect(characteristic.value).to.equal("Gute Nacht");
        state.notify!("Gute Nacht!!");
        await tick();
        expect(characteristic.value).to.equal("Gute Nacht");
        expect(logger.messages.warn).to.deep.equal([]);
    });
});

describe("characteristic warnings reach the adapter log", () => {
    it("an illegal value is logged once with its path, and HAP does not print to the console", async () => {
        const sandbox = sinon.createSandbox();
        try {
            const hap = stubHap(sandbox);
            const consoleWarn = sandbox.spy(console, "warn");
            const config = loadFixture("b-typical-bridge", "v1.expected");
            const factory = createFakeFactory();
            withAsyncValue(factory, 5000); // out of range: HAP clamps it and warns
            const logger = createFakeLogger();
            new THomeKitBridge(config.bridge, factory, logger);
            await tick();
            const hapWarnings = logger.messages.warn.filter(
                m => m.includes("HAP:") && m.includes("Wohnzimmer Licht@") && m.includes("Brightness"),
            );
            expect(hapWarnings).to.have.length(1);
            expect(hapWarnings[0]).to.contain("Wohnzimmer Licht");
            expect(consoleWarn.args.filter(a => String(a[0]).includes("characteristic"))).to.deep.equal([]);
            expect(hap.published.length).to.be.greaterThan(0);
        } finally {
            sandbox.restore();
        }
    });
});

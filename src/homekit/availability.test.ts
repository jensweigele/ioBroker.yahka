/**
 * The optional conversion of a device's availability state, run through the real TIOBrokerAdapter: first read, change
 * notification, get, set, pushes to HomeKit and the refresh after recovery.
 */
import { afterEach, beforeEach, describe, it } from "mocha";
import { expect } from "chai";
import sinon from "sinon";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { Characteristic, HAPStatus, Service } from "@homebridge/hap-nodejs";
import { TIOBrokerAdapter, createAdapterMock, deinitHAP, loadFixture, stubHap } from "../../test/helpers/helpers";
import "../functions/register";

const STATE = "dev.0.UNREACH";

const tick = async (): Promise<void> => {
    for (let i = 0; i < 4; i++) {
        await new Promise(resolve => setImmediate(resolve));
    }
};

interface ISetup {
    /** stored value of the availability state; omit for a state that does not exist */
    value?: unknown;
    conversion?: string;
    parameters?: unknown;
}

describe("availability state conversion", () => {
    let sandbox: sinon.SinonSandbox;

    beforeEach(() => {
        sandbox = sinon.createSandbox();
    });
    afterEach(() => {
        sandbox.restore();
        deinitHAP();
    });

    async function start(setup: ISetup) {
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
                availableState: STATE,
                ...(setup.conversion === undefined ? {} : { availableStateConversionFunction: setup.conversion }),
                ...(setup.parameters === undefined ? {} : { availableStateConversionParameters: setup.parameters }),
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
                                inOutParameters: "dev.0.on",
                                conversionFunction: "passthrough",
                            },
                        ],
                    },
                ],
                hapUuidSeed: "Yahka-0:Dev",
            },
        ];
        const states: Record<string, unknown> = { "dev.0.on": false };
        if ("value" in setup) {
            states[STATE] = setup.value;
        }
        // like js-controller: every read hands out a fresh object, a missing state is null
        const read = (id: string): unknown => (id in states ? { val: states[id], ack: true } : null);
        const writes: unknown[] = [];
        const mock = createAdapterMock(config);
        const adapter = mock.adapter as any;
        adapter.getForeignState = (id: string, cb: (e: null, s: unknown) => void): void => cb(null, read(id));
        adapter.getForeignStateAsync = (id: string): Promise<unknown> => Promise.resolve(read(id));
        adapter.setForeignState = (id: string, val: unknown, _ack: boolean, cb: () => void): void => {
            writes.push([id, val]);
            states[id] = val;
            cb();
        };
        adapter.subscribeForeignStatesAsync = sinon.stub().resolves();
        new TIOBrokerAdapter(adapter, join(tmpdir(), `yahka-availability-${process.pid}`));
        await adapter.readyHandler();
        await tick();

        const characteristic = hap.published[0].accessory.bridgedAccessories[0]
            .getService(Service.Switch)!
            .getCharacteristic(Characteristic.On);
        const updates = sandbox.spy(characteristic, "updateValue");
        const change = async (id: string, val: unknown): Promise<void> => {
            states[id] = val;
            adapter.stateChangeHandler(id, { val, ack: true });
            await tick();
        };
        const texts = (level: "warn" | "debug" | "error"): string[] =>
            adapter.log[level].args.map((a: unknown[]) => String(a[0]));
        return {
            characteristic,
            updates,
            writes,
            states,
            change,
            setAvailability: (val: unknown) => change(STATE, val),

            warnings: (): string[] => texts("warn").filter(m => m.includes("availability state")),
            errors: () => texts("error"),
            debugs: () => texts("debug").filter(m => m.includes("availability state")),
            get: async (): Promise<unknown> => characteristic.handleGetRequest().catch((status: unknown) => status),
            set: async (value: boolean): Promise<unknown> =>
                characteristic.handleSetRequest(value).then(
                    () => "ok",
                    (status: unknown) => status,
                ),
        };
    }

    /** every path agrees: a refused device rejects get and set and drops pushes, an available one serves them */
    async function expectAvailable(dev: Awaited<ReturnType<typeof start>>, available: boolean): Promise<void> {
        const before = dev.characteristic.value;
        await dev.change("dev.0.on", !before);
        expect(dev.characteristic.value, "push").to.equal(available ? !before : before);
        if (available) {
            expect(await dev.get(), "get").to.equal(!before);
            expect(await dev.set(!!before), "set").to.equal("ok");
        } else {
            expect(await dev.get(), "get").to.equal(HAPStatus.SERVICE_COMMUNICATION_FAILURE);
            const written = dev.writes.length;
            expect(await dev.set(!before), "set").to.equal(HAPStatus.SERVICE_COMMUNICATION_FAILURE);
            expect(dev.writes.length).to.equal(written);
        }
    }

    describe("without a conversion (unchanged behaviour)", () => {
        for (const [label, setup, available] of [
            ["true", { value: true }, true],
            ["false", { value: false }, false],
            ["null", { value: null }, false],
            ["a missing state", {}, false],
        ] as Array<[string, ISetup, boolean]>) {
            it(`${label}: ${available ? "available" : "not available"}`, async () => {
                const dev = await start(setup);
                await expectAvailable(dev, available);
                expect(dev.warnings()).to.deep.equal([]);
            });
        }
    });

    describe("invert (Homematic UNREACH)", () => {
        for (const [label, setup, available] of [
            ["false", { value: false }, true],
            ["true", { value: true }, false],
            ["null", { value: null }, true],
            ["a missing state", {}, true],
        ] as Array<[string, ISetup, boolean]>) {
            it(`${label}: ${available ? "available" : "not available"}`, async () => {
                const dev = await start({ ...setup, conversion: "invert" });
                await expectAvailable(dev, available);
                expect(dev.warnings()).to.deep.equal([]);
            });
        }

        it("offline, then online again: every value is pushed exactly once", async () => {
            const dev = await start({ value: false, conversion: "invert" });
            await dev.setAvailability(true);
            await dev.change("dev.0.on", true); // dropped
            expect(dev.updates.callCount).to.equal(0);
            await dev.setAvailability(false);
            expect(dev.updates.args).to.deep.equal([[1]]); // a read turns true into 1, as before
        });
    });

    describe("a change and a read see the same value (booleans are not turned into numbers)", () => {
        const cases: Array<[string, string, unknown]> = [
            [
                "a map entry for true and false",
                "map",
                {
                    mappings: [
                        { left: "true", right: "false" },
                        { left: "false", right: "true" },
                    ],
                },
            ],
            [
                "a script using value === false",
                "script",
                { toHomeKit: "return value === false;", toIOBroker: "return value" },
            ],
        ];
        for (const [label, conversion, parameters] of cases) {
            it(label, async () => {
                const dev = await start({ value: false, conversion, parameters });
                await expectAvailable(dev, true);
                await dev.setAvailability(true);
                await expectAvailable(dev, false);
                await dev.change("dev.0.on", !dev.characteristic.value);
                dev.updates.resetHistory();
                // only the change notification of the availability state can trigger this refresh
                await dev.setAvailability(false);
                expect(dev.updates.callCount).to.equal(1);
                expect(dev.warnings()).to.deep.equal([]);
            });
        }
    });

    describe("no usable answer: available, one warning per device, then debug", () => {
        for (const [label, conversion, parameters, reason] of [
            [
                "a throwing script",
                "script",
                { toHomeKit: "throw new Error('boom');", toIOBroker: "return value" },
                "failed (boom)",
            ],
            [
                "a script returning nothing",
                "script",
                { toHomeKit: "", toIOBroker: "return value" },
                "returned undefined",
            ],
            [
                "a value without a map entry",
                "map",
                { mappings: [{ left: "x", right: "false" }] },
                "returned undefined for the value true",
            ],
            [
                "a script with a syntax error",
                "script",
                { toHomeKit: "return (", toIOBroker: "return value" },
                "could not be created",
            ],
        ] as Array<[string, string, unknown, string]>) {
            it(label, async () => {
                const dev = await start({ value: true, conversion, parameters });
                await expectAvailable(dev, true);
                await dev.setAvailability(false);
                await dev.setAvailability(true);
                await expectAvailable(dev, true);
                expect(dev.warnings()).to.have.length(1);
                expect(dev.warnings()[0]).to.include("[Dev]").and.include(STATE).and.include(reason);
                if (reason !== "could not be created") {
                    expect(dev.debugs().length).to.be.greaterThan(0);
                    expect(dev.errors()).to.deep.equal([]);
                }
            });
        }
    });
});

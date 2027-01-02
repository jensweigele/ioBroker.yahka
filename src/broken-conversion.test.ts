/**
 * A conversion that cannot be created must not stop the startup. Run through the real TIOBrokerAdapter: bridge,
 * own device, camera and availability state.
 */
import assert from "node:assert/strict";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { afterEach, beforeEach, describe, it } from "mocha";
import sinon from "sinon";
import { Characteristic, HAPStatus, Service } from "@homebridge/hap-nodejs";
import type { Accessory } from "@homebridge/hap-nodejs";
import { TIOBrokerAdapter, createAdapterMock, deinitHAP, loadFixture, stubHap } from "../test/helpers/helpers";
import "./functions/register";

const triggers: Array<[string, string, unknown]> = [
    ["map without parameters", "map", undefined],
    ["scaleInt without parameters", "scaleInt", undefined],
    ["script without parameters", "script", undefined],
    ["script with a syntax error", "script", { toHomeKit: "return (", toIOBroker: "return value" }],
];

interface IBroken {
    conversion: string;
    parameters?: unknown;
}

const characteristic = (name: string, state: string, broken?: IBroken): Record<string, unknown> => ({
    name,
    enabled: true,
    inOutFunction: "ioBroker.State",
    inOutParameters: state,
    conversionFunction: broken?.conversion ?? "passthrough",
    ...(broken?.parameters === undefined ? {} : { conversionParameters: broken.parameters }),
});

const services = (id: string, broken?: IBroken): unknown[] => [
    {
        name: id,
        type: "Lightbulb",
        subType: "light",
        characteristics: [characteristic("Brightness", `${id}.level`, broken), characteristic("On", `${id}.on`)],
    },
];

const device = (name: string, broken?: IBroken, extra: Record<string, unknown> = {}): any => ({
    configType: "customdevice",
    enabled: true,
    name,
    category: 5,
    manufacturer: "m",
    model: "mm",
    serial: "ss",
    firmware: "",
    groupString: "",
    services: services(name, broken),
    hapUuidSeed: `Yahka-0:${name}`,
    ...extra,
});

const ownDevice = (broken?: IBroken): any =>
    device("Own", broken, { publishAsOwnDevice: true, username: "aa:bb:cc:dd:ee:01", pincode: "123-45-678", port: 0 });

const camera = (broken?: IBroken): any => ({
    ...loadFixture("c-camera", "v1.expected").cameras[0],
    name: "Cam",
    services: services("Cam", broken),
});

/** What HomeKit knows about an accessory, without the values. */
const structure = (accessory: Accessory): unknown => ({
    name: accessory.displayName,
    uuid: accessory.UUID,
    services: accessory.services.map(s => ({
        uuid: s.UUID,
        subtype: s.subtype,
        name: s.displayName,
        linked: s.linkedServices.map(l => l.UUID),
        characteristics: s.characteristics.map(c => ({ uuid: c.UUID, props: c.props })),
    })),
});

describe("a broken entry does not stop the others", () => {
    let sandbox: sinon.SinonSandbox;

    beforeEach(() => {
        sandbox = sinon.createSandbox();
    });
    afterEach(() => {
        sandbox.restore();
        deinitHAP();
    });

    async function start(devices: unknown[], cameras: unknown[] = [], values: Record<string, unknown> = {}) {
        const hap = stubHap(sandbox);
        const config = loadFixture("b-typical-bridge", "v1.expected");
        config.bridge.devices = devices;
        config.cameras = cameras;
        const mock = createAdapterMock(config);
        const adapter = mock.adapter as any;
        const writes: string[] = [];
        // a test can set a value, or `null` for a state that does not exist
        const states: Record<string, unknown> = { ...values };
        const read = (id: string): unknown => {
            const val = id in states ? states[id] : id.endsWith(".level") ? 40 : true;
            return val === null ? null : { val, ack: true };
        };
        adapter.getForeignState = (id: string, cb: (e: null, s: unknown) => void): void => cb(null, read(id));
        adapter.getForeignStateAsync = (id: string): Promise<unknown> => Promise.resolve(read(id));
        adapter.setTimeout = (cb: () => void, ms: number) => setTimeout(cb, ms);
        adapter.setForeignState = (id: string, _val: unknown, _ack: boolean, cb: () => void): void => {
            writes.push(id);
            cb();
        };
        adapter.subscribeForeignStatesAsync = sinon.stub().resolves();
        new TIOBrokerAdapter(adapter, join(tmpdir(), `yahka-broken-${process.pid}`));
        await adapter.readyHandler();

        const [bridge] = hap.published.map(p => p.accessory).filter(a => a.displayName === config.bridge.name);
        const all = [...bridge.bridgedAccessories, ...hap.published.map(p => p.accessory).filter(a => a !== bridge)];
        const texts = (level: "info" | "warn" | "error"): string[] =>
            adapter.log[level].args.map((a: unknown[]) => String(a[0]));
        return {
            published: hap.published.length,
            all,
            writes,
            states,

            /** a state change from ioBroker, with its deferred notification */
            change: async (id: string, val: unknown): Promise<void> => {
                states[id] = val;
                adapter.stateChangeHandler(id, { val, ack: true });
                await new Promise(resolve => setTimeout(resolve, 300));
            },
            texts,
            connected: (): boolean => adapter.setStateAsync.calledWith("info.connection", { val: true, ack: true }),
            get: (name: string, id: "Brightness" | "On") => {
                const accessory = all.find(a => a.displayName === name)!;
                return accessory.getService(Service.Lightbulb)!.getCharacteristic(Characteristic[id]);
            },
        };
    }

    const failure = (status: unknown): boolean => status === HAPStatus.SERVICE_COMMUNICATION_FAILURE;

    for (const [label, conversion, parameters] of triggers) {
        it(`${label}: everything is published, only this characteristic fails`, async () => {
            const broken = { conversion, parameters };
            const run = await start([device("Good"), device("Bad", broken), ownDevice(broken)], [camera(broken)]);

            assert.equal(run.published, 3, "bridge, own device and camera");
            assert.ok(run.connected());
            const errors = run.texts("error");
            assert.equal(errors.length, 3, errors.join("\n"));
            for (const name of ["Bad", "Own", "Cam"]) {
                const error = errors.find(e => e.startsWith(`[${name}] [${name}.Brightness] `))!;
                assert.ok(error.includes(`with the conversion "${conversion}": `), error);
                assert.ok(error.includes("Please check the function, the conversion and their parameters"), error);

                await assert.rejects(run.get(name, "Brightness").handleGetRequest(), failure);
                await assert.rejects(run.get(name, "Brightness").handleGetRequest(), failure);
                await assert.rejects(run.get(name, "Brightness").handleSetRequest(30), failure);
                await assert.rejects(run.get(name, "Brightness").handleSetRequest(40), failure);
                assert.equal(await run.get(name, "On").handleGetRequest(), true);
                await run.get(name, "On").handleSetRequest(false);
                assert.ok(run.writes.includes(`${name}.on`));
                assert.ok(!run.writes.includes(`${name}.level`));
            }
            assert.equal(await run.get("Good", "Brightness").handleGetRequest(), 40);
            await run.get("Good", "Brightness").handleSetRequest(30);
            assert.ok(run.writes.includes("Good.level"));
            // nothing is repeated on reads and writes
            assert.equal(run.texts("error").length, 3);
            // the config check at startup may add its own hint about the parameters
            assert.deepEqual(
                run.texts("warn").filter(m => m.includes("Brightness") && !m.startsWith("config ")),
                [],
            );
            assert.deepEqual(
                run.texts("info").filter(m => m.includes("Brightness")),
                [],
            );
        });
    }

    it("HomeKit gets the same accessories, services and characteristics as with a valid conversion", async () => {
        const run = async (broken?: IBroken): Promise<unknown[]> => {
            const result = await start([device("Bad", broken), ownDevice(broken)], [camera(broken)]);
            const snapshot = result.all.map(structure);
            sandbox.restore();
            deinitHAP();
            sandbox = sinon.createSandbox();
            return snapshot;
        };
        const valid = await run();
        assert.equal(valid.length, 3);
        assert.deepEqual(await run({ conversion: "script" }), valid);
    });

    // valid scripts that throw while they run
    const script = (body: string): IBroken => ({
        conversion: "script",
        parameters: { toHomeKit: body, toIOBroker: "return value" },
    });
    const sources: Array<[string, Record<string, unknown>]> = [
        ["ioBroker.State", { inOutFunction: "ioBroker.State", inOutParameters: "Bad.level" }],
        ["ioBroker.State.Defered", { inOutFunction: "ioBroker.State.Defered", inOutParameters: "Bad.level" }],
        ["ioBroker.State.OnlyACK", { inOutFunction: "ioBroker.State.OnlyACK", inOutParameters: "Bad.level" }],
        [
            "ioBroker.MultiState",
            { inOutFunction: "ioBroker.MultiState", inOutParameters: [{ readState: "Bad.level" }] },
        ],
        [
            "ioBroker.homematic.WindowCovering.TargetPosition",
            {
                inOutFunction: "ioBroker.homematic.WindowCovering.TargetPosition",
                inOutParameters: ["Bad.level", "Bad.working"],
            },
        ],
    ];

    for (const [label, source] of sources) {
        it(`a script that throws while running, ${label}: one error, reads fail, a recovered script works again`, async () => {
            const bad = device("Bad", script("return value.toFixed(0);"));
            Object.assign(bad.services[0].characteristics[0], source);
            const run = await start([bad, device("Good")], [], { "Bad.level": null, "Bad.working": false });

            assert.equal(run.published, 1);
            assert.ok(run.connected());
            const brightness = run.get("Bad", "Brightness");
            await assert.rejects(brightness.handleGetRequest(), failure);
            await assert.rejects(brightness.handleGetRequest(), failure);
            const before = brightness.value;
            // a text has no toFixed either, so every change fails
            await run.change("Bad.level", "x");
            await run.change("Bad.level", "y");
            assert.equal(brightness.value, before, "nothing is pushed");
            await run.change("Bad.level", 55);
            // the multi-state function hands over the number as well
            assert.equal(brightness.value, 55);
            assert.equal(await brightness.handleGetRequest(), 55);
            const errors = run.texts("error");
            assert.equal(errors.length, 1, errors.join("\n"));
            assert.match(
                errors[0],
                /^\[Bad\] \[Bad\.Brightness\] the conversion "script" failed for the value .*Please check the conversion and the state it reads/,
            );
            assert.equal(await run.get("Bad", "On").handleGetRequest(), true);
            assert.equal(await run.get("Good", "Brightness").handleGetRequest(), 40);
        });
    }

    it("a script that returns nothing is not a failure", async () => {
        const run = await start([device("Bad", script("return;"))]);
        await run.get("Bad", "Brightness").handleGetRequest();
        assert.deepEqual(run.texts("error"), []);
    });

    it("a script that returns a rejected promise: one log line per direction, nothing written, no unhandled rejection", async () => {
        const unhandled: unknown[] = [];
        const collect = (reason: unknown): void => void unhandled.push(reason);
        // the setup throws on an unhandled rejection; collect them instead, so that the test can report them
        const listeners = process.listeners("unhandledRejection");
        process.removeAllListeners("unhandledRejection");
        process.on("unhandledRejection", collect);
        try {
            const bad = device("Bad", {
                conversion: "script",
                parameters: {
                    toHomeKit: "return Promise.reject(new Error('no network'));",
                    toIOBroker: "return Promise.reject(new Error('no network'));",
                },
            });
            const run = await start([bad, device("Good")]);
            const brightness = run.get("Bad", "Brightness");
            const before = brightness.value;
            await run.change("Bad.level", 55);
            assert.equal(brightness.value, before, "nothing is pushed");
            await assert.rejects(brightness.handleGetRequest(), failure);
            await assert.rejects(brightness.handleGetRequest(), failure);
            await assert.rejects(brightness.handleSetRequest(30), failure);
            await assert.rejects(brightness.handleSetRequest(40), failure);
            await new Promise(resolve => setImmediate(resolve));

            assert.deepEqual(unhandled, []);
            assert.ok(!run.writes.includes("Bad.level"));
            const errors = run.texts("error");
            assert.equal(errors.length, 2, errors.join("\n"));
            assert.match(
                errors[0],
                /^\[Bad\] \[Bad\.Brightness\] the conversion "script" failed for the value .*returns a Promise, which is not supported\./,
            );
            assert.match(
                errors[1],
                /^\[Bad\] \[Bad\.Brightness\] nothing was written to ioBroker: the conversion "script" returns a Promise, which is not supported\./,
            );
            assert.equal(await run.get("Good", "Brightness").handleGetRequest(), 40);
            await run.get("Good", "Brightness").handleSetRequest(30);
            assert.ok(run.writes.includes("Good.level"));
        } finally {
            process.removeListener("unhandledRejection", collect);
            for (const listener of listeners) {
                process.on("unhandledRejection", listener);
            }
        }
    });

    it("a state function without a state: reads and writes fail, one error", async () => {
        const bad = device("Bad");
        delete bad.services[0].characteristics[0].inOutParameters;
        const run = await start([bad]);
        const brightness = run.get("Bad", "Brightness");
        await assert.rejects(brightness.handleGetRequest(), failure);
        await assert.rejects(brightness.handleSetRequest(30), failure);
        await assert.rejects(brightness.handleSetRequest(40), failure);
        const errors = run.texts("error");
        assert.equal(errors.length, 1, errors.join("\n"));
        assert.match(errors[0], /^\[Bad\] \[Bad\.Brightness\] the characteristic could not be set up/);
    });

    for (const [label, service] of [
        ["an empty type", { name: "New", type: "", subType: "", characteristics: [] }],
        [
            "a repeated type without a subtype",
            { name: "New", type: "Lightbulb", subType: "", characteristics: [characteristic("On", "Bad.other")] },
        ],
    ] as Array<[string, unknown]>) {
        it(`a service with ${label} is skipped: the same accessories as without it`, async () => {
            const run = async (extra: unknown[]) => {
                const bad = device("Bad");
                const own = ownDevice();
                const cam = camera();
                for (const node of [bad, own, cam]) {
                    node.services.push(...extra);
                }
                const result = await start([bad, own, device("Good")], [cam]);
                const snapshot = result.all.map(structure);
                const errors = result.texts("error").filter(e => !e.startsWith("config "));
                const connected = result.connected();
                sandbox.restore();
                deinitHAP();
                sandbox = sinon.createSandbox();
                return { snapshot, errors, connected };
            };
            const without = await run([]);
            const withBad = await run([service]);
            assert.ok(withBad.connected);
            assert.deepEqual(withBad.snapshot, without.snapshot);
            assert.equal(withBad.errors.length, 3, withBad.errors.join("\n"));
            for (const name of ["Bad", "Own", "Cam"]) {
                assert.ok(
                    withBad.errors.some(e => e.startsWith(`device "${name}": service "New" `) && e.includes("skipped")),
                );
            }
        });
    }
});

// The bridge switch "folderNamesInHomeKit": only the Name VALUES told to HomeKit change.
import { expect } from "chai";
import fs = require("node:fs");
import * as path from "node:path";
import * as sinon from "sinon";
import debug from "debug";
import { Characteristic, Service, uuid } from "@homebridge/hap-nodejs";
import type { Accessory } from "@homebridge/hap-nodejs";
import { IdentifierCache } from "@homebridge/hap-nodejs/dist/lib/model/IdentifierCache";
import { homeKitDeviceName, withFolderNames } from "../shared/config";
import "../functions/register";
import {
    THomeKitBridge,
    THomeKitIPCamera,
    createFakeLogger,
    loadFixture,
    repoRoot,
    stubHap,
} from "../../test/helpers/helpers";

const CASES: { title: string; folder: unknown; name: string; expected: string }[] = JSON.parse(
    fs.readFileSync(path.join(repoRoot, "test", "fixtures", "folder-name-cases.json"), "utf8"),
);

/** `const` hands out its parameters; every other function is "live": the value of `states`, pushed with push(). */
function createFactory(states: Record<string, unknown> = {}) {
    const listeners: Record<string, ((value: unknown) => void)[]> = {};
    return {
        CreateBinding(config: any, notify: (value: unknown) => void): any {
            const constant = config.inOutFunction === "const";
            const id = String(config.inOutParameters);
            if (!constant) {
                (listeners[id] ??= []).push(notify);
            }
            return {
                conversion: {
                    toHomeKit: (v: unknown) => v,
                    toIOBroker: (v: unknown) => v,
                },
                inOut: {
                    fromIOBroker: (cb: any) => cb(null, constant ? config.inOutParameters : states[id]),
                    toIOBroker: (_v: unknown, cb: any) => cb(),
                },
            };
        },
        push(id: string, value: unknown) {
            states[id] = value;
            (listeners[id] ?? []).forEach(notify => notify(value));
        },
    };
}

const nameChar = (inOutFunction: string, inOutParameters: unknown, extra: any = {}) => ({
    name: "Name",
    enabled: true,
    inOutFunction,
    inOutParameters,
    conversionFunction: "passthrough",
    ...extra,
});
const service = (name: string, subType = "", characteristics: any[] = [], extra: any = {}): any => ({
    type: "Lightbulb",
    name,
    subType,
    characteristics,
    ...extra,
});
const device = (name: string, groupString?: string, extra: any = {}): any => ({
    configType: "customdevice",
    enabled: true,
    name,
    category: 5,
    manufacturer: "",
    model: "",
    serial: "",
    firmware: "",
    availableState: "",
    services: [],
    ...(groupString === undefined ? {} : { groupString }),
    ...extra,
});
const own = { publishAsOwnDevice: true, username: "aa:bb:cc:dd:ee:09", pincode: "234-56-789", port: 0, interface: "" };
const bridgeOf = (devices: any[], extra: any = {}): any => ({
    configType: "bridge",
    ident: "Id",
    name: "Id",
    manufacturer: "",
    model: "",
    serial: "",
    firmware: "",
    username: "3c:a1:7e:52:0b:d4",
    pincode: "123-45-678",
    port: 0,
    interface: "",
    verboseLogging: false,
    devices,
    ...extra,
});

const nameValue = (s: Service): unknown =>
    s.testCharacteristic(Characteristic.Name) ? s.getCharacteristic(Characteristic.Name).value : undefined;
const accessoryName = (a: Accessory): unknown => nameValue(a.getService(Service.AccessoryInformation)!);
const serviceNames = (a: Accessory): unknown[] =>
    a.services.filter(s => s.UUID !== Service.AccessoryInformation.UUID).map(nameValue);

/** Everything about an accessory that HomeKit or the persist files see; the Name values apart. */
function describeAccessory(a: Accessory) {
    const id = (s: Service) => `${s.UUID}/${s.subtype ?? ""}`;
    return {
        identity: {
            displayName: a.displayName,
            UUID: a.UUID,
            services: a.services.map(s => ({
                id: id(s),
                displayName: s.displayName,
                links: s.linkedServices.map(id),
                values: s.characteristics.filter(c => c.UUID !== Characteristic.Name.UUID).map(c => [c.UUID, c.value]),
            })),
        },
        names: a.services.map(nameValue),
    };
}

describe("folder names in the HomeKit name", () => {
    let sandbox: sinon.SinonSandbox;
    let originalDebugLog: any;
    beforeEach(() => {
        sandbox = sinon.createSandbox();
        originalDebugLog = (debug as any).log;
    });
    afterEach(() => {
        sandbox.restore();
        (debug as any).log = originalDebugLog;
    });

    function build(config: any, factory = createFactory()) {
        sandbox.restore();
        sandbox = sinon.createSandbox();
        const hap = stubHap(sandbox);
        const logger = createFakeLogger();
        new THomeKitBridge(config.bridge ?? config, factory, logger);
        for (const cam of config.cameras ?? []) {
            new THomeKitIPCamera(cam, factory, logger);
        }
        const bridge = hap.published[0].accessory as any;
        const all: Accessory[] = [...hap.published.map(p => p.accessory), ...bridge.bridgedAccessories];
        return {
            bridge,
            bridged: bridge.bridgedAccessories as Accessory[],
            published: hap.published,
            all,
            logger,
            factory,
        };
    }
    const run = (devices: any[], on: unknown = true, factory = createFactory()) =>
        build(bridgeOf(devices, on === undefined ? {} : { folderNamesInHomeKit: on }), factory);

    describe("building the name", () => {
        for (const c of CASES) {
            it(`${c.title}: ${c.expected.slice(0, 40)}`, () => {
                expect(withFolderNames(c.folder, c.name)).to.equal(c.expected);
                expect(accessoryName(run([device(c.name, c.folder as string)]).bridged[0])).to.equal(c.expected);
            });
        }
    });

    describe("switch off: exactly as before", () => {
        for (const name of ["b-typical-bridge", "c-camera", "d-legacy-edge"]) {
            it(`${name}`, () => {
                const before = build(loadFixture(name, "v1.expected")).all.map(describeAccessory);
                for (const value of [undefined, false]) {
                    const config = loadFixture(name, "v1.expected");
                    config.bridge.devices.forEach((d: any, i: number) => (d.groupString = `EG/R${i}`));
                    (config.cameras ?? []).forEach((c: any) => (c.groupString = "Cams"));
                    if (value !== undefined) {
                        config.bridge.folderNamesInHomeKit = value;
                    }
                    expect(build(config).all.map(describeAccessory), String(value)).to.deep.equal(before);
                }
            });

            it(`${name}: switched on, only Name values differ`, () => {
                const config = () => {
                    const c = loadFixture(name, "v1.expected");
                    c.bridge.devices.forEach((d: any, i: number) => (d.groupString = `EG/R${i}`));
                    return c;
                };
                const off = build(config()).all.map(describeAccessory);
                const onConfig = config();
                onConfig.bridge.folderNamesInHomeKit = true;
                const on = build(onConfig).all.map(describeAccessory);
                expect(on.map(a => a.identity)).to.deep.equal(off.map(a => a.identity));
                expect(build(config()).all.map(describeAccessory)).to.deep.equal(off);
            });
        }
    });

    it("on, off, moving and renaming a folder only change names; aid, iid and the config hash stay", () => {
        const devices = (folder: string) => [
            device("Licht", folder, {
                hapUuidSeed: "Id:Licht",
                services: [service("Licht", "", [], {}), service("Licht 2", "b", [], { linkTo: "Licht" })],
            }),
            device("Heizung", folder),
        ];
        // the iids are assigned in memory only: HAP would write the cache into ./persist
        const hapOf = (b: any) => {
            b._identifierCache = new IdentifierCache("AA:BB:CC:DD:EE:FF");
            return JSON.stringify(b.internalHAPRepresentation());
        };
        const off = run(devices("EG/Bad"), false);
        const steps = [
            run(devices("EG/Bad")),
            run(devices("EG/Bad"), false),
            run(devices("EG/Bad")),
            run(devices("OG/Bad")),
            run(devices("Oben/Bad")),
        ];
        sandbox.stub(IdentifierCache.prototype, "save");
        const hash = hapOf(off.bridge);
        for (const step of steps) {
            expect(step.all.map(a => describeAccessory(a).identity)).to.deep.equal(
                off.all.map(a => describeAccessory(a).identity),
            );
            expect(hapOf(step.bridge)).to.equal(hash);
        }
        expect(steps.map(s => accessoryName(s.bridged[0]))).to.deep.equal([
            "EG / Bad / Licht",
            "Licht",
            "EG / Bad / Licht",
            "OG / Bad / Licht",
            "Oben / Bad / Licht",
        ]);
        expect(serviceNames(steps[0].bridged[0])).to.deep.equal(["EG / Bad / Licht", "EG / Bad / Licht 2"]);
        expect(serviceNames(steps[1].bridged[0])).to.deep.equal(["Licht", "Licht 2"]);
        expect(accessoryName(steps[0].bridge)).to.equal("Id");
    });

    it("keeps the suffix of pinned and unpinned namesakes, leaves own devices and disabled ones alone", () => {
        const devices = [
            device("Lampe", "EG", { hapUuidSeed: "Id:Lampe" }),
            device("Lampe", "OG", { hapUuidSeed: "Id:Lampe_1" }),
            device("Licht", "EG"),
            device("Licht", "OG"),
            device("Licht", "DG", { enabled: false }),
            device("Licht", "Flur", { hapUuidSeed: "yahka-random-1" }),
            device("Kopie", "A", { hapUuidSeed: "Id:Kopie" }),
            device("Kopie", "B", { hapUuidSeed: "Id:Kopie" }),
            device("Solo", "EG", { ...own, services: [service("Solo")] }),
        ];
        const off = run(devices, false);
        const on = run(devices);
        expect(on.bridged.map(accessoryName)).to.deep.equal([
            "EG / Lampe",
            "OG / Lampe_1",
            "EG / Licht",
            "OG / Licht_1",
            "Flur / Licht",
            "A / Kopie",
            "B / Kopie_1",
        ]);
        expect(on.bridged.map(a => a.UUID)).to.deep.equal(off.bridged.map(a => a.UUID));
        expect(on.bridged[0].UUID).to.equal(uuid.generate("Id:Lampe"));
        const solo = on.published[1].accessory;
        expect(accessoryName(solo)).to.equal("Solo");
        expect(serviceNames(solo)).to.deep.equal(["Solo"]);

        // the preview of the editor says the same, device by device
        const bridged = devices.filter(d => d.enabled !== false && !d.publishAsOwnDevice);
        expect(bridged.map(d => homeKitDeviceName(devices, d, "Id"))).to.deep.equal(on.bridged.map(accessoryName));
        // a disabled device: the name it would get once enabled
        expect(homeKitDeviceName(devices, devices[4], "Id")).to.equal("DG / Licht_2");
    });

    it("cameras are published as before", () => {
        const config = loadFixture("c-camera", "v1.expected");
        config.cameras.forEach((c: any) => (c.groupString = "EG"));
        const off = build(config);
        config.bridge.folderNamesInHomeKit = true;
        const on = build(config);
        const cameras = (b: typeof on) => b.published.slice(1).map(p => describeAccessory(p.accessory));
        expect(cameras(on)).to.not.be.empty;
        expect(cameras(on)).to.deep.equal(cameras(off));
    });

    describe("services", () => {
        const names = (services: any[], factory = createFactory(), deviceName = "Licht") =>
            serviceNames(run([device(deviceName, "EG", { services })], true, factory).bridged[0]);

        it("get the folders only when named like the device", () => {
            expect(
                names([
                    service("Licht", "a"),
                    service("Licht 2", "b"),
                    service("Lichterkette", "c"),
                    service("Fenster", "d"),
                    service("licht", "e"),
                ]),
            ).to.deep.equal(["EG / Licht", "EG / Licht 2", "Lichterkette", "Fenster", "licht"]);
        });

        it("with characters HomeKit does not allow", () => {
            expect(
                names([service("Licht 💡", "a"), service("Licht (rot)", "b"), service("Fenster 🪟", "c")]),
            ).to.deep.equal(["EG / Licht", "EG / Licht rot", "Fenster"]);
            expect(names([service("Lampe 💡", "a")], createFactory(), "Lampe 💡")).to.deep.equal(["EG / Lampe"]);
        });

        it("a constant Name characteristic follows the same rule", () => {
            const chars = (value: unknown, extra: any = {}) => [nameChar("const", value, extra)];
            expect(
                names([
                    service("Licht", "a", chars("Licht")),
                    service("Anders", "b", chars("Licht 3")),
                    service("Licht", "c", chars("Fenster")),
                    service("Licht 4", "d", chars("Lichterkette")),
                    service("Licht 5", "f", [nameChar("const", "Fenster", { enabled: false })]),
                ]),
            ).to.deep.equal(["EG / Licht", "EG / Licht 3", "Fenster", "Lichterkette", "EG / Licht 5"]);
        });

        it("a constant name is the same on a get request", async () => {
            const acc = run([device("Licht", "EG", { services: [service("x", "", [nameChar("const", "Licht")])] })])
                .bridged[0];
            expect(await acc.services[1].getCharacteristic(Characteristic.Name).handleGetRequest()).to.equal(
                "EG / Licht",
            );
        });

        it("a device in no folder is exactly as before", () => {
            const devices = [
                device("Licht 💡", "", {
                    services: [service("Licht 💡"), service("x", "b", [nameChar("const", "Licht 💡")])],
                }),
            ];
            const off = run(devices, false);
            const on = run(devices);
            expect(on.all.map(describeAccessory)).to.deep.equal(off.all.map(describeAccessory));
            expect(on.logger.messages.info).to.deep.equal(off.logger.messages.info);
        });
    });
});

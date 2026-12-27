/**
 * Equal names in different folders: whatever is created, copied, renamed, moved or disabled, no HomeKit identity moves.
 * Everything runs through the real THomeKitBridge; HAP's publish is stubbed.
 */
import { expect } from "chai";
import sinon from "sinon";
import { afterEach, beforeEach, describe, it } from "mocha";
import debug from "debug";
import { uuid } from "@homebridge/hap-nodejs";
import { createEmptyDevice, createRandomSeed, isNameTaken, uniqueDeviceName } from "../shared/autoconfig";
import { applyItemPatches, moveFolder, renameFolder, sharedIdentityIssues, validateNative } from "../shared/config";
import {
    THomeKitBridge,
    countingBytes,
    createFakeFactory,
    createFakeLogger,
    snapshotPublished,
    stubHap,
} from "../../test/helpers/helpers";

const dev = (name: string, extra: any = {}): any => ({
    configType: "customdevice",
    enabled: true,
    name,
    category: 8,
    manufacturer: "",
    model: "",
    serial: "",
    firmware: "",
    availableState: "",
    services: [],
    ...extra,
});
const bridgeOf = (devices: any[]): any => ({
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
});
const nativeOf = (devices: any[]): any => ({ configVersion: 1, bridge: bridgeOf(devices), cameras: [] });
const id = (seed: string): string => uuid.generate(seed);

describe("namesakes keep every HomeKit identity", () => {
    let sandbox: sinon.SinonSandbox;
    let originalDebugLog: any;
    const random = countingBytes(500);
    beforeEach(() => {
        sandbox = sinon.createSandbox();
        originalDebugLog = (debug as any).log;
    });
    afterEach(() => {
        sandbox.restore();
        (debug as any).log = originalDebugLog;
    });

    /** [display name, UUID] of every bridged accessory */
    function run(devices: any[]): Array<[string, string]> {
        sandbox.restore();
        sandbox = sinon.createSandbox();
        const hap = stubHap(sandbox);
        new THomeKitBridge(bridgeOf(JSON.parse(JSON.stringify(devices))), createFakeFactory(), createFakeLogger());
        return snapshotPublished(hap.published[0]).bridgedAccessories.map((a: any) => [a.displayName, a.UUID]);
    }
    const added = (devices: any[], name: string, folder: string): any => {
        const res = createEmptyDevice(nativeOf(devices), name, folder, { random });
        if (res.ok === false) {
            throw new Error(res.error);
        }
        return res.added[0];
    };

    /** what the admin's duplicate does for the identity: a fresh seed instead of the source's */
    const copyOf = (source: any, extra: any): any => ({
        ...source,
        hapUuidSeed: createRandomSeed("Id", random, []),
        ...extra,
    });

    const unpinned = dev("Heizung", { groupString: "EG/Bad" });

    it("an existing unpinned device keeps its identity with new namesakes before and after it", () => {
        const fresh = added([unpinned], "Heizung", "OG/Bad");
        expect(fresh.name).to.equal("Heizung");
        expect(run([unpinned])).to.deep.equal([["Heizung", id("Id:Heizung")]]);
        expect(run([fresh, unpinned])).to.deep.equal([
            ["Heizung", id(fresh.hapUuidSeed)],
            ["Heizung", id("Id:Heizung")],
        ]);
        expect(run([unpinned, fresh])).to.deep.equal([
            ["Heizung", id("Id:Heizung")],
            ["Heizung", id(fresh.hapUuidSeed)],
        ]);
    });

    it('pinned namesakes in different folders are all "Heizung" (no "_1")', () => {
        const a = dev("Heizung", { groupString: "EG", hapUuidSeed: "Id:Heizung" });
        const b = added([a], "Heizung", "OG");
        const c = added([a, b], "Heizung", "");
        expect(run([a, b, c])).to.deep.equal([
            ["Heizung", id("Id:Heizung")],
            ["Heizung", id(b.hapUuidSeed)],
            ["Heizung", id(c.hapUuidSeed)],
        ]);
    });

    it("enabling, disabling, renaming and moving folders change no UUID of pinned devices", () => {
        const a = dev("Heizung", { groupString: "EG/Bad", hapUuidSeed: "Id:Heizung" });
        const b = added([a], "Heizung", "OG/Bad");
        const uuids = (devices: any[]) => run(devices).map(([, u]) => u);
        const both = [id("Id:Heizung"), id(b.hapUuidSeed)];
        expect(uuids([a, b])).to.deep.equal(both);
        expect(uuids([{ ...a, enabled: false }, b])).to.deep.equal([both[1]]);
        expect(uuids([a, { ...b, enabled: false }])).to.deep.equal([both[0]]);

        const inputs = [a, b].map((item, i) => ({ key: String(i), item }));
        const items = (patches: any[]) => applyItemPatches(inputs, patches).map(x => x.item);
        // both folders end up in one (two "Heizung" in the same folder): identities stay
        const merged = items(moveFolder(inputs, ["OG", "Bad"], ["EG"]));
        expect(merged.map((d: any) => d.groupString)).to.deep.equal(["EG/Bad", "EG/Bad"]);
        expect(uuids(merged)).to.deep.equal(both);
        expect(uuids(items(renameFolder(inputs, ["EG"], "Keller")))).to.deep.equal(both);
        expect(uuids([{ ...a, name: "Ofen" }, b])).to.deep.equal(both);
    });

    describe("names are unique within one folder only", () => {
        const native = nativeOf([
            dev("Licht", { groupString: "EG / Bad" }),
            dev("Aus", { groupString: "EG/Bad", enabled: false }),
            dev("Eigen", { groupString: "EG/Bad", publishAsOwnDevice: true }),
            dev("Oben"),
        ]);
        native.cameras = [{ enabled: true, name: "Cam", groupString: "EG/Bad" }];

        it("same folder (normalised path), disabled and own devices included", () => {
            expect(uniqueDeviceName(native, "Licht", "EG/Bad")).to.equal("Licht 2");
            expect(uniqueDeviceName(native, "Licht", " eg//BAD/")).to.equal("Licht 2");
            expect(isNameTaken(native, "Aus", "EG/Bad")).to.equal(true);
            expect(isNameTaken(native, "Eigen", "EG/Bad")).to.equal(true);
            expect(isNameTaken(native, "Oben", "")).to.equal(true);
        });

        it("a parent folder, a subfolder and the top level are other folders", () => {
            expect(uniqueDeviceName(native, "Licht", "EG")).to.equal("Licht");
            expect(uniqueDeviceName(native, "Licht", "EG/Bad/Dusche")).to.equal("Licht");
            expect(uniqueDeviceName(native, "Licht", "")).to.equal("Licht");
            expect(uniqueDeviceName(native, "Oben", "EG")).to.equal("Oben");
        });

        it("cameras and seeds reserve nothing", () => {
            const pinned = nativeOf([dev("Lampe", { hapUuidSeed: "Id:Küche" })]);
            expect(isNameTaken(native, "Cam", "EG/Bad")).to.equal(false);
            expect(isNameTaken(pinned, "Küche", "")).to.equal(false);
        });
    });

    describe("duplicate-device-name is per folder", () => {
        const duplicates = (devices: any[]) =>
            validateNative(nativeOf(devices)).filter(i => i.code === "duplicate-device-name");

        it("warns for the same folder only and names it", () => {
            expect(
                duplicates([dev("Licht", { groupString: "EG" }), dev("Licht", { groupString: "OG" }), dev("Licht")]),
            ).to.deep.equal([]);
            const [issue] = duplicates([
                dev("Licht", { groupString: "EG/Bad" }),
                dev("X"),
                dev("Licht", { groupString: " eg/bad" }),
            ]);
            expect(issue.severity).to.equal("warn");
            expect(issue.params).to.deep.equal({ device: "Licht", count: 2, folder: "EG/Bad" });
            expect(issue.target).to.deep.equal({ list: "devices", index: 0, field: "name", related: [0, 2] });
            expect(issue.message).to.contain('in folder "EG/Bad"');
        });

        it("counts disabled and own-published devices of the folder", () => {
            expect(duplicates([dev("Licht"), dev("Licht", { enabled: false })])).to.have.length(1);
            expect(duplicates([dev("Licht", { enabled: false }), dev("Licht", { enabled: false })])).to.have.length(1);
            expect(duplicates([dev("Licht"), dev("Licht", { publishAsOwnDevice: true })])).to.have.length(1);
        });
    });

    describe("shared-name-identity: existing unpinned devices that depend on each other", () => {
        const warnings = (devices: any[]) => sharedIdentityIssues(nativeOf(devices));

        /** what the warning claims: without the first one, the second takes over its identity */
        const takesOver = (devices: any[], first: number, second: number): void => {
            const before = run(devices);
            const after = run(devices.filter((_, i) => i !== first));
            expect(after[second - 1][1]).to.equal(before[first][1]);
        };

        it("two unpinned namesakes, in whichever folder", () => {
            const devices = [dev("Heizung", { groupString: "EG/Bad" }), dev("Heizung")];
            const [issue, ...more] = warnings(devices);
            expect(more).to.deep.equal([]);
            expect(issue).to.deep.include({
                code: "shared-name-identity",
                severity: "warn",
                path: "bridge.devices[1]",
            });
            expect(issue.params).to.deep.equal({
                device: "Heizung",
                folder: "",
                other: "Heizung",
                otherFolder: "EG/Bad",
                otherPinned: 0,
            });
            expect(issue.target).to.deep.equal({ list: "devices", index: 1, field: "name", related: [0, 1] });
            expect(issue.message).to.contain("takes over its identity");
            takesOver(devices, 0, 1);
        });

        it("a pinned owner of the name, wherever it is listed", () => {
            const devices = [dev("X"), dev("X", { hapUuidSeed: "Id:X" })];
            const [issue] = warnings(devices);
            expect(issue.target!.related).to.deep.equal([1, 0]);
            expect(issue.params!.otherPinned).to.equal(1);
            expect(run(devices.slice(0, 1))[0][1]).to.equal(run(devices)[1][1]);
        });

        it("no warning when all namesakes are pinned, random seeds included", () => {
            expect(warnings([dev("A", { hapUuidSeed: "Id:A" }), dev("A", { hapUuidSeed: "Id:A_1" })])).to.deep.equal(
                [],
            );
            const a = dev("A", { hapUuidSeed: "Id:A" });
            expect(warnings([a, added([a], "A", "OG")])).to.deep.equal([]);
        });

        it("no warning when a new or copied device is involved, and none for the existing fixtures", () => {
            const fresh = added([], "Heizung", "OG");
            expect(warnings([fresh, unpinned])).to.deep.equal([]);
            expect(warnings([unpinned, fresh, copyOf(unpinned, {})])).to.deep.equal([]);
            expect(warnings([unpinned])).to.deep.equal([]);
        });

        it("disabled and own-published devices are not involved; nothing is pinned", () => {
            const devices = [dev("A"), dev("A", { enabled: false }), dev("A", { publishAsOwnDevice: true })];
            expect(warnings(devices)).to.deep.equal([]);
            const two = [dev("A"), dev("A")];
            warnings(two);
            expect(two.map(d => d.hapUuidSeed)).to.deep.equal([undefined, undefined]);
        });
    });

    it("logs add the folder to a name only when it is not unique", () => {
        stubHap(sandbox);
        const logger = createFakeLogger();
        const lights = { name: "L1", type: "Lightbulb", subType: "", characteristics: [] };
        const off = { ...lights, name: "Aus", enabled: false };
        new THomeKitBridge(
            bridgeOf([
                dev("Heizung", { groupString: "EG/Bad", hapUuidSeed: "a", services: [off] }),
                dev("Heizung", { hapUuidSeed: "b" }),
                dev("Flur", { groupString: "EG", hapUuidSeed: "c", services: [off] }),
            ]),
            createFakeFactory(),
            logger,
        );
        const all = [...logger.messages.info, ...logger.messages.debug].join("\n");
        expect(all).to.contain("adding Heizung (EG/Bad) with UUID");
        expect(all).to.contain("adding Heizung (top level) with UUID");
        expect(all).to.contain("[Heizung (EG/Bad)] service Aus is disabled");
        expect(all).to.contain("adding Flur with UUID");
        expect(all).to.contain("[Flur] service Aus is disabled");
    });
});

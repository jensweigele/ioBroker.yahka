/**
 * Identity rules (binding): applying proposals only ever appends; existing HomeKit identities never change.
 */
import * as fs from "node:fs";
import * as path from "node:path";
import { expect } from "chai";
import sinon = require("sinon");
import debug from "debug";
import { uuid } from "@homebridge/hap-nodejs";
import { OBJECT_FIXTURES, detectAll, loadObjects } from "../../../test/helpers/autoconfig.detect";
import { applyProposals, createEmptyDevice, isNameTaken, propose, uniqueDeviceName } from ".";
import type { IProposal, TApplyResult } from ".";
import {
    THomeKitBridge,
    countedSeed,
    countingBytes,
    createFakeFactory,
    createFakeLogger,
    deepFreeze,
    loadFixture,
    normalizeForGolden,
    repoRoot,
    snapshotPublished,
    stubHap,
} from "../../../test/helpers/helpers";

function allProposals(): IProposal[] {
    return OBJECT_FIXTURES.flatMap(name => {
        const objects = loadObjects(name);
        return propose(
            detectAll(objects).flatMap(d => d.controls),
            objects,
        );
    }).filter(p => p.services.length > 0 && p.missing.length === 0);
}

function okOf(r: TApplyResult): Extract<TApplyResult, { ok: true }> {
    if (r.ok === false) {
        throw new Error(r.error);
    }
    return r;
}

const random = countingBytes(1000);

const golden = (name: string): any =>
    JSON.parse(fs.readFileSync(path.join(repoRoot, "test", "fixtures", "golden", `${name}.identity.json`), "utf8"));

describe("autoconfig: identity rules (apply)", () => {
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

    function build(native: any) {
        sandbox.restore();
        sandbox = sinon.createSandbox();
        const hap = stubHap(sandbox);
        const logger = createFakeLogger();
        new THomeKitBridge(native.bridge, createFakeFactory(), logger);
        return {
            published: hap.published.map(snapshotPublished),
            warnings: logger.messages.warn,
            errors: logger.messages.error,
        };
    }

    for (const fixture of ["b-typical-bridge", "d-legacy-edge"]) {
        describe(`${fixture} (v1)`, () => {
            const proposals = allProposals();
            const native = deepFreeze(loadFixture(fixture, "v1.expected"));
            const res = okOf(applyProposals(native, proposals, { random }));
            const before = native.bridge.devices;

            it("the existing devices are the same references in the same order, new devices are appended", () => {
                expect(res.native.bridge!.devices.length).to.equal(before.length + proposals.length);
                before.forEach((d: any, i: number) => expect(res.native.bridge!.devices[i]).to.equal(d));
                expect(res.added).to.have.length(proposals.length);
                expect(res.native.bridge!.devices.slice(before.length)).to.deep.equal(res.added);
                // the rest of native is carried over
                expect(res.native.cameras).to.equal(native.cameras);
                expect(res.native.bridge!.username).to.equal(native.bridge.username);
            });

            it("new devices are ordinary pinned devices", () => {
                for (const d of res.added) {
                    expect(d).to.include({
                        configType: "customdevice",
                        enabled: true,
                        publishAsOwnDevice: false,
                        firmware: "",
                    });
                    expect(d.hapUuidSeed).to.match(/^[^:]+:[0-9a-f]{8}$/);
                }
                expect(res.added.map(d => d.availableState)).to.deep.equal(
                    proposals.map(x => x.availability?.state ?? ""),
                );
                const names = res.added.map(d => d.name);
                expect(new Set(names).size).to.equal(names.length);
            });

            it("golden identity output of the existing accessories is unchanged; new UUIDs come from the pinned seeds", () => {
                const out = build(JSON.parse(JSON.stringify(res.native)));
                const expected = golden(fixture);
                const exp = normalizeForGolden(expected.published);
                const got = normalizeForGolden(out.published);
                // the bridge keeps its identity and its old accessories, in order
                const oldCount = exp[0].bridgedAccessories.length;
                expect(got[0].bridgedAccessories.slice(0, oldCount)).to.deep.equal(exp[0].bridgedAccessories);
                expect({ ...got[0], bridgedAccessories: undefined, services: got[0].services }).to.deep.equal({
                    ...exp[0],
                    bridgedAccessories: undefined,
                });
                // everything published besides the bridge (own devices, cameras) is untouched
                expect(got.slice(1)).to.deep.equal(exp.slice(1));
                const added = got[0].bridgedAccessories.slice(oldCount);
                expect(added.map((a: any) => a.UUID)).to.deep.equal(res.added.map(d => uuid.generate(d.hapUuidSeed!)));
                expect(added.map((a: any) => a.displayName)).to.deep.equal(res.added.map(d => d.name));
                expect(out.errors).to.deep.equal([]);
            });
        });
    }

    describe("names", () => {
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
        const nativeOf = (devices: any[], ident = "Id"): any => ({
            configVersion: 1,
            bridge: { configType: "bridge", ident, name: ident, devices },
        });
        const proposal = (name: string): IProposal => {
            const objects = loadObjects("shelly-plus1-relay");
            const p = propose(
                detectAll(objects).flatMap(d => d.controls),
                objects,
            ).find(x => x.key.endsWith("|main"));
            return { ...p!, name };
        };

        it('a name that collides with a DISABLED device becomes "<name> 2"; enabling the old device afterwards moves no UUID', () => {
            const native = nativeOf([dev("Flur", { enabled: false })]);
            const res = okOf(applyProposals(native, [proposal("Flur")], { random: countingBytes() }));
            expect(res.added[0].name).to.equal("Flur 2");
            // the service names follow the final device name
            expect(res.added[0].services[0].name).to.equal("Flur 2");
            expect(res.added[0].hapUuidSeed).to.equal(countedSeed(1));
            const enabledLater: any = JSON.parse(JSON.stringify(res.native));
            enabledLater.bridge.devices[0].enabled = true;
            const { published } = build(enabledLater);
            expect(published[0].bridgedAccessories.map((a: any) => [a.displayName, a.UUID])).to.deep.equal([
                ["Flur", uuid.generate("Id:Flur")],
                ["Flur 2", uuid.generate(countedSeed(1))],
            ]);
            // and with the old device still disabled, the new one has the same UUID
            expect(build(res.native).published[0].bridgedAccessories.map((a: any) => a.UUID)).to.deep.equal([
                uuid.generate(countedSeed(1)),
            ]);
        });

        it('suggests "<name> 2", "<name> 3"; seeds and "<name>_<n>" forms do not count', () => {
            const native = nativeOf([
                dev("A"),
                dev("Lampe", { hapUuidSeed: "Id:Küche" }),
                dev("Lampe_1", { hapUuidSeed: "Id:Lampe_1" }),
            ]);
            expect(uniqueDeviceName(native, "Neu", "")).to.equal("Neu");
            expect(uniqueDeviceName(native, "A", "")).to.equal("A 2");
            expect(uniqueDeviceName(native, "Küche", "")).to.equal("Küche"); // only a seed of another device
            expect(isNameTaken(native, "A_1", "")).to.equal(false);
            expect(uniqueDeviceName(nativeOf([dev("A"), dev("A 2")]), "A", "")).to.equal("A 3");
        });

        it("fails with bridge-ident-missing", () => {
            expect(
                applyProposals({ configVersion: 1, bridge: { devices: [] } } as any, [proposal("X")], { random }),
            ).to.deep.equal({ ok: false, error: "bridge-ident-missing" });
        });
    });
    describe("New device modal paths: one appended device, pinned seed, folder in groupString", () => {
        const nativeOf = (devices: any[], ident = "Id"): any => ({
            configVersion: 1,
            bridge: { configType: "bridge", ident, name: ident, devices },
        });
        const dev = (name: string, extra: any = {}): any => ({
            configType: "customdevice",
            enabled: true,
            name,
            ...extra,
        });

        it("createEmptyDevice: blank device, unique within its folder", () => {
            const native = deepFreeze(nativeOf([dev("A"), dev("A 2"), dev("B", { hapUuidSeed: "Id:Küche" })]));
            const res = okOf(createEmptyDevice(native, "A", "", { random: countingBytes() }));
            expect(res.added[0]).to.deep.include({
                configType: "customdevice",
                enabled: true,
                name: "A 3",
                category: 1,
                groupString: "",
                publishAsOwnDevice: false,
                hapUuidSeed: countedSeed(1),
                services: [],
            });
            expect(okOf(createEmptyDevice(native, "A", "EG", { random })).added[0].name).to.equal("A");
            expect(okOf(createEmptyDevice(native, "  ", "", { random })).added[0].name).to.equal("New device");
            expect(res.native.bridge!.devices.slice(0, 3)).to.deep.equal(native.bridge.devices);
            expect(res.native.bridge!.devices[0]).to.equal(native.bridge.devices[0]);
        });
    });
});

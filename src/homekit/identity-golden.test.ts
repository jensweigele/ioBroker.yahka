import { expect } from "chai";
import sinon = require("sinon");
import debug from "debug";
import { uuid } from "@homebridge/hap-nodejs";
import type { Accessory } from "@homebridge/hap-nodejs";
import {
    THomeKitBridge,
    THomeKitIPCamera,
    createFakeFactory,
    createFakeLogger,
    expectGolden,
    loadFixture,
    makeTempDir,
    snapshotPublished,
    startAdapter,
    stubHap,
} from "../../test/helpers/helpers";

describe("identity golden (HAP 2.0.2, v0 fixtures)", () => {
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

    function buildDirect(fixtureName: string, variant: "v0" | "v1.expected" = "v0") {
        const hap = stubHap(sandbox);
        const config = loadFixture(fixtureName, variant);
        const logger = createFakeLogger();
        const factory = createFakeFactory();
        new THomeKitBridge(config.bridge, factory, logger);
        for (const cam of config.cameras ?? []) {
            new THomeKitIPCamera(cam, factory, logger);
        }
        return {
            published: hap.published.map(snapshotPublished),
            warnings: logger.messages.warn,
            errors: logger.messages.error,
        };
    }

    it("a-fresh (through the adapter first-run path, rng fixed to 0.5)", async () => {
        const hap = stubHap(sandbox);
        await startAdapter(loadFixture("a-fresh"), makeTempDir(), 0, () => 0.5);
        const published = hap.published.map(snapshotPublished);
        expect(hap.published).to.have.length(1);
        // A NEW install gets the CIAO advertiser and a random valid PIN, instead of
        // avahi and 123-45-678. Everything else (UUID, name, username, port, services) must still match the 1.1.6 golden.
        expect(published[0].publish.advertiser).to.equal("ciao");
        expect(published[0].publish.pincode).to.match(/^\d{3}-\d{2}-\d{3}$/);
        expect(published[0].publish.pincode).to.not.equal("123-45-678");
        published[0].publish.advertiser = "avahi";
        published[0].publish.pincode = "123-45-678";
        expectGolden("a-fresh", { published });
    });

    for (const name of ["b-typical-bridge", "c-camera", "d-legacy-edge"]) {
        it(`${name}`, () => {
            expectGolden(name, buildDirect(name));
        });
    }

    // the migrated fixtures (with pinned hapUuidSeed and dual-written advertiser) must produce byte-identical identities
    for (const name of ["b-typical-bridge", "c-camera", "d-legacy-edge"]) {
        it(`${name} (migrated v1): identical to the same golden file`, () => {
            expectGolden(name, buildDirect(name, "v1.expected"));
        });
    }

    describe("_n collision rule (only enabled, bridged devices already added count)", () => {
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
        const own = {
            publishAsOwnDevice: true,
            username: "aa:bb:cc:dd:ee:09",
            pincode: "234-56-789",
            port: 0,
            interface: "",
        };
        const run = (devices: any[]) => {
            const hap = stubHap(sandbox);
            const bridgeConfig: any = {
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
            };
            new THomeKitBridge(bridgeConfig, createFakeFactory(), createFakeLogger());
            return hap.published.map(snapshotPublished);
        };

        it('a disabled "X" before an enabled "X": the enabled one keeps the unsuffixed UUID', () => {
            const bridge = run([dev("X", { enabled: false }), dev("X")])[0];
            expect(bridge.bridgedAccessories.map((a: Accessory) => [a.displayName, a.UUID])).to.deep.equal([
                ["X", uuid.generate("Id:X")],
            ]);
        });

        it('an own device "Y" keeps its UUID before a bridged "Y" with a stored seed', () => {
            const published = run([dev("Y", own), dev("Y", { hapUuidSeed: "Id:Y" })]);
            expect([published[1].displayName, published[1].UUID]).to.deep.equal(["Y", uuid.generate("Id:Y")]);
        });

        it('quirk: two own devices named "Z" get identical UUIDs', () => {
            const published = run([dev("Z", own), dev("Z", { ...own, username: "aa:bb:cc:dd:ee:0a" })]);
            const own1 = published[1];
            const own2 = published[2];
            expect(own1.displayName).to.equal("Z");
            expect(own2.displayName).to.equal("Z");
            expect(own1.UUID).to.equal(uuid.generate("Id:Z"));
            expect(own2.UUID).to.equal(own1.UUID);
        });
    });

    describe("pinned hapUuidSeed", () => {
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
        const run = (devices: any[]) => {
            sandbox.restore();
            sandbox = sinon.createSandbox();
            const hap = stubHap(sandbox);
            const logger = createFakeLogger();
            const bridgeConfig: any = {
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
            };
            new THomeKitBridge(bridgeConfig, createFakeFactory(), logger);
            return {
                acc: snapshotPublished(hap.published[0]).bridgedAccessories.map((a: any) => [a.displayName, a.UUID]),
                logger,
            };
        };
        const id = (seed: string) => uuid.generate(seed);

        it("enable-after-migration: a device that was disabled at migration cannot take the pinned UUID of its namesake", () => {
            // migration pinned only the second "X" (the first was disabled); it is enabled now and listed first
            const { acc } = run([dev("X"), dev("X", { hapUuidSeed: "Id:X" })]);
            expect(acc).to.deep.equal([
                ["X_1", id("Id:X_1")],
                ["X", id("Id:X")],
            ]);
        });

        it("reorder: pinned identities follow the device, not the position", () => {
            const a = dev("A", { hapUuidSeed: "Id:A" });
            const b = dev("A", { hapUuidSeed: "Id:A_1" });
            expect(run([a, b]).acc).to.deep.equal([
                ["A", id("Id:A")],
                ["A_1", id("Id:A_1")],
            ]);
            expect(run([b, a]).acc).to.deep.equal([
                ["A_1", id("Id:A_1")],
                ["A", id("Id:A")],
            ]);
        });

        it("copied device: a duplicate seed falls back to the legacy derivation with a warning", () => {
            const { acc, logger } = run([dev("A", { hapUuidSeed: "Id:A" }), dev("A", { hapUuidSeed: "Id:A" })]);
            expect(acc).to.deep.equal([
                ["A", id("Id:A")],
                ["A_1", id("Id:A_1")],
            ]);
            expect(logger.messages.warn.some(m => /already in use/.test(m))).to.equal(true);
        });
    });
});

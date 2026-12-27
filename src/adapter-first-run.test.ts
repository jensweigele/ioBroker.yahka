import * as path from "node:path";
import { afterEach, beforeEach, describe, it } from "mocha";
import { expect } from "chai";
import sinon = require("sinon");
import debug from "debug";
import { deinitHAP, loadFixture, makeTempDir, startAdapter, stubHap } from "../test/helpers/helpers";

describe("first run initialization (TIOBrokerAdapter)", () => {
    let sandbox: sinon.SinonSandbox;
    let originalDebugLog: any;
    beforeEach(() => {
        sandbox = sinon.createSandbox();
        originalDebugLog = (debug as any).log;
    });
    afterEach(() => {
        deinitHAP();
        sandbox.restore();
        (debug as any).log = originalDebugLog;
    });

    async function start(config: any, instance = 0, dataDir = makeTempDir(), rng?: () => number) {
        const hap = stubHap(sandbox);
        const mock = await startAdapter(config, dataDir, instance, rng);
        return { ...mock, hap, dataDir };
    }

    it("firstTimeInitialized=false: generates identity defaults and persists once (single full write, v1)", async () => {
        const config: any = { firstTimeInitialized: false, bridge: { devices: [] } };
        const { persisted, set, hap } = await start(config, 3);
        const native = persisted();
        expect(set.calledOnce).to.equal(true);
        expect(set.firstCall.args[0]).to.equal("system.adapter.yahka.3");
        expect(native.configVersion).to.equal(1);
        expect(native.firstTimeInitialized).to.equal(true);
        expect(native.bridge.ident).to.equal("Yahka-3");
        expect(native.bridge.name).to.equal("Yahka-3");
        expect(native.bridge.serial).to.equal("Yahka-3");
        expect(native.bridge.username).to.match(/^([0-9a-f]{2}:){5}[0-9a-f]{2}$/);
        expect(native.bridge.pincode).to.match(/^\d{3}-\d{2}-\d{3}$/);
        expect(native.bridge.port).to.equal(0);
        expect(native.bridge.verboseLogging).to.equal(false);
        expect(native.bridge.advertiser).to.equal("ciao");
        expect(native.bridge.useCiaoAdvertiser).to.equal(true);
        expect(native.bridge.useLegacyAdvertiser).to.equal(false);
        expect(native.cameras).to.deep.equal([]);
        // the bridge is published with the freshly generated identity
        expect(hap.published).to.have.length(1);
        expect(hap.published[0].info.username).to.equal(native.bridge.username);
        expect(hap.published[0].info.pincode).to.equal(native.bridge.pincode);
        expect(hap.published[0].info.advertiser).to.equal("ciao");
        expect(hap.published[0].accessory.displayName).to.equal("Yahka-3");
    });

    it("firstTimeInitialized=true v1: config is left untouched, nothing persisted", async () => {
        // fixture b without devices: the mock ioBroker has no states, and a Homematic dimmer throws on a missing state
        const config = loadFixture("b-typical-bridge", "v1.expected");
        config.bridge.devices = [];
        const before = JSON.parse(JSON.stringify(config));
        const { set } = await start(config);
        expect(set.called).to.equal(false);
        expect(config).to.deep.equal(before);
    });

    it("initHAP is called with <dataDir>/yahka.<instance>.hapdata", async () => {
        const dataDir = makeTempDir();
        const { hap } = await start({ firstTimeInitialized: false, bridge: { devices: [] } }, 2, dataDir);
        expect(hap.setCustomStoragePath.calledOnceWithExactly(path.join(dataDir, "yahka.2.hapdata"))).to.equal(true);
    });

    it("hapInited is set by initHAP, so unload (deinitHAP) restores debug.log and sets info.connection=false", async () => {
        // changed on purpose: the characterization tests had locked the 1.1.6 quirk (hapInited never true, unload a no-op)
        const { adapter } = await start({ firstTimeInitialized: false, bridge: { devices: [] } });
        const patchedLog = (debug as any).log;
        expect(patchedLog).to.not.equal(originalDebugLog);
        await new Promise<void>(resolve => (adapter as any).unloadHandler(resolve));
        expect((debug as any).log).to.equal(originalDebugLog);
        expect(adapter.setStateAsync.lastCall.args).to.deep.equal(["info.connection", { val: false, ack: true }]);
    });
});

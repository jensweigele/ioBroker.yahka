import { afterEach, beforeEach, describe, it } from "mocha";
import { expect } from "chai";
import sinon from "sinon";
import { spawn, type ChildProcess } from "node:child_process";
import { Accessory, Bridge, Characteristic, HAPStorage, Service, uuid } from "@homebridge/hap-nodejs";
import { importHAPCommunityTypesAndFixes } from "./homekit/community-types";
import { YahkaServiceInitializer } from "./homekit/service";
import type { IHomeKitBridgeBinding, IHomeKitBridgeBindingFactory, IInOutChangeNotify } from "./lib/interfaces";
import {
    TIOBrokerAdapter,
    createAdapterMock,
    THomeKitIPCamera,
    createFakeLogger,
    deinitHAP,
    initHAP,
    loadFixture,
    makeTempDir,
    startAdapter,
    stubHap,
} from "../test/helpers/helpers";

importHAPCommunityTypesAndFixes();

/** Binding that holds a value like an ioBroker state; records writes. */
function makeFactory(initial: any) {
    const state = {
        value: initial,
        writes: [] as any[],
        notify: undefined as IInOutChangeNotify | undefined,
    };
    const factory: IHomeKitBridgeBindingFactory = {
        CreateBinding(_config, notify): IHomeKitBridgeBinding {
            state.notify = notify;
            return {
                conversion: { toHomeKit: (v: unknown) => v, toIOBroker: (v: unknown) => v },
                inOut: {
                    fromIOBroker: cb => cb(null, state.value),
                    toIOBroker: (v, cb) => {
                        state.writes.push(v);
                        state.value = v;
                        cb();
                    },
                },
            };
        },
    };
    return { state, factory };
}

function setup(initial: any) {
    const { state, factory } = makeFactory(initial);
    const init = new YahkaServiceInitializer(factory, createFakeLogger());
    const acc = new Accessory("Test", uuid.generate("runtime"));
    init.initServices(acc, [
        {
            name: "Switch",
            type: "Switch",
            subType: "",
            characteristics: [
                {
                    name: "On",
                    enabled: true,
                    inOutFunction: "x",
                    inOutParameters: "x",
                    conversionFunction: "passthrough",
                },
            ],
        },
    ]);
    const characteristic = acc.getService(Service.Switch)!.getCharacteristic(Characteristic.On);
    return { state, characteristic };
}

describe("HAP onGet / onSet handlers", () => {
    it("round trip: set writes to ioBroker once, get reads the ioBroker value", async () => {
        const { state, characteristic } = setup(false);
        await characteristic.handleSetRequest(true);
        expect(state.writes).to.deep.equal([true]);
        state.value = false; // changed in ioBroker behind our back
        expect(await characteristic.handleGetRequest()).to.equal(false);
        state.value = true;
        expect(await characteristic.handleGetRequest()).to.equal(true);
    });

    it("a value pushed from ioBroker updates HomeKit and does not call inOut.toIOBroker", async () => {
        const { state, characteristic } = setup(false);
        await new Promise(r => setImmediate(r));
        state.notify!(true);
        expect(characteristic.value).to.equal(true);
        expect(state.writes).to.deep.equal([]);
    });
});

describe("camera shutdown (#516)", () => {
    const children: ChildProcess[] = [];
    afterEach(() => children.forEach(c => c.kill("SIGKILL")));
    const alive = (pid: number) => {
        try {
            process.kill(pid, 0);
            return true;
        } catch {
            return false;
        }
    };

    it("kills every ffmpeg child (two sessions) within the grace period", async function () {
        this.timeout(10000);
        const camera = new THomeKitIPCamera(
            { enabled: false } as any,
            { CreateBinding: () => null },
            createFakeLogger(),
            {},
        );
        for (const id of ["s1", "s2"]) {
            const child = spawn(process.execPath, ["-e", "setInterval(()=>{},1e3)"], { stdio: "ignore" });
            children.push(child);
            (camera as any).ongoingSessions[id] = { localVideoPort: 0, process: child };
        }
        await new Promise(r => setTimeout(r, 300)); // let both start
        const pids = children.map(c => c.pid!);
        expect(pids.every(alive)).to.equal(true);
        const started = Date.now();
        await camera.shutdown(2000);
        expect(Date.now() - started).to.be.lessThan(2500);
        expect(pids.some(alive)).to.equal(false);
    });

    it("escalates to SIGKILL after the grace period when SIGTERM is ignored", async function () {
        this.timeout(10000);
        const camera = new THomeKitIPCamera(
            { enabled: false } as any,
            { CreateBinding: () => null },
            createFakeLogger(),
        );
        const child = spawn(
            process.execPath,
            ["-e", "process.on('SIGTERM',()=>{});console.log('up');setInterval(()=>{},1e3)"],
            { stdio: ["ignore", "pipe", "ignore"] },
        );
        children.push(child);
        await new Promise(r => child.stdout.once("data", r));
        (camera as any).ongoingSessions.s1 = { localVideoPort: 0, process: child };
        await camera.shutdown(500);
        expect(alive(child.pid!)).to.equal(false);
        // Windows has no signals: SIGTERM already ends the process there
        expect(child.signalCode).to.equal(process.platform === "win32" ? "SIGTERM" : "SIGKILL");
    });
});

describe("adapter runtime", () => {
    let sandbox: sinon.SinonSandbox;
    beforeEach(() => (sandbox = sinon.createSandbox()));
    afterEach(() => {
        deinitHAP();
        sandbox.restore();
    });

    const connectionValues = (adapter: any): boolean[] =>
        (adapter.setStateAsync as sinon.SinonStub)
            .getCalls()
            .filter(c => c.args[0] === "info.connection")
            .map(c => (c.args[1] as { val: boolean }).val);

    it("info.connection: false first, true once the bridge is published, false on unload", async () => {
        stubHap(sandbox);
        const config = loadFixture("b-typical-bridge", "v1.expected");
        config.bridge.devices = [];
        const { adapter } = await startAdapter(config, makeTempDir());
        expect(connectionValues(adapter)).to.deep.equal([false, true]);
        await new Promise<void>(resolve => void (adapter as any).unloadHandler(resolve));
        expect(connectionValues(adapter)).to.deep.equal([false, true, false]);
    });

    it("an unload during startup publishes nothing", async () => {
        const hap = stubHap(sandbox);
        const config = loadFixture("b-typical-bridge", "v1.expected");
        config.bridge.devices = [];
        const mock = createAdapterMock(config, 0);
        new TIOBrokerAdapter(mock.adapter as any, makeTempDir());
        const ready = (mock.adapter as any).readyHandler();
        await new Promise<void>(resolve => void (mock.adapter as any).unloadHandler(resolve));
        await ready;
        expect(hap.published).to.have.length(0);
        expect(connectionValues(mock.adapter)).to.not.include(true);
    });

    it("info.connection stays false when publishing fails", async () => {
        const hap = stubHap(sandbox);
        (Bridge.prototype.publish as sinon.SinonStub).callsFake(() => Promise.reject(new Error("boom")));
        void hap;
        const config = loadFixture("b-typical-bridge", "v1.expected");
        config.bridge.devices = [];
        const clock = sandbox.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
        const { adapter } = createAdapterMock(config);
        new TIOBrokerAdapter(adapter as any, makeTempDir());
        void (adapter as any).readyHandler(); // it ends when the bridge is published
        await clock.tickAsync(61_000);
        expect((Bridge.prototype.publish as sinon.SinonStub).callCount).to.equal(3);
        expect(connectionValues(adapter)).to.deep.equal([false]);
    });

    it("HAP console warnings and the advertiser fallback reach the adapter log; without a sink they pass through", () => {
        const sink: string[] = [];
        const origWarn = console.warn;
        const origError = console.error;
        const warnSpy = sandbox.spy();
        const errorSpy = sandbox.spy();
        console.warn = warnSpy;
        console.error = errorSpy;
        try {
            sandbox.stub(HAPStorage, "setCustomStoragePath");
            initHAP(
                "/tmp/none",
                () => {},
                m => sink.push(m),
            );
            console.warn("HAP-NodeJS WARNING: storage");
            console.error(
                '[Cam] The selected advertiser, "avahi", isn\'t available on this platform. Reverting to "ciao"',
            );
            console.error("something else");
            expect(sink).to.have.length(2);
            expect(errorSpy.calledOnceWithExactly("something else")).to.equal(true);
            expect(warnSpy.called).to.equal(false);
        } finally {
            deinitHAP();
            const restored = console.warn;
            console.warn = origWarn;
            console.error = origError;
            expect(restored).to.equal(warnSpy);
        }
    });
});

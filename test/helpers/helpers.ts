/**
 * Shared helpers for the characterization tests.
 */
import fs = require("node:fs");
import * as os from "node:os";
import * as path from "node:path";
import sinon = require("sinon");
import { expect } from "chai";
import { Accessory, Bridge, HAPStorage } from "@homebridge/hap-nodejs";
import { utils } from "@iobroker/testing";
import type { Configuration } from "../../src/shared/config/types";
import type { IHomeKitBridgeBinding, IHomeKitBridgeBindingFactory, ILogger } from "../../src/lib/interfaces";

export const repoRoot = path.resolve(__dirname, "..", "..");

import bridgeModule = require("../../src/homekit/bridge");
import hapRuntimeModule = require("../../src/homekit/hap-runtime");
import cameraModule = require("../../src/homekit/camera");
import portClaimsModule = require("../../src/homekit/port-claims");
import adapterModule = require("../../src/adapter");
export const THomeKitBridge = bridgeModule.THomeKitBridge;
export const initHAP = hapRuntimeModule.initHAP;
export const deinitHAP = hapRuntimeModule.deinitHAP;
export const THomeKitIPCamera = cameraModule.THomeKitIPCamera;
export const TIOBrokerAdapter = adapterModule.TIOBrokerAdapter;

export function loadFixture(name: string, variant: "v0" | "v1.expected" = "v0"): any {
    return JSON.parse(
        fs.readFileSync(path.join(repoRoot, "test", "fixtures", "configs", `${name}.${variant}.json`), "utf8"),
    );
}

export function deepFreeze<T>(value: T): T {
    if (value && typeof value === "object" && !Object.isFrozen(value)) {
        Object.freeze(value);
        for (const key of Object.keys(value)) {
            deepFreeze((value as any)[key]);
        }
    }
    return value;
}

export interface IFakeLogger extends ILogger {
    messages: { debug: string[]; info: string[]; warn: string[]; error: string[] };
}

export function createFakeLogger(): IFakeLogger {
    const messages: IFakeLogger["messages"] = { debug: [], info: [], warn: [], error: [] };
    return {
        messages,
        debug: (m: string) => void messages.debug.push(String(m)),
        info: (m: string) => void messages.info.push(String(m)),
        warn: (m: string) => void messages.warn.push(String(m)),
        error: (m: string) => void messages.error.push(String(m)),
    };
}

export interface IFakeFactory extends IHomeKitBridgeBindingFactory {
    calls: Configuration.ICharacteristicConfig[];
}

/** Fake IHomeKitBridgeBindingFactory: never touches ioBroker, hands out a passthrough binding without a value. */
export function createFakeFactory(): IFakeFactory {
    const calls: Configuration.ICharacteristicConfig[] = [];
    return {
        calls,
        CreateBinding(config: Configuration.ICharacteristicConfig): IHomeKitBridgeBinding {
            calls.push(config);
            return {
                conversion: { toHomeKit: v => v, toIOBroker: v => v },
                inOut: {
                    fromIOBroker: cb => cb(null, undefined),
                    toIOBroker: (_v, cb) => cb(),
                },
            };
        },
    };
}

export interface IPublishRecord {
    accessory: Accessory;
    info: any;
    allowInsecure: any;
}

/** Stubs everything that would touch the network or the disk. */
export function stubHap(sandbox: sinon.SinonSandbox) {
    const published: IPublishRecord[] = [];
    const fake = function (this: Accessory, info: any, allowInsecure?: any) {
        published.push({ accessory: this, info, allowInsecure });
        return Promise.resolve();
    };
    sandbox.stub(Accessory.prototype, "publish").callsFake(fake as any);
    if (Object.prototype.hasOwnProperty.call(Bridge.prototype, "publish")) {
        sandbox.stub(Bridge.prototype, "publish").callsFake(fake as any);
    }
    // every port counts as free: the tests must not open sockets
    sandbox.stub(portClaimsModule.portProbe, "tryListen").resolves(undefined);
    const setCustomStoragePath = sandbox.stub(HAPStorage, "setCustomStoragePath");
    return { published, setCustomStoragePath };
}

export function snapshotAccessory(acc: Accessory) {
    return {
        displayName: acc.displayName,
        UUID: acc.UUID,
        category: acc.category,
        services: acc.services.map(s => ({ UUID: s.UUID, subtype: s.subtype ?? null })),
    };
}

export function snapshotPublished(rec: IPublishRecord) {
    const acc = rec.accessory;
    const result: any = {
        kind: acc instanceof Bridge ? "bridge" : "accessory",
        ...snapshotAccessory(acc),
        publish: {
            username: rec.info.username,
            port: rec.info.port,
            pincode: rec.info.pincode,
            category: rec.info.category,
            advertiser: rec.info.advertiser,
            bind: rec.info.bind,
        },
        allowInsecureRequest: rec.allowInsecure,
    };
    if (acc instanceof Bridge) {
        result.bridgedAccessories = acc.bridgedAccessories.map(snapshotAccessory);
    }
    return result;
}

/** undefined is kept visible in the golden files ("<undefined>"), JSON would silently drop it. */
export function normalizeForGolden(value: any): any {
    return JSON.parse(JSON.stringify(value, (_k, v) => (v === undefined ? "<undefined>" : v)));
}

export function expectGolden(fixtureName: string, actual: any) {
    const file = path.join(repoRoot, "test", "fixtures", "golden", `${fixtureName}.identity.json`);
    const normalized = normalizeForGolden(actual);
    if (!fs.existsSync(file) || process.env.UPDATE_GOLDEN === "1") {
        if (process.env.UPDATE_GOLDEN !== "1") {
            throw new Error(`golden file missing: ${file} (set UPDATE_GOLDEN=1 to create it)`);
        }
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file, `${JSON.stringify(normalized, null, 2)}\n`, "utf8");
        return;
    }
    expect(normalized).to.deep.equal(JSON.parse(fs.readFileSync(file, "utf8")));
}

export function createAdapterMock(config: any, instance = 0) {
    const mocks = utils.unit.createMocks({ name: "yahka", instance, config });
    const adapter = mocks.adapter as any;
    // the testing mock would write into its in-memory DB; we only want to observe what is persisted
    const instanceObject: any = {
        _id: `system.adapter.yahka.${instance}`,
        type: "instance",
        common: {},
        native: config,
    };
    const get = sinon.stub().callsFake(() => Promise.resolve(JSON.parse(JSON.stringify(instanceObject))));
    const set = sinon.stub().callsFake((_id: string, obj: any) => {
        instanceObject.native = JSON.parse(JSON.stringify(obj.native));
        return Promise.resolve({ id: _id });
    });
    // the testing mock has no adapter timers; use the real ones
    adapter.setTimeout = (cb: () => void, ms: number) => setTimeout(cb, ms);
    adapter.clearTimeout = (t: any) => clearTimeout(t);
    adapter.setStateAsync = sinon.stub().resolves();
    adapter.getForeignObjectAsync = get;
    adapter.setForeignObjectAsync = set;
    adapter.extendForeignObject.reset();
    adapter.extendForeignObjectAsync = sinon
        .stub()
        .rejects(new Error("extendForeignObject must not be used (array merge)"));

    /** the native object as persisted by the adapter (undefined when nothing was written) */
    const persisted = (): any => (set.called ? set.lastCall.args[1].native : undefined);
    return { ...mocks, get, set, persisted };
}

/** Starts the adapter against a mocked ioBroker and waits for the (async) startup to finish. */
export async function startAdapter(config: any, dataDir: string, instance = 0, rng?: () => number) {
    const mock = createAdapterMock(config, instance);
    new TIOBrokerAdapter(mock.adapter as any, dataDir, rng);
    await (mock.adapter as any).readyHandler();
    return mock;
}

export function makeTempDir(prefix = "yahka-test-"): string {
    return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

/** Deterministic stand-in for the secure random generator: every call returns other bytes. */
export function countingBytes(start = 0): ((length: number) => Uint8Array) & { calls: () => number } {
    let calls = 0;
    const random = (length: number) => {
        const bytes = new Uint8Array(length);
        bytes[length - 1] = start + ++calls;
        return bytes;
    };
    return Object.assign(random, { calls: () => calls });
}

/** The seed that the n-th call of `countingBytes()` leads to. */
export const countedSeed = (n: number): string => `Id:${n.toString(16).padStart(8, "0")}`;

/**
 * Swapping a device: B takes over A's `hapUuidSeed`. Which accessory number (aid) and service and characteristic
 * numbers (iid) HomeKit gets then. Everything runs through the real THomeKitBridge and HAP's identifier cache, on
 * the loopback interface and a temporary storage directory.
 */
import * as fs from "node:fs";
import { expect } from "chai";
import { after, before, describe, it } from "mocha";
import { AccessoryEventTypes, HAPStorage, uuid } from "@homebridge/hap-nodejs";
import type { Accessory } from "@homebridge/hap-nodejs";
import {
    THomeKitBridge,
    createFakeFactory,
    createFakeLogger,
    deinitHAP,
    initHAP,
    makeTempDir,
} from "../../test/helpers/helpers";

const characteristic = (name: string): any => ({
    name,
    enabled: true,
    inOutFunction: "const",
    inOutParameters: "0",
    conversionFunction: "passthrough",
});
const service = (type: string, characteristics: string[], name = "Power"): any => ({
    name,
    type,
    subType: "",
    characteristics: characteristics.map(characteristic),
});
const dev = (name: string, seed: string, services: any[]): any => ({
    configType: "customdevice",
    enabled: true,
    name,
    category: 8,
    manufacturer: "",
    model: "",
    serial: "",
    firmware: "",
    availableState: "",
    hapUuidSeed: seed,
    services,
});

interface IIds {
    uuid: string;
    aid: number;

    /** iid per service and per characteristic, by their display names */
    iids: Record<string, number>;
}

describe("swapping a device by taking over its HomeKit-ID", function () {
    this.timeout(30000);
    const dirs: string[] = [];
    before(() => deinitHAP());
    after(() => {
        deinitHAP();
        for (const dir of dirs) {
            fs.rmSync(dir, { recursive: true, force: true });
        }
    });

    function newStorage(): string {
        const dir = makeTempDir("yahka-swap-");
        dirs.push(dir);
        return dir;
    }

    /** One adapter start with these devices: publish, read the numbers, stop. */
    async function start(dir: string, devices: any[]): Promise<Record<string, IIds>> {
        // HAPStorage keeps the loaded files in a singleton: a restart reads them again
        (HAPStorage as unknown as { INSTANCE: HAPStorage }).INSTANCE = new HAPStorage();
        initHAP(dir, () => undefined);
        const bridge = new THomeKitBridge(
            {
                configType: "bridge",
                ident: "Id",
                name: "Swap Bridge",
                manufacturer: "",
                model: "",
                serial: "",
                firmware: "",
                username: "AA:BB:CC:DD:EE:02",
                pincode: "031-45-154",
                port: 0,
                interface: "127.0.0.1",
                verboseLogging: false,
                advertiser: "ciao",
                useCiaoAdvertiser: true,
                useLegacyAdvertiser: false,
                devices: JSON.parse(JSON.stringify(devices)),
            } as any,
            createFakeFactory(),
            createFakeLogger(),
        );
        const hapBridge: any = (bridge as any).bridgeObject;
        await new Promise<void>((resolve, reject) => {
            const timer = setTimeout(() => reject(new Error("bridge was not advertised in time")), 20000);
            (hapBridge as Accessory).once(AccessoryEventTypes.ADVERTISED, () => {
                clearTimeout(timer);
                resolve();
            });
        });
        const result: Record<string, IIds> = {};
        for (const accessory of hapBridge.bridgedAccessories) {
            const iids: Record<string, number> = {};
            for (const s of accessory.services) {
                iids[s.constructor.name] = s.iid;
                for (const c of s.characteristics) {
                    iids[`${s.constructor.name}.${c.constructor.name}`] = c.iid;
                }
            }
            result[accessory.displayName] = { uuid: accessory.UUID, aid: accessory.aid, iids };
        }
        await bridge.shutdown();
        return result;
    }

    const lamp = [service("Lightbulb", ["On", "Brightness"])];
    const other = dev("Other", "other-id", [service("Switch", ["On"])]);
    const a = dev("Old", "taken-id", lamp);

    it("same service type and subtype: same UUID, aid and iids (name and service name do not matter)", async () => {
        const dir = newStorage();
        const first = (await start(dir, [a, other])).Old;
        const b = dev("New", "taken-id", [service("Lightbulb", ["On", "Brightness"], "Another name")]);
        const swapped = (await start(dir, [other, b])).New;
        expect(first.uuid).to.equal(uuid.generate("taken-id"));
        expect(swapped).to.deep.equal(first);
    });

    it('a start in between without the old device: a new aid and new numbers (hence "save once")', async () => {
        const dir = newStorage();
        const first = (await start(dir, [a, other])).Old;
        await start(dir, [other]);
        const late = (await start(dir, [other, dev("New", "taken-id", lamp)])).New;
        expect(late.uuid).to.equal(first.uuid);
        expect(late.aid).to.be.greaterThan(first.aid);
    });
});

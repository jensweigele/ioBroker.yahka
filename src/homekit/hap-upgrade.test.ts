/**
 * HAP-NodeJS checks: hap-meta regeneration, duplicate-UUID logging and pairing preservation
 * (a hapdata directory written by HAP 2.0.2 must survive loading, publish, unpublish and restart under the installed version).
 */
import * as fs from "node:fs";
import * as path from "node:path";
import { expect } from "chai";
import { after, describe, it } from "mocha";
import type { Accessory } from "@homebridge/hap-nodejs";
import { AccessoryEventTypes, HAPStorage, Characteristic, Service } from "@homebridge/hap-nodejs";
import { importHAPCommunityTypesAndFixes } from "./community-types";
import type { THapCharacteristicRegistry, THapServiceRegistry } from "../lib/interfaces";
import { generateMetaDataDictionary } from "./meta-generator";
import {
    THomeKitBridge,
    createFakeFactory,
    createFakeLogger,
    initHAP,
    makeTempDir,
    repoRoot,
} from "../../test/helpers/helpers";

describe("HAP-NodeJS", () => {
    describe("hap-meta regeneration", () => {
        it("has at least 88 services and 318 characteristics, including every Community type", () => {
            importHAPCommunityTypesAndFixes();
            const meta = generateMetaDataDictionary();
            expect(Object.keys(meta.services).length).to.be.at.least(88);
            expect(Object.keys(meta.characteristics).length).to.be.at.least(318);

            const communityChars = Object.keys(meta.characteristics).filter(k => k.startsWith("Community: "));
            const communityServices = Object.keys(meta.services).filter(k => k.startsWith("Community: "));
            expect(communityChars).to.have.length(60);
            expect(communityServices).to.have.length(13);
            for (const name of communityChars) {
                expect((Characteristic as unknown as THapCharacteristicRegistry)[name], name).to.not.equal(undefined);
            }
            for (const name of communityServices) {
                expect((Service as unknown as THapServiceRegistry)[name], name).to.not.equal(undefined);
            }
        });
    });

    it("hap-meta leaves out Apple's iOS 27 camera and HAP's internal flags", () => {
        importHAPCommunityTypesAndFixes();
        const { services, characteristics } = generateMetaDataDictionary();
        expect(Service).to.have.property("CameraCapabilities");
        expect(services).to.not.have.property("CameraCapabilities");
        expect(services).to.include.keys("CameraOperatingMode", "CameraRTPStreamManagement");
        expect(Object.values(characteristics).filter(c => c.uuid.startsWith("000080"))).to.deep.equal([]);
        expect(services.MotionSensor.characteristics).to.not.have.property("MotionEnabled");
        expect(characteristics.SetupEndpoints.properties).to.not.have.any.keys("transient", "sensitive");
    });

    describe("hap-meta of community services", () => {
        it("lists the characteristics of the service itself, not only Name", () => {
            importHAPCommunityTypesAndFixes();
            const { characteristics } = generateMetaDataDictionary().services["Community: NotificationService"];
            expect(Object.keys(characteristics)).to.have.members([
                "Community: NotificationCode",
                "Community: NotificationText",
                "Community: LastEventTime",
                "Name",
            ]);
            expect(characteristics["Community: NotificationCode"].optional).to.equal(false);
            expect(characteristics["Community: LastEventTime"].optional).to.equal(true);
        });
    });

    describe("pairing preservation (hapdata written by HAP 2.0.2)", function () {
        this.timeout(30000);
        const fixtureDir = path.join(repoRoot, "test", "fixtures", "hapdata-2.0.2");
        const infoFile = "AccessoryInfo.AABBCCDDEE01.json";
        const dirs: string[] = [];
        after(() => {
            for (const d of dirs) {
                fs.rmSync(d, { recursive: true, force: true });
            }
        });

        const readInfo = (dir: string): Record<string, unknown> =>
            JSON.parse(fs.readFileSync(path.join(dir, infoFile), "utf8")) as Record<string, unknown>;

        function bridgeConfig(): any {
            return {
                configType: "bridge",
                ident: "fixture",
                name: "Fixture Bridge",
                manufacturer: "",
                model: "",
                serial: "",
                firmware: "",
                username: "AA:BB:CC:DD:EE:01",
                pincode: "031-45-154",
                port: 0,
                interface: "127.0.0.1",
                verboseLogging: false,
                advertiser: "ciao",
                useCiaoAdvertiser: true,
                useLegacyAdvertiser: false,
                devices: [
                    {
                        configType: "customdevice",
                        enabled: true,
                        name: "Lamp",
                        category: 5,
                        manufacturer: "",
                        model: "",
                        serial: "",
                        firmware: "",
                        availableState: "",
                        services: [{ name: "Lamp", type: "Lightbulb", subType: "", characteristics: [] }],
                    },
                ],
            };
        }

        async function publishAndStop(): Promise<void> {
            const bridge = new THomeKitBridge(bridgeConfig(), createFakeFactory(), createFakeLogger());
            const hapBridge: Accessory = (bridge as any).bridgeObject;
            await new Promise<void>((resolve, reject) => {
                const timer = setTimeout(() => reject(new Error("bridge was not advertised in time")), 20000);
                hapBridge.once(AccessoryEventTypes.ADVERTISED, () => {
                    clearTimeout(timer);
                    resolve();
                });
            });
            await hapBridge.unpublish();
        }

        it("keeps key material, paired clients, setupID and username across publish, unpublish and a restart", async () => {
            const dir = makeTempDir("yahka-hapdata-");
            dirs.push(dir);
            for (const f of fs.readdirSync(fixtureDir).filter(n => n.endsWith(".json"))) {
                fs.copyFileSync(path.join(fixtureDir, f), path.join(dir, f));
            }
            const before = readInfo(dir);
            expect(before.lastFirmwareVersion).to.equal("2.0.2");
            expect(Object.keys(before.pairedClients as object)).to.have.length(1);
            const namesBefore = fs.readdirSync(dir).sort();
            const cacheFile = path.join(dir, "IdentifierCache.AABBCCDDEE01.json");
            const cacheBefore = JSON.parse(fs.readFileSync(cacheFile, "utf8"));

            for (const run of [1, 2]) {
                // a real restart: HAPStorage caches the loaded files in a singleton, so start with a fresh one
                (HAPStorage as unknown as { INSTANCE: HAPStorage }).INSTANCE = new HAPStorage();
                initHAP(dir, () => undefined);
                await publishAndStop();
                const after = readInfo(dir);
                for (const key of [
                    "displayName",
                    "signSk",
                    "signPk",
                    "pairedClients",
                    "pairedClientsPermission",
                    "setupID",
                    "pincode",
                    "category",
                ]) {
                    expect(after[key], `run ${run}: ${key}`).to.deep.equal(before[key]);
                }
                expect(JSON.parse(fs.readFileSync(cacheFile, "utf8")), `run ${run}: IdentifierCache`).to.deep.equal(
                    cacheBefore,
                );
                expect(fs.readdirSync(dir).sort(), `run ${run}: files`).to.deep.equal(namesBefore);
                expect(
                    fs.readdirSync(dir).filter(n => n.includes(".corrupt-")),
                    `run ${run}: quarantine`,
                ).to.deep.equal([]);
                // HAP writes owner-only since 2.3; Windows has no such permission bits
                if (process.platform !== "win32") {
                    expect(fs.statSync(path.join(dir, infoFile)).mode & 0o077, `run ${run}: mode`).to.equal(0);
                }
            }
        });
    });
});

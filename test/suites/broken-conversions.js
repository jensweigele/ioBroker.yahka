const path = require("node:path");
const fs = require("node:fs");
const { expect } = require("chai");
const { uuid } = require("@homebridge/hap-nodejs");
const { fixture, instanceDataDir, sleep } = require("./helpers");

module.exports = suite => {
    suite("broken conversions", getHarness => {
        it("starts, becomes connected and publishes everything", async function () {
            this.timeout(60000);
            const harness = getHarness();
            const characteristic = (name, extra) => ({
                name,
                enabled: true,
                inOutFunction: "ioBroker.State",
                inOutParameters: `test.0.${name}`,
                ...extra,
            });
            const brokenMap = { conversionFunction: "map" };
            const device = (name, extra, ...broken) => ({
                configType: "customdevice",
                enabled: true,
                name,
                category: 5,
                hapUuidSeed: `Yahka-0:${name}`,
                services: [
                    { name, type: "Lightbulb", subType: "", characteristics: [characteristic("On"), ...broken] },
                ],
                ...extra,
            });
            const native = fixture("b-typical-bridge.v1.expected");
            Object.assign(native.bridge, {
                port: 0,
                advertiser: "ciao",
                useCiaoAdvertiser: true,
                verboseLogging: false,
            });
            native.bridge.devices = [
                device("Good lamp", {}),
                device("Broken map", {}, characteristic("Brightness", brokenMap)),
                device("Broken scale", {}, characteristic("Brightness", { conversionFunction: "scaleInt" })),
                device(
                    "Broken script",
                    {},
                    characteristic("Brightness", {
                        conversionFunction: "script",
                        conversionParameters: { toHomeKit: "return (", toIOBroker: "return value" },
                    }),
                ),
                device(
                    "Failing script",
                    {},
                    characteristic("Brightness", {
                        conversionFunction: "script",
                        conversionParameters: { toHomeKit: "return value.toFixed(0);", toIOBroker: "return value" },
                    }),
                ),
                device("Broken availability", {
                    availableState: "test.0.online",
                    availableStateConversionFunction: "map",
                }),
                device("Empty type", { services: [{ name: "New", type: "", subType: "", characteristics: [] }] }),
                device(
                    "Own lamp",
                    { publishAsOwnDevice: true, username: "aa:bb:cc:00:00:01", pincode: "123-45-678", port: 0 },
                    characteristic("Brightness", brokenMap),
                ),
            ];
            const camera = fixture("c-camera.v1.expected").cameras[0];
            native.cameras = [
                {
                    ...camera,
                    name: "Broken camera",
                    username: "aa:bb:cc:00:00:02",
                    advertiser: "ciao",
                    services: [
                        {
                            name: "Motion",
                            type: "MotionSensor",
                            subType: "",
                            characteristics: [characteristic("MotionDetected", brokenMap)],
                        },
                    ],
                },
            ];
            const object = await harness.dbConnection.getObject("system.adapter.yahka.0");
            object.native = native;
            await harness.dbConnection.setObject(object._id, object);
            // the pairing files show what was published; remove those of earlier runs
            const hapData = `${instanceDataDir}.hapdata`;
            fs.rmSync(hapData, { recursive: true, force: true });

            await harness.startAdapterAndWait(true);
            await sleep(2000);

            const connection = await harness.dbConnection.getState("yahka.0.info.connection");
            expect(connection && connection.val, "info.connection").to.equal(true);
            for (const name of ["Broken map", "Broken scale", "Broken script", "Own lamp", "Broken camera"]) {
                expect(
                    harness.hasLog(new RegExp(`\\[${name}\\] .*could not be set up with the conversion`)),
                    name,
                ).to.equal(true);
            }
            expect(harness.hasLog(/\[Broken availability\] .*could not be created/)).to.equal(true);
            expect(harness.hasLog(/\[Failing script\] .*failed for the value/)).to.equal(true);
            expect(harness.hasLog(/device "Empty type": service "New" has no valid service type/)).to.equal(true);
            const stored = file => fs.readFileSync(path.join(hapData, file), "utf8");
            const identifiers = username => stored(`IdentifierCache.${username.replace(/:/g, "").toUpperCase()}.json`);
            expect(identifiers(native.bridge.username), "the good device on the bridge").to.include(
                uuid.generate("Yahka-0:Good lamp"),
            );
            for (const username of ["aa:bb:cc:00:00:01", "aa:bb:cc:00:00:02"]) {
                expect(identifiers(username)).to.not.equal("");
            }
        });
    });
};

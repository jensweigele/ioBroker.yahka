import { expect } from "chai";
import sinon = require("sinon");
import { MDNSAdvertiser } from "@homebridge/hap-nodejs";
import {
    THomeKitBridge,
    THomeKitIPCamera,
    createFakeFactory,
    createFakeLogger,
    stubHap,
} from "../../test/helpers/helpers";

describe("advertiser selection", () => {
    let sandbox: sinon.SinonSandbox;
    beforeEach(() => (sandbox = sinon.createSandbox()));
    afterEach(() => sandbox.restore());

    const bridgeConfig = (extra: any, devices: any[] = []): any => ({
        configType: "bridge",
        ident: "Yahka-0",
        name: "Yahka-0",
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

    const device = (extra: any): any => ({
        configType: "customdevice",
        enabled: true,
        name: "Own",
        category: 8,
        publishAsOwnDevice: true,
        username: "aa:bb:cc:dd:ee:02",
        pincode: "234-56-789",
        port: 0,
        interface: "",
        services: [],
        ...extra,
    });
    const camera = (extra: any): any =>
        bridgeConfig({
            configType: "ipcamera",
            enabled: true,
            name: "Cam",
            username: "a2:4f:19:c7:3e:88",
            source: "rtsp://x",
            codec: "libx264",
            maxWidth: 1280,
            maxHeight: 720,
            maxFPS: 30,
            ffmpegCommandLine: { stream: [], streamAudio: [], snapshot: [] },
            services: [],
            ...extra,
        });
    /** Publishes a bridge, an own device and a camera and returns what HAP was given, in this order. */
    const publish = (bridge: any, own: any, cam: any) => {
        const hap = stubHap(sandbox);
        new THomeKitBridge(bridgeConfig(bridge, [device(own)]), createFakeFactory(), createFakeLogger());
        new THomeKitIPCamera(camera(cam), createFakeFactory(), createFakeLogger());
        sandbox.restore();
        return hap.published.map(p => p.info);
    };

    it("bridge, own device and camera each use their own setting", () => {
        const { AVAHI, BONJOUR, CIAO } = MDNSAdvertiser;
        const none = {};
        const legacy = { useLegacyAdvertiser: true };
        const ciao = { useCiaoAdvertiser: true };
        expect(publish(none, legacy, ciao).map(i => i.advertiser)).to.deep.equal([AVAHI, BONJOUR, CIAO]);
        expect(publish(legacy, ciao, none).map(i => i.advertiser)).to.deep.equal([BONJOUR, CIAO, AVAHI]);
        expect(publish(ciao, none, legacy).map(i => i.advertiser)).to.deep.equal([CIAO, AVAHI, BONJOUR]);
    });

    it('bind: the interface is passed on; "" becomes undefined for bridge and camera only (quirk)', () => {
        const set = { interface: "192.168.1.10" };
        expect(publish({}, {}, {}).map(i => i.bind)).to.deep.equal([undefined, "", undefined]);
        expect(publish(set, set, set).map(i => i.bind)).to.deep.equal(Array(3).fill("192.168.1.10"));
    });

    describe("v1 read rule at runtime", () => {
        it("matching enum and flags: the enum is used", () => {
            const hap = stubHap(sandbox);
            new THomeKitBridge(
                bridgeConfig({ advertiser: "ciao", useCiaoAdvertiser: true, useLegacyAdvertiser: false }),
                createFakeFactory(),
                createFakeLogger(),
            );
            expect(hap.published[0].info.advertiser).to.equal(MDNSAdvertiser.CIAO);
        });

        it("resolved maps to MDNSAdvertiser.RESOLVED without a warning", () => {
            const hap = stubHap(sandbox);
            const logger = createFakeLogger();
            new THomeKitBridge(
                bridgeConfig({ advertiser: "resolved", useCiaoAdvertiser: false, useLegacyAdvertiser: false }),
                createFakeFactory(),
                logger,
            );
            expect(hap.published[0].info.advertiser).to.equal(MDNSAdvertiser.RESOLVED);
            expect(logger.messages.warn).to.deep.equal([]);
        });
    });
});

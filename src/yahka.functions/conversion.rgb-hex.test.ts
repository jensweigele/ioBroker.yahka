import assert from "node:assert/strict";
import { describe, it } from "mocha";
import "./functions.import";
import { TIoBrokerConversion_RGBHexToHomeKit } from "./conversion.rgb-hex";
import { functionFactory } from "./functions.factory";

const adapter = { log: { debug: () => undefined } } as any;

describe("RGB hex HomeKit conversion", () => {
    it("converts an HTML hex color to HomeKit hue, saturation and brightness", () => {
        const hue = new TIoBrokerConversion_RGBHexToHomeKit(adapter, "hue");
        const saturation = new TIoBrokerConversion_RGBHexToHomeKit(adapter, "saturation");
        const brightness = new TIoBrokerConversion_RGBHexToHomeKit(adapter, "brightness");

        assert.equal(hue.toHomeKit("#ff0000"), 0);
        assert.equal(saturation.toHomeKit("#ff0000"), 100);
        assert.equal(brightness.toHomeKit("#ff0000"), 100);
    });

    it("converts a HomeKit hue update back to an HTML hex color", () => {
        const hue = new TIoBrokerConversion_RGBHexToHomeKit(adapter, "hue");

        hue.toHomeKit("#ff0000");

        assert.equal(hue.toIOBroker(120), "#00ff00");
    });

    it("converts purple with HSV value and round-trips the color from RGB to HomeKit", () => {
        const stateId = "test.rgb.purple";
        const hue = new TIoBrokerConversion_RGBHexToHomeKit(adapter, "hue", stateId);
        const saturation = new TIoBrokerConversion_RGBHexToHomeKit(adapter, "saturation", stateId);
        const brightness = new TIoBrokerConversion_RGBHexToHomeKit(adapter, "brightness", stateId);

        assert.equal(hue.toHomeKit("#8000ff"), 270);
        assert.equal(saturation.toHomeKit("#8000ff"), 100);
        assert.equal(brightness.toHomeKit("#8000ff"), 100);
        assert.equal(hue.toIOBroker(270), "#8000ff");
    });

    it("uses the existing color values when HomeKit omits a brightness update", () => {
        const stateId = "test.rgb.purple-without-brightness";
        const hue = new TIoBrokerConversion_RGBHexToHomeKit(adapter, "hue", stateId);
        const saturation = new TIoBrokerConversion_RGBHexToHomeKit(adapter, "saturation", stateId);

        hue.toHomeKit("#ff0000");
        saturation.toHomeKit("#ff0000");
        hue.toIOBroker(270);

        assert.equal(saturation.toIOBroker(100), "#8000ff");
    });

    it("preserves hue and brightness when HomeKit changes saturation", () => {
        const saturation = new TIoBrokerConversion_RGBHexToHomeKit(adapter, "saturation");

        saturation.toHomeKit("#ff0000");

        assert.equal(saturation.toIOBroker(50), "#ff8080");
    });

    it("shares the current color across characteristics for one state", () => {
        const hue = new TIoBrokerConversion_RGBHexToHomeKit(adapter, "hue", "test.rgb.color");
        const saturation = new TIoBrokerConversion_RGBHexToHomeKit(adapter, "saturation", "test.rgb.color");

        hue.toHomeKit("#ff0000");
        saturation.toHomeKit("#ff0000");
        hue.toIOBroker(120);

        assert.equal(saturation.toIOBroker(50), "#80ff80");
    });

    it("uses the selected ioBroker.State parameter as context without a conversion state parameter", () => {
        const hue = functionFactory.createConversionFunction(adapter, "rgbHexToHomeKitHue", undefined, "test.rgb.factory");
        const saturation = functionFactory.createConversionFunction(
            adapter,
            "rgbHexToHomeKitSaturation",
            undefined,
            "test.rgb.factory",
        );

        hue.toHomeKit("#ff0000");
        saturation.toHomeKit("#ff0000");
        hue.toIOBroker(120);

        assert.equal(saturation.toIOBroker(50), "#80ff80");
    });

    it("combines sequential HomeKit hue, saturation and brightness updates into mixed colors", () => {
        const stateId = "test.rgb.sequential";
        const hue = functionFactory.createConversionFunction(adapter, "rgbHexToHomeKitHue", undefined, stateId);
        const saturation = functionFactory.createConversionFunction(
            adapter,
            "rgbHexToHomeKitSaturation",
            undefined,
            stateId,
        );
        const brightness = functionFactory.createConversionFunction(
            adapter,
            "rgbHexToHomeKitBrightness",
            undefined,
            stateId,
        );

        hue.toHomeKit("#ff0000");
        saturation.toHomeKit("#ff0000");
        brightness.toHomeKit("#ff0000");

        assert.equal(hue.toIOBroker(210), "#0080ff");
        assert.equal(saturation.toIOBroker(50), "#80c0ff");
        assert.equal(brightness.toIOBroker(50), "#406080");
    });

    it("batches simultaneous HomeKit updates before writing and ignores stale state echoes", async () => {
        const stateId = "test.rgb.batched";
        const hue = functionFactory.createConversionFunction(adapter, "rgbHexToHomeKitHue", undefined, stateId);
        const saturation = functionFactory.createConversionFunction(
            adapter,
            "rgbHexToHomeKitSaturation",
            undefined,
            stateId,
        );
        const brightness = functionFactory.createConversionFunction(
            adapter,
            "rgbHexToHomeKitBrightness",
            undefined,
            stateId,
        );
        const writes: string[] = [];
        let finishWrite: (() => void) | undefined;
        let completedCallbacks = 0;
        const writer = (ioValue: string, callback: () => void): void => {
            writes.push(ioValue);
            finishWrite = callback;
        };

        hue.toHomeKit("#ff0000");
        saturation.toHomeKit("#ff0000");
        brightness.toHomeKit("#ff0000");
        hue.toIOBrokerBatched(210, writer, () => completedCallbacks++);
        saturation.toIOBrokerBatched(50, writer, () => completedCallbacks++);
        brightness.toIOBrokerBatched(50, writer, () => completedCallbacks++);

        assert.deepEqual(writes, []);
        assert.equal(hue.toHomeKit("#ff0000"), 210);

        await new Promise<void>(resolve => setImmediate(resolve));

        assert.deepEqual(writes, ["#406080"]);
        assert.equal(completedCallbacks, 0);
        assert.ok(finishWrite);
        finishWrite();
        assert.equal(completedCallbacks, 3);
    });

    it("retains hue and saturation while brightness is zero", () => {
        const hue = new TIoBrokerConversion_RGBHexToHomeKit(adapter, "hue", "test.rgb.black");
        const saturation = new TIoBrokerConversion_RGBHexToHomeKit(adapter, "saturation", "test.rgb.black");
        const brightness = new TIoBrokerConversion_RGBHexToHomeKit(adapter, "brightness", "test.rgb.black");

        hue.toHomeKit("#ff0000");
        saturation.toHomeKit("#ff0000");
        brightness.toHomeKit("#ff0000");
        assert.equal(brightness.toIOBroker(0), "#000000");
        hue.toHomeKit("#000000");
        assert.equal(hue.toIOBroker(240), "#000000");
        saturation.toHomeKit("#000000");
        brightness.toHomeKit("#000000");

        assert.equal(brightness.toIOBroker(100), "#0000ff");
    });

    it("accepts shorthand HTML hex colors", () => {
        const brightness = new TIoBrokerConversion_RGBHexToHomeKit(adapter, "brightness");

        assert.equal(brightness.toHomeKit("#369"), 60);
    });
});
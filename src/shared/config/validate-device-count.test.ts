import { describe, it } from "mocha";
import assert from "node:assert/strict";
import { validateNative } from "./validate";

const bridged = (count: number): any[] => Array.from({ length: count }, (_, i) => ({ name: `D${i}`, enabled: true }));
const found = (devices: any[], cameras: any[] = []) =>
    validateNative({ bridge: { ident: "I", devices }, cameras } as any).filter(i => i.code === "too-many-devices");

describe("more bridged devices than HomeKit takes", () => {
    it("says nothing at 149", () => {
        assert.deepEqual(found(bridged(149)), []);
    });

    it("warns at 150", () => {
        assert.deepEqual(
            found(bridged(150)).map(i => [i.severity, i.path, i.params]),
            [["warn", "bridge.devices", { count: 150, max: 149, over: 1 }]],
        );
    });

    it("counts only what would be published on the bridge", () => {
        const others = [
            { name: "off", enabled: false },
            { name: "own", enabled: true, publishAsOwnDevice: true },
        ];
        const cameras = [{ name: "C", enabled: true }];

        assert.deepEqual(found([...others, ...bridged(149)], cameras), []);
        // a device without the switch is on, as the adapter sees it
        assert.equal(found([...others, ...bridged(149), { name: "no switch" }], cameras)[0].params?.count, 150);
    });
});

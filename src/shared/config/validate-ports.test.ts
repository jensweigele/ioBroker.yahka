import { describe, it } from "mocha";
import assert from "node:assert/strict";
import { validateNative } from "./validate";

const own = (name: string, port: unknown, extra: Record<string, unknown> = {}): any => ({
    name,
    enabled: true,
    publishAsOwnDevice: true,
    port,
    ...extra,
});
const ports = (native: any) => validateNative(native).filter(i => i.code === "duplicate-port");

describe("the same port used twice", () => {
    it("warns for the bridge, own devices and cameras", () => {
        const issues = ports({
            bridge: { port: 47001, devices: [own("A", "47001"), own("B", 47002)] },
            cameras: [{ name: "C", enabled: true, port: 47002 }],
        });

        assert.deepEqual(
            issues.map(i => [i.severity, i.path, i.params?.port, i.params?.other]),
            [
                ["warn", "bridge.devices[0].port", 47001, ""],
                ["warn", "cameras[0].port", 47002, "B"],
            ],
        );
    });

    it("does not count no port, port 0, disabled entries and bridged devices", () => {
        const devices = [
            own("A", 0),
            own("B", 0),
            own("C", ""),
            own("D", ""),
            own("E", 47001, { enabled: false }),
            own("F", 47001, { publishAsOwnDevice: false }),
        ];

        assert.deepEqual(
            ports({ bridge: { port: 47001, devices }, cameras: [{ name: "G", enabled: false, port: 47001 }] }),
            [],
        );
    });
});

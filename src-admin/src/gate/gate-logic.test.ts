import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { CURRENT_CONFIG_VERSION, migrateNative, type INativeConfig } from "@yahka/shared-config";
import { backupFileName, computeMigrationPatch, evaluateGate } from "./gate-logic";

const fixture = (name: string): INativeConfig =>
    JSON.parse(readFileSync(resolve(import.meta.dirname, "../../../test/fixtures/configs", `${name}.json`), "utf8"));

describe("evaluateGate", () => {
    it("fixtures b and c (v0, configured) are outdated", () => {
        expect(evaluateGate(fixture("b-typical-bridge.v0")).kind).toBe("outdated");
        expect(evaluateGate(fixture("c-camera.v0")).kind).toBe("outdated");
    });
    it("v1 fixtures are ready", () => {
        for (const n of ["a-fresh", "b-typical-bridge", "c-camera", "d-legacy-edge"]) {
            expect(evaluateGate(fixture(`${n}.v1.expected`)).kind).toBe("ready");
        }
    });
});

describe("computeMigrationPatch", () => {
    it.each(["b-typical-bridge", "c-camera", "d-legacy-edge"])(
        "%s: applying the patch equals migrate(fixture)",
        name => {
            const v0 = fixture(`${name}.v0`);
            const before = structuredClone(v0);
            const patch = computeMigrationPatch(v0, false);
            expect({ ...v0, ...patch }).toEqual(migrateNative(before, { isFreshInstall: false }).native);
            expect(v0).toEqual(before); // input is never mutated
            expect(patch.configVersion).toBe(CURRENT_CONFIG_VERSION);
        },
    );
    it("fixture a migrates with isFreshInstall", () => {
        const v0 = fixture("a-fresh.v0");
        const patch = computeMigrationPatch(v0, true);
        expect({ ...v0, ...patch }).toEqual(migrateNative(v0, { isFreshInstall: true }).native);
    });
});

describe("backup", () => {
    it("has a stable file name", () => {
        expect(backupFileName(0, 0, new Date("2026-12-10T12:34:56.789Z"))).toBe(
            "yahka.0.native.v0.2026-12-10T12-34-56.json",
        );
    });
});

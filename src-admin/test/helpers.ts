import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { INativeConfig } from "@yahka/shared-config";

export const fixture = (name: string): INativeConfig =>
    JSON.parse(readFileSync(resolve(import.meta.dirname, "../../test/fixtures/configs", `${name}.json`), "utf8"));

/** All v1 fixtures (what the UI loads after the migration). */
export const V1_FIXTURES = [
    "a-fresh.v1.expected",
    "b-typical-bridge.v1.expected",
    "c-camera.v1.expected",
    "d-legacy-edge.v1.expected",
];

/** Deterministic RNG (mulberry32). */
export function seededRng(seed = 1): () => number {
    let a = seed;
    return () => {
        a |= 0;
        a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

export const clone = <T>(value: T): T => structuredClone(value);

// Test helper: runs @iobroker/type-detector with the wizard's options on the object fixtures in
// test/fixtures/objects/ and returns the controls as plain JSON. The detector is a devDependency only; the mapping
// module itself never imports it.
import * as fs from "node:fs";
import * as path from "node:path";
import ChannelDetector from "@iobroker/type-detector";
import { repoRoot } from "./helpers";

export const OBJECT_FIXTURES = [
    "hmip-etrv-2-i9f",
    "hmip-broll",
    "hm-cc-rt-dn",
    "shelly-gen1-25-roller",
    "shelly-plus2pm-cover",
    "shelly-plus1-relay",
] as const;

const dir = path.join(repoRoot, "test", "fixtures", "objects");

const load = (name: string): any => JSON.parse(fs.readFileSync(path.join(dir, `${name}.json`), "utf8"));

export function loadObjects(name: string): Record<string, any> {
    return load(name).objects;
}

//  the state values a fixture declares (id -> value), for the detection that reads a few of them
export function loadValues(name: string): Record<string, unknown> {
    return load(name).values ?? {};
}

//  Detector options of the wizard. A fresh detector per run.
export function detectAll(objects: Record<string, any>): any[] {
    const keys = Object.keys(objects);
    // the detector binary-searches `_keysOptional`: it must be sorted (`_keysOptionalSorted` is a boolean flag)
    const sorted = [...keys].sort();
    const out: any[] = [];
    for (const id of keys) {
        const o = objects[id];
        if (o.type !== "device") {
            continue;
        }
        const controls = new ChannelDetector().detect({
            objects,
            id,
            _keysOptional: sorted,
            _keysOptionalSorted: true,
            ignoreCache: true,
            excludedTypes: ["info" as any],
            ignoreIndicators: ["UNREACH_STICKY"],
            detectParent: true,
        });
        out.push({ id, controls: JSON.parse(JSON.stringify(controls ?? [])) });
    }
    return out;
}

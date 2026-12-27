import { readFileSync } from "node:fs";
import { join } from "node:path";

/** Reads the version of yahka, which HomeKit shows as the firmware of the bridge. `dir` is the folder of main.js. */
export function readAdapterVersion(dir: string): string {
    return JSON.parse(readFileSync(join(dir, "..", "package.json")).toString()).version;
}

/**
 * Creates `build/hap-meta.json`, the list of all HomeKit services and characteristics for the settings page, which
 * cannot load HAP in the browser. Run by `npm run build:meta`.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { importHAPCommunityTypesAndFixes } from "../src/homekit/community-types";
import { Characteristic } from "@homebridge/hap-nodejs";
import { generateMetaDataDictionary } from "../src/homekit/meta-generator";

const outFile = resolve(process.argv[2] ?? "build/hap-meta.json");
importHAPCommunityTypesAndFixes();
const meta = generateMetaDataDictionary();

/** Names for numeric values, for example 1 = "HEAT", so that the settings page can explain them. */
function validValueNames(charName: string): Record<string, string> | undefined {
    const cls = (Characteristic as unknown as Record<string, unknown>)[charName];
    if (typeof cls !== "function") {
        return undefined;
    }
    const names: Record<string, string> = {};
    for (const key of Object.keys(cls)) {
        const value = (cls as unknown as Record<string, unknown>)[key];
        if (typeof value === "number" && /^[A-Z][A-Z0-9_]*$/.test(key) && !(String(value) in names)) {
            names[String(value)] = key;
        }
    }
    return Object.keys(names).length > 0 ? names : undefined;
}
const withNames = (definition: object, charName: string): void => {
    const names = validValueNames(charName);
    if (names) {
        (definition as { validValueNames?: Record<string, string> }).validValueNames = names;
    }
};
for (const [charName, definition] of Object.entries(meta.characteristics)) {
    withNames(definition, charName);
}
for (const service of Object.values(meta.services)) {
    for (const [charName, definition] of Object.entries(service.characteristics)) {
        withNames(definition, charName);
    }
}
mkdirSync(dirname(outFile), { recursive: true });
writeFileSync(outFile, JSON.stringify(meta));
console.log(
    `hap-meta: ${Object.keys(meta.services).length} services, ${Object.keys(meta.characteristics).length} characteristics -> ${outFile}`,
);

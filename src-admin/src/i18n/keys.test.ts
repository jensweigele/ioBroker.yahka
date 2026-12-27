// Guards the texts in src/i18n/<lang>.json. Fails on:
//   - a key used in the source (literally or through a table of dynamicKeys()) that is missing
//   - a label of a HAP service, characteristic or enum value of build/hap-meta.json that is missing
//   - key sets that differ between the languages, empty values, values equal to their key
//   - differing parameters between the languages: named {param} sets and the number of %s
//
// Key discovery is a plain text scan (no AST):
//   1. literal calls  t('...') / t("...")   in src/**/*.{ts,tsx}
//   2. keys the code builds or looks up at runtime, registered in dynamicKeys() below; new tables are added there.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { HAP_FORMATS, HAP_PERMS } from "../ui/help/HapInfo";
import { functionCatalogKeys } from "../lib/conversion";
import { ACCESSORY_CATEGORIES } from "../lib/categories";
import { pickerGroupKeys } from "../lib/pickerGroups";
import { LABELS } from "../ui/AdvertiserSelect";
import { FIELD_DETAIL_IDS, FIELD_TIP_IDS } from "../ui/help/FieldTip";
import { KNOWN_NOTES } from "../ui/newdevice/ProposalPreview";
import { FFMPEG_FIELDS } from "../ui/devices/CameraEditor";
import { FIELDS } from "../ui/params/ScaleConversionEditor";
import { VALIDATION_CODES } from "@yahka/shared-config";
import { VALIDATION_MESSAGE_KEYS } from "../lib/validation";
import { translations } from "../i18n";

const SRC = resolve(import.meta.dirname, "..");
const LANGS = ["en", "de", "ru", "pt", "nl", "fr", "it", "es", "pl", "uk", "zh-cn"];

const I18N = join(SRC, "i18n");

interface IMeta {
    services: Record<string, unknown>;
    characteristics: Record<string, { properties?: { format?: string; perms?: string[] } }>;
}

/** The complete generated metadata: "npm run build:meta" in the repo root. The hap-meta alias is only a stub. */
const REAL_META = JSON.parse(
    readFileSync(resolve(import.meta.dirname, "../../../build/hap-meta.json"), "utf8"),
) as IMeta;

const read = (lang: string): string => readFileSync(join(I18N, `${lang}.json`), "utf8");
const dictionaries: Record<string, Record<string, string>> = Object.fromEntries(
    LANGS.map(lang => [lang, JSON.parse(read(lang)) as Record<string, string>]),
);

/** Keys whose value may equal the key (CONSTANT_CASE / yahka.* keys only). Currently none. */
const ALLOW_VALUE_EQUALS_KEY = new Set<string>();

/**
 * Keys the code passes to t() through variables. New tables are registered here
 * (hap names, function catalog, validation codes).
 */
function dynamicKeys(): Array<[string, string]> {
    const out: Array<[string, string]> = [];
    for (const name of characteristicPropertyNames()) {
        out.push([`CHAR_PROP_${name.toUpperCase()}`, "CharacteristicRow (from HAP metadata)"]);
    }
    for (const label of Object.values(ACCESSORY_CATEGORIES)) {
        out.push([label, "lib/categories.ts ACCESSORY_CATEGORIES"]);
    }
    // validation (lib/validation.ts issueTitle/issueMessage, ui/ValidationPanel, ui/services/ServicePanel)
    for (const code of VALIDATION_CODES) {
        out.push([`yahka.validation.title.${code}`, "lib/validation.ts issueTitle"]);
    }
    for (const key of VALIDATION_MESSAGE_KEYS) {
        out.push([key, "lib/validation.ts VALIDATION_MESSAGE_KEYS"]);
    }
    for (const list of ["bridge", "devices", "cameras"]) {
        out.push([`yahka.validation.otherTab.${list}`, "ValidationPanel other tab"]);
    }
    for (const reason of ["missing", "duplicate"]) {
        out.push([`yahka.validation.subtypeInline.${reason}`, "ServicePanel subtype helper text"]);
    }
    for (const label of Object.values(LABELS)) {
        out.push([label, "AdvertiserSelect LABELS"]);
    }
    for (const [, label] of FIELDS) {
        out.push([label, "ScaleConversionEditor FIELDS"]);
    }
    for (const [, label] of FFMPEG_FIELDS) {
        out.push([label, "CameraEditor FFMPEG_FIELDS"]);
    }
    // human labels of all HAP services and characteristics (lib/hapLabels.ts)
    for (const type of Object.keys(REAL_META.services)) {
        out.push([`yahka.hap.svc.${type}`, "lib/hapLabels.ts serviceLabel"]);
    }
    for (const name of Object.keys(REAL_META.characteristics)) {
        out.push([`yahka.hap.chr.${name}`, "lib/hapLabels.ts characteristicLabel"]);
    }
    // help texts (ui/help/HapInfo.tsx, ui/services/CharacteristicRow.tsx): the enum values of the editors and of the
    // metadata
    const properties = Object.values(REAL_META.characteristics).map(c => c.properties ?? {});
    for (const format of new Set<string>([...HAP_FORMATS, ...properties.flatMap(p => p.format ?? [])])) {
        out.push([`yahka.help.format.${format}`, "ui/help/HapInfo formats"]);
    }
    for (const perm of new Set<string>([...HAP_PERMS, ...properties.flatMap(p => p.perms ?? [])])) {
        out.push([`yahka.help.perm.${perm}`, "ui/help/HapInfo permissions"]);
    }
    for (const property of [...characteristicPropertyNames(), "other"]) {
        out.push([`yahka.help.prop.${property}`, "CharacteristicRow propertyTip"]);
    }
    // function menu (ui/functions/FunctionMenu.tsx): labels, descriptions, group headers from the catalogs
    for (const key of functionCatalogKeys()) {
        out.push([key, "lib/conversion.ts function catalog"]);
    }
    // group headers of the category, service type and custom characteristic pickers (lib/pickerGroups.ts)
    for (const key of pickerGroupKeys()) {
        out.push([key, "lib/pickerGroups.ts picker group headers"]);
    }
    // info tips of the form fields (ui/help/FieldTip.tsx)
    for (const id of FIELD_TIP_IDS) {
        out.push([`yahka.fields.tip.${id}`, "FieldTip FIELD_TIP_IDS"]);
    }
    for (const id of FIELD_DETAIL_IDS) {
        out.push([`yahka.fields.detail.${id}`, "FieldTip FIELD_DETAIL_IDS"]);
    }
    // New device modal (ui/newdevice/ProposalPreview.tsx): notes of the detection and the proposal status
    for (const note of KNOWN_NOTES) {
        out.push([`yahka.newdevice.note.${note}`, "ProposalPreview KNOWN_NOTES"]);
    }
    for (const status of ["ok", "partial", "unsupported"]) {
        out.push([`yahka.newdevice.status.${status}`, "ProposalPreview status chip"]);
    }
    return out;
}

function params(value: string): string {
    const named = [...new Set([...value.matchAll(/\{(\w+)\}/g)].map(m => m[1]))].sort();
    return `named=[${named.join(",")}] %s=${value.split("%s").length - 1}`;
}

function sourceFiles(dir: string): string[] {
    return readdirSync(dir).flatMap(name => {
        const full = join(dir, name);
        if (statSync(full).isDirectory()) {
            return name === "i18n" ? [] : sourceFiles(full);
        }
        return /\.(ts|tsx)$/.test(name) && !/\.test\.tsx?$/.test(name) ? [full] : [];
    });
}

/**
 * Finds the keys passed directly to our t(), such as t("x"). Texts with ${} are skipped, and so is I18n.t(), which also
 * knows the words of the library.
 */
function literalKeys(): Map<string, string> {
    const found = new Map<string, string>();
    const call = /(?<![\w.])t\(\s*(?:'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)")/g;
    for (const file of sourceFiles(SRC)) {
        const text = readFileSync(file, "utf8");
        for (const m of text.matchAll(call)) {
            const key = (m[1] ?? m[2]).replace(/\\(.)/g, "$1");
            found.set(key, file.slice(SRC.length + 1));
        }
    }
    return found;
}

/** Characteristic property names present in the HAP metadata (any depth). */
function characteristicPropertyNames(): string[] {
    const names = new Set<string>();
    const walk = (node: unknown): void => {
        if (!node || typeof node !== "object") {
            return;
        }
        for (const [k, v] of Object.entries(node)) {
            if (k === "properties" && v && typeof v === "object" && !Array.isArray(v)) {
                Object.keys(v).forEach(n => names.add(n));
            }
            walk(v);
        }
    };
    walk(REAL_META);
    // properties the editors offer, also where no characteristic has them
    ["format", "perms", "unit", "minValue", "maxValue", "minStep", "maxLen", "validValues", "adminOnlyAccess"].forEach(
        n => names.add(n),
    );
    return [...names];
}

describe("i18n dictionaries", () => {
    const used = literalKeys();
    for (const [key, where] of dynamicKeys()) {
        used.set(key, where);
    }

    it("has one file per language", () => {
        expect(
            readdirSync(I18N)
                .filter(file => file.endsWith(".json"))
                .sort(),
        ).toEqual(LANGS.map(lang => `${lang}.json`).sort());
        expect(Object.keys(translations).sort()).toEqual([...LANGS].sort());
    });

    it.each(LANGS)("%s contains every key used in src", lang => {
        const missing = [...used]
            .filter(([key]) => !(key in dictionaries[lang]))
            .map(([key, where]) => `${key} (${where})`);
        expect(missing).toEqual([]);
    });

    it.each(LANGS.filter(l => l !== "en"))("%s has exactly the keys of en", lang => {
        expect(Object.keys(dictionaries[lang])).toEqual(Object.keys(dictionaries.en));
    });
    it.each(LANGS)("%s has no empty values", lang => {
        expect(Object.entries(dictionaries[lang]).filter(([, v]) => typeof v !== "string" || v.trim() === "")).toEqual(
            [],
        );
    });

    it.each(LANGS)("%s: no value equals its CONSTANT_CASE or yahka.* key", lang => {
        const offenders = Object.entries(dictionaries[lang]).filter(
            ([k, v]) =>
                (/^[A-Z][A-Z0-9_]+$/.test(k) || k.startsWith("yahka.")) && v === k && !ALLOW_VALUE_EQUALS_KEY.has(k),
        );
        expect(offenders).toEqual([]);
    });

    it.each(LANGS.filter(l => l !== "en"))("%s has the same parameters as en", lang => {
        const diff = Object.keys(dictionaries.en)
            .filter(k => k in dictionaries[lang] && params(dictionaries.en[k]) !== params(dictionaries[lang][k]))
            .map(k => `${k}: en ${params(dictionaries.en[k])} vs ${params(dictionaries[lang][k])}`);
        expect(diff).toEqual([]);
    });

    // Keys that are no literal in the source must be in dynamicKeys(): that list documents them.
    it("every text is used by the page", () => {
        const source = sourceFiles(SRC)
            .map(file => readFileSync(file, "utf8"))
            .join("\n");
        const literal = (key: string): boolean =>
            [`'${key}'`, `"${key}"`, `'${key.replace(/'/g, "\\'")}'`].some(text => source.includes(text));
        expect(Object.keys(dictionaries.en).filter(key => !used.has(key) && !literal(key))).toEqual([]);
    });
});

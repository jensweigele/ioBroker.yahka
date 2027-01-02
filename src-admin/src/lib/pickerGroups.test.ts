import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import hapMeta from "@yahka/hap-meta";
import { ACCESSORY_CATEGORIES } from "./categories";
import { CATEGORY_TABLE, SERVICE_TABLE, type PickerTable } from "./pickerGroups";

const REAL_META_PATH = resolve(import.meta.dirname, "../../../build/hap-meta.json");
const META: { services: Record<string, unknown> } = existsSync(REAL_META_PATH)
    ? JSON.parse(readFileSync(REAL_META_PATH, "utf8"))
    : hapMeta;

function placements(table: PickerTable): string[] {
    return [...table.direct, ...table.groups.flatMap(g => g.ids)];
}

describe("picker group tables", () => {
    it("place every category in exactly one group or as a direct entry, with no empty group", () => {
        const all = placements(CATEGORY_TABLE);
        expect(new Set(all).size).toBe(all.length);
        expect([...all].sort()).toEqual(Object.keys(ACCESSORY_CATEGORIES).sort());
        for (const group of CATEGORY_TABLE.groups) {
            expect(group.ids.length, group.id).toBeGreaterThan(0);
        }
    });

    it("place every service type in exactly one group, with no empty group and no unknown type", () => {
        const all = placements(SERVICE_TABLE);
        expect(new Set(all).size).toBe(all.length);
        for (const group of SERVICE_TABLE.groups) {
            expect(group.ids.length, group.id).toBeGreaterThan(0);
        }
        const known = Object.keys(META.services);
        expect(all.filter(id => !known.includes(id))).toEqual([]);
        if (existsSync(REAL_META_PATH)) {
            expect(known.filter(id => !all.includes(id))).toEqual([]);
        }
    });
});

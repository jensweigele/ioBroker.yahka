import { describe, expect, it } from "vitest";
import { KeyRegistry } from "./keys";
import { addItem, duplicateByKey, removeByKey, setField, updateByKey } from "./tree";

const list = () => [{ name: "A" }, { name: "B" }, { name: "C" }];

describe("KeyRegistry", () => {
    it("gives the same key to the same object and never an index-like key twice", () => {
        const r = new KeyRegistry();
        const items = list();
        const keys = r.sync(items);
        expect(new Set(keys).size).toBe(3);
        expect(r.sync(items)).toEqual(keys);
    });
});

describe("tree reducer (stable keys)", () => {
    it("add appends and never reorders", () => {
        const items = list();
        const next = addItem(items, { name: "D" });
        expect(next.map(i => i.name)).toEqual(["A", "B", "C", "D"]);
        expect(items).toHaveLength(3);
    });

    it("update replaces only the addressed item and the copy keeps the key", () => {
        const r = new KeyRegistry();
        const items = list();
        const [, kb] = r.sync(items);
        const next = updateByKey(r, items, kb, item => setField(item, "name", "B2"));
        expect(next.map(i => i.name)).toEqual(["A", "B2", "C"]);
        expect(items[1].name).toBe("B");
        expect(r.sync(next)[1]).toBe(kb);
    });

    it("duplicate appends a copy with a new key and keeps all other keys", () => {
        const r = new KeyRegistry();
        const items = list();
        const keys = r.sync(items);
        const result = duplicateByKey(r, items, keys[0], source => ({ ...source, name: "A copy" }));
        expect(result.items.map(i => i.name)).toEqual(["A", "B", "C", "A copy"]);
        const after = r.sync(result.items);
        expect(after.slice(0, 3)).toEqual(keys);
        expect(after[3]).toBe(result.key);
        expect(keys).not.toContain(result.key);
    });

    it("delete removes by key and the other keys stay the same", () => {
        const r = new KeyRegistry();
        const items = list();
        const keys = r.sync(items);
        const next = removeByKey(r, items, keys[0]);
        expect(next.map(i => i.name)).toEqual(["B", "C"]);
        expect(r.sync(next)).toEqual([keys[1], keys[2]]);
    });

    it("delete-then-edit hits the right item (index 1 is now C, but the key of C addresses C)", () => {
        const r = new KeyRegistry();
        const items = list();
        const keys = r.sync(items);
        const afterDelete = removeByKey(r, items, keys[0]);
        // the user had selected C (key kc); after the delete C sits at index 1 -> B at index 0
        const edited = updateByKey(r, afterDelete, keys[2], item => setField(item, "name", "C!"));
        expect(edited.map(i => i.name)).toEqual(["B", "C!"]);
    });

    it("setField removes a key for undefined and keeps unknown keys", () => {
        const node = { name: "A", unknown: { deep: true } };
        expect(setField(node, "name", undefined)).toEqual({ unknown: { deep: true } });
        expect(setField(node, "x", 1)).toEqual({ name: "A", unknown: { deep: true }, x: 1 });
    });
});

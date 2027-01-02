import { describe, expect, it } from "vitest";
import { KeyRegistry } from "./keys";
import { updateManyByKey } from "./tree";

describe("updateManyByKey", () => {
    const make = () => [
        { name: "A", groupString: "x", ident: 1 },
        { name: "B", ident: 2 },
        { name: "C", ident: 3 },
    ];

    it("patches several items in one list, keeps keys, order and untouched identity", () => {
        const r = new KeyRegistry();
        const items = make();
        const keys = r.sync(items);
        const next = updateManyByKey(r, items, [
            { key: keys[0], patch: { groupString: "y/z" } },
            { key: keys[2], patch: { treeOrder: 5 } },
        ]);
        expect(next.map(i => i.name)).toEqual(["A", "B", "C"]);
        expect(next[0]).toEqual({ name: "A", groupString: "y/z", ident: 1 });
        expect(next[1]).toBe(items[1]);
        expect(next[2]).toEqual({ name: "C", ident: 3, treeOrder: 5 });
        expect(r.sync(next)).toEqual(keys);
        expect(items[0].groupString).toBe("x");
    });
});

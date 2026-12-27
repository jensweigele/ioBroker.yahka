import { describe, expect, it } from "vitest";
import { buildNavModel, dropTarget, listFolders, reorderTarget, type NavRow } from "./grouping";

const devices = [
    { name: "Zeta", groupString: "EG/Küche" },
    { name: "Alpha", groupString: "eg / küche" },
    { name: "Lampe" },
    { name: "Lampe", groupString: null },
    { name: "Flur", groupString: "EG" },
    { name: "Bad", groupString: "OG/Bad", treeOrder: 20 },
    { name: "Dusche", groupString: "OG/Bad", treeOrder: 10 },
    { groupString: "OG" },
];
const keys = devices.map((_, i) => `k${i}`);
const build = (extra: Partial<Parameters<typeof buildNavModel>[0]> = {}) =>
    buildNavModel({ items: devices, keys, search: "", collapsed: new Set(), ...extra });
const label = (row: NavRow): string => (row.kind === "folder" ? `[${row.id}]` : (row.entry.name ?? "-"));

describe("buildNavModel", () => {
    it("lists folders first at every level, merges spellings case-insensitively, items in stored order", () => {
        const { rows } = build();
        expect(rows.map(label)).toEqual([
            "[eg]",
            "[eg/küche]",
            "Alpha",
            "Zeta",
            "Flur",
            "[og]",
            "[og/bad]",
            "Dusche",
            "Bad",
            "-",
            "Lampe",
            "Lampe",
        ]);
        expect(rows.map(r => r.depth)).toEqual([0, 1, 2, 2, 1, 0, 1, 2, 2, 1, 0, 0]);
        expect(rows.find(r => r.kind === "folder" && r.id === "eg")).toMatchObject({ count: 3, label: "EG" });
    });

    it("collapses folders and shows the empty folders held in state", () => {
        const { rows } = build({
            collapsed: new Set(["eg"]),
            extraFolders: [
                ["Neu", "Leer"],
                ["EG", "Dach"],
            ],
        });
        expect(rows.map(label)).toContain("[eg]");
        expect(rows.map(label)).not.toContain("[eg/küche]");
        const all = build({
            extraFolders: [
                ["Neu", "Leer"],
                ["EG", "Dach"],
            ],
        }).rows.map(label);
        expect(all.slice(0, 3)).toEqual(["[eg]", "[eg/dach]", "[eg/küche]"]);
        expect(all).toContain("[neu/leer]");
    });

    it("marks duplicate names within one folder only", () => {
        const items = [...devices, { name: "Alpha", groupString: "EG" }, { name: "zeta", groupString: "EG/Küche" }];
        const flat = build({ items, keys: items.map((_, i) => `k${i}`) }).rows.flatMap(r =>
            r.kind === "item" && r.entry.duplicate ? [r.entry.name] : [],
        );
        expect(flat.sort()).toEqual(["Lampe", "Lampe"]);
    });

    it("filters by name (ignoring case and spaces), expands everything and keeps only the folders on the way", () => {
        const model = build({ search: "DUS", collapsed: new Set(["og"]) });
        expect(model.searching).toBe(true);
        expect(model.rows.map(label)).toEqual(["[og]", "[og/bad]", "Dusche"]);
        expect(build({ search: "xyz" }).rows).toEqual([]);
    });
});

describe("drop and reorder targets", () => {
    const { root, rows } = build();
    const row = (name: string, n = 0): NavRow => rows.filter(r => label(r) === name)[n];

    it("over a folder: the end of that folder", () => {
        expect(dropTarget(root, row("[eg/küche]"), "before")).toEqual({ path: ["EG", "Küche"] });
    });

    it("over an item: before it, or before its next sibling (the end for the last one)", () => {
        expect(dropTarget(root, row("Alpha"), "before")).toEqual({ path: ["EG", "Küche"], beforeKey: "k1" });
        expect(dropTarget(root, row("Alpha"), "after")).toEqual({ path: ["EG", "Küche"], beforeKey: "k0" });
        expect(dropTarget(root, row("Zeta"), "after")).toEqual({ path: ["EG", "Küche"], beforeKey: undefined });
    });

    it("reorders inside the folder only and stops at the edges", () => {
        expect(reorderTarget(root, "k1", -1)).toBeUndefined();
        expect(reorderTarget(root, "k1", 1)).toEqual({ path: ["EG", "Küche"], beforeKey: undefined });
        expect(reorderTarget(root, "k0", -1)).toEqual({ path: ["EG", "Küche"], beforeKey: "k1" });
    });

    it("lists the folders depth first for the picker", () => {
        expect(listFolders(root).map(f => `${f.depth}:${f.path.join("/")}`)).toEqual([
            "0:EG",
            "1:EG/Küche",
            "0:OG",
            "1:OG/Bad",
        ]);
    });
});

import { expect } from "chai";
import {
    applyItemPatches,
    buildFolderTree,
    canMoveFolder,
    dissolveFolder,
    formatFolderPath,
    isValidFolderName,
    moveFolder,
    moveItem,
    parseFolderPath,
    renameFolder,
} from "./folders";

const mk = (specs: Array<[string, any]>) =>
    specs.map(([name, extra], i) => ({ key: `k${i}`, item: { name, ...extra } }));
const names = (node: { entries: Array<{ name?: string }> }) => node.entries.map(e => e.name);

describe("folders model (pure)", () => {
    it("parses paths for display only", () => {
        expect(parseFolderPath(" EG / Küche//x ")).to.deep.equal(["EG", "Küche", "x"]);
        expect(parseFolderPath(undefined)).to.deep.equal([]);
        expect(parseFolderPath(null)).to.deep.equal([]);
        expect(formatFolderPath(["a", "b"])).to.equal("a/b");
        expect(isValidFolderName("a/b")).to.equal(false);
        expect(isValidFolderName("  ")).to.equal(false);
        expect(isValidFolderName(" ok ")).to.equal(true);
    });

    it("builds a case-insensitive nested tree, folders alphabetical (natural), unordered items by name", () => {
        const items = mk([
            ["c", { groupString: "EG/Küche" }],
            ["a", { groupString: "eg / küche" }],
            ["b", {}],
            ["z", { groupString: "Z10" }],
            ["y", { groupString: "Z2" }],
        ]);
        const root = buildFolderTree(items);
        expect(root.folders.map(f => f.label)).to.deep.equal(["EG", "Z2", "Z10"]);
        expect(root.folders[0].folders[0].label).to.equal("Küche");
        expect(names(root.folders[0].folders[0])).to.deep.equal(["a", "c"]);
        expect(root.entries.map(e => e.key)).to.deep.equal(["k2"]);
    });

    it("ordered items come first, by treeOrder", () => {
        const root = buildFolderTree(
            mk([
                ["a", {}],
                ["b", { treeOrder: 20 }],
                ["c", { treeOrder: 10 }],
            ]),
        );
        expect(names(root)).to.deep.equal(["c", "b", "a"]);
    });

    it("first drop numbers the whole folder, later drops write only the moved item (midpoint)", () => {
        let items = mk([
            ["a", {}],
            ["b", {}],
            ["c", {}],
        ]);
        let patches = moveItem(items, "k2", [], "k0");
        expect(patches.map(p => [p.key, p.patch.treeOrder]).sort()).to.deep.equal([
            ["k0", 20],
            ["k1", 30],
            ["k2", 10],
        ]);
        items = applyItemPatches(items, patches);
        expect(names(buildFolderTree(items))).to.deep.equal(["c", "a", "b"]);
        patches = moveItem(items, "k1", [], "k0");
        expect(patches).to.deep.equal([{ key: "k1", patch: { treeOrder: 15 } }]);
        items = applyItemPatches(items, patches);
        expect(names(buildFolderTree(items))).to.deep.equal(["c", "b", "a"]);
        expect(moveItem(items, "k2", [], null)).to.deep.equal([{ key: "k2", patch: { treeOrder: 30 } }]);
        expect(moveItem(items, "k0", [], "k2")).to.deep.equal([{ key: "k0", patch: { treeOrder: 0 } }]);
        // a drop where the item already is writes nothing
        expect(moveItem(items, "k1", [], "k1")).to.deep.equal([]);
        expect(moveItem(items, "k0", [], null)).to.deep.equal([]);
        expect(moveItem(items, "k2", [], "k1")).to.deep.equal([]);
        expect(
            moveItem(
                mk([
                    ["a", {}],
                    ["b", {}],
                ]),
                "k0",
                [],
                "k1",
            ),
        ).to.deep.equal([]); // unordered: no renumbering
    });

    it("a move into another folder writes the normalized path with the existing spelling; the root writes an empty string", () => {
        const items = mk([
            ["a", { groupString: "x" }],
            ["b", { groupString: "EG / Küche" }],
        ]);
        expect(moveItem(items, "k0", ["eg", "KÜCHE"])).to.deep.equal([
            { key: "k1", patch: { treeOrder: 10 } },
            { key: "k0", patch: { groupString: "EG/Küche", treeOrder: 20 } },
        ]);
        expect(moveItem(items, "k0", [" New ", "Sub"])).to.deep.equal([
            { key: "k0", patch: { groupString: "New/Sub" } },
        ]);
        expect(moveItem(items, "k0", [])).to.deep.equal([{ key: "k0", patch: { groupString: "" } }]);
        expect(moveItem(items, "nope", [])).to.deep.equal([]);
    });

    it("a no-op position in the same folder does not rewrite groupString", () => {
        const items = mk([
            ["a", { groupString: " x " }],
            ["b", { groupString: "x", treeOrder: 1 }],
        ]);
        const p = moveItem(items, "k0", ["x"], null);
        expect(p.every(x => x.patch.groupString === undefined)).to.equal(true);
    });

    it("renames a folder prefix at any depth in one patch list, other items untouched", () => {
        const items = mk([
            ["a", { groupString: "EG/Küche" }],
            ["b", { groupString: "eg" }],
            ["c", { groupString: "OG" }],
            ["d", {}],
        ]);
        const patches = renameFolder(items, ["EG"], "Erdgeschoss");
        expect(patches).to.deep.equal([
            { key: "k0", patch: { groupString: "Erdgeschoss/Küche" } },
            { key: "k1", patch: { groupString: "Erdgeschoss" } },
        ]);
        expect(renameFolder(items, ["EG"], "a/b")).to.deep.equal([]);
        expect(renameFolder(items, ["EG"], "EG")).to.deep.equal([]);
        expect(renameFolder(items, [], "x")).to.deep.equal([]);
    });

    it("dissolves a folder: items and sub folders move up one level", () => {
        const items = mk([
            ["a", { groupString: "EG/Küche" }],
            ["b", { groupString: "EG" }],
            ["c", { groupString: "EG/Küche/Herd" }],
            ["d", { groupString: "OG" }],
        ]);
        const next = applyItemPatches(items, dissolveFolder(items, ["EG", "Küche"]));
        expect(next.map(x => x.item.groupString)).to.deep.equal(["EG", "EG", "EG/Herd", "OG"]);
        const top = applyItemPatches(items, dissolveFolder(items, ["EG"]));
        expect(top.map(x => x.item.groupString)).to.deep.equal(["Küche", "", "Küche/Herd", "OG"]);
    });

    it("moves a folder with everything below it: only the groupString prefix changes, siblings sharing a prefix do not", () => {
        const items = mk([
            ["a", { groupString: "EG/Küche" }],
            ["b", { groupString: " eg / küche /Herd" }],
            ["c", { groupString: "EGx" }],
            ["d", { groupString: "EG" }],
            ["e", { groupString: "OG" }],
        ]);
        const patches = moveFolder(items, ["EG"], ["OG"]);
        expect(patches).to.deep.equal([
            { key: "k0", patch: { groupString: "OG/EG/Küche" } },
            { key: "k1", patch: { groupString: "OG/EG/küche/Herd" } },
            { key: "k3", patch: { groupString: "OG/EG" } },
        ]);
        expect(patches.every(p => Object.keys(p.patch).join() === "groupString")).to.equal(true);
        expect(canMoveFolder(["EG"], ["eg", "x"])).to.equal(false);
        expect(canMoveFolder(["EG"], ["eg"])).to.equal(false);
        expect(canMoveFolder(["a"], ["ab"])).to.equal(true);
        expect(canMoveFolder([], ["x"])).to.equal(false);
        expect(moveFolder(items, ["EG", "Küche"], ["EG"])).to.deep.equal([]);
    });

    it("moves a folder to the top level: the prefix goes, exact segments only, identity and order untouched", () => {
        const items = mk([
            [
                "a",
                {
                    groupString: "EG/Küche",
                    name: "A",
                    ident: "x",
                    hapUuidSeed: "s",
                    treeOrder: 10,
                    enabled: true,
                    publishAsOwnDevice: true,
                },
            ],
            ["b", { groupString: " eg / küche /Herd" }],
            ["c", { groupString: "EG/Küchenzeile" }],
            ["d", { groupString: "EG" }],
        ]);
        const patches = moveFolder(items, ["EG", "Küche"], []);
        expect(patches).to.deep.equal([
            { key: "k0", patch: { groupString: "Küche" } },
            { key: "k1", patch: { groupString: "Küche/Herd" } },
        ]);
        const moved = applyItemPatches(items, patches);
        const a: any = moved[0].item;
        expect([a.name, a.ident, a.hapUuidSeed, a.treeOrder, a.enabled, a.publishAsOwnDevice]).to.deep.equal([
            "A",
            "x",
            "s",
            10,
            true,
            true,
        ]);
        expect(moved.map(m => m.key)).to.deep.equal(items.map(m => m.key));
        // already at the top level: nothing
        expect(canMoveFolder(["EG"], [])).to.equal(false);
        expect(moveFolder(items, ["EG"], [])).to.deep.equal([]);
        expect(canMoveFolder(["EG", "Küche"], [])).to.equal(true);
    });
});

import { describe, expect, it } from "vitest";
import type { NavRow } from "../../lib/grouping";
import { hintOver, inHintedFolder } from "./dndRules";
import { navKeyCommand } from "./navKeys";
import { rebaseIds, rebasePath, withOpen } from "./navPaths";

const folder = (path: string[], open = true): NavRow =>
    ({ kind: "folder", id: path.join("/").toLowerCase(), path, depth: path.length - 1, open }) as unknown as NavRow;
const item = (key: string, folderPath: string[]): NavRow =>
    ({ kind: "item", key, folderPath, depth: folderPath.length }) as unknown as NavRow;

const rows = [folder(["EG"]), folder(["EG", "Bad"], false), item("a", ["EG"]), item("b", [])];
const press = (
    key: string,
    index: number,
    extra: { altKey?: boolean; shiftKey?: boolean; searching?: boolean; editable?: boolean } = {},
) =>
    navKeyCommand({ key, altKey: !!extra.altKey, shiftKey: !!extra.shiftKey }, rows, index, {
        searching: !!extra.searching,
        editable: extra.editable ?? true,
    });

describe("keys of the tree", () => {
    it("moves the focus, and the row with Alt", () => {
        expect(press("ArrowDown", 0)).toEqual({ type: "focus", index: 1 });
        expect(press("ArrowUp", 2, { altKey: true })).toEqual({ type: "reorder", delta: -1 });
        expect(press("End", 0)).toEqual({ type: "focus", index: 3 });
    });

    it("opens, enters, closes and leaves folders", () => {
        expect(press("ArrowRight", 1)).toEqual({ type: "toggle", id: "eg/bad" });
        expect(press("ArrowRight", 0)).toEqual({ type: "focus", index: 1 });
        expect(press("ArrowRight", 2)).toBeUndefined();
        expect(press("ArrowLeft", 0)).toEqual({ type: "toggle", id: "eg" });
        expect(press("ArrowLeft", 0, { searching: true })).toBeUndefined();
        expect(press("ArrowLeft", 2)).toEqual({ type: "focus", index: 0 });
    });

    it("renames and opens the menu only when editable", () => {
        expect(press("F2", 0)).toEqual({ type: "rename" });
        expect(press("F2", 2)).toBeUndefined();
        expect(press("F10", 2)).toBeUndefined();
        expect(press("F10", 2, { shiftKey: true })).toEqual({ type: "menu" });
        expect(press("ContextMenu", 2, { editable: false })).toBeUndefined();
        expect(press("x", 0)).toBeUndefined();
    });
});

describe("folder paths", () => {
    it("follow a renamed folder", () => {
        expect(rebasePath(["eg", "Bad"], ["EG"], ["OG"])).toEqual(["OG", "Bad"]);
        expect(rebasePath(["KG"], ["EG"], ["OG"])).toEqual(["KG"]);
        expect([...rebaseIds(new Set(["eg/bad", "egx"]), ["EG"], ["OG"])]).toEqual(["og/bad", "egx"]);
        const same = new Set(["eg"]);
        expect(rebaseIds(same, ["eg"], ["EG"])).toBe(same);
    });

    it("open down to a folder", () => {
        const collapsed = new Set(["eg", "eg/bad", "og"]);
        expect([...withOpen(collapsed, ["EG", "Bad"])]).toEqual(["og"]);
        expect(withOpen(collapsed, ["KG"])).toBe(collapsed);
    });
});

describe("drop rules", () => {
    it("lets an item go beside an item or into a folder, a folder only into another folder", () => {
        expect(hintOver({ row: rows[2], position: "after" }, undefined)).toEqual({ id: "i:a", position: "after" });
        expect(hintOver({ row: rows[1], position: "before" }, undefined)).toEqual({
            id: "f:eg/bad",
            position: "into",
        });
        expect(hintOver({ row: rows[3], position: "before" }, ["OG", "Alt"])).toEqual({ id: "root", position: "into" });
        expect(hintOver({ row: rows[1], position: "before" }, ["EG"])).toBeUndefined();
    });

    it("lights up what is below the target folder", () => {
        const hint = { id: "f:eg", position: "into" } as const;
        expect(rows.map(row => inHintedFolder(hint, row))).toEqual([false, true, true, false]);
    });
});

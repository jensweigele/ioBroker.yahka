import { describe, expect, it } from "vitest";
import type { IProposal } from "@yahka/autoconfig";
import { pathKey } from "./FolderSelect";
import { defaultDeviceName, folderChoices, foldersOf } from "./newDeviceValues";

describe("folders of the New device modal", () => {
    const folders = foldersOf([{ groupString: "EG/Bad" }, { groupString: "OG" }, {}]);

    it("lists every folder with its depth", () => {
        expect(folders.map(f => [f.path.join("/"), f.depth])).toEqual([
            ["EG", 0],
            ["EG/Bad", 1],
            ["OG", 0],
        ]);
    });

    it("adds the current folder when no item is in it", () => {
        expect(folderChoices(folders, pathKey([]))).toBe(folders);
        expect(folderChoices(folders, pathKey(["OG"]))).toBe(folders);
        expect(folderChoices(folders, pathKey(["KG", "Keller"])).slice(-1)).toEqual([
            { path: ["KG", "Keller"], depth: 0, label: "KG › Keller" },
        ]);
    });
});

describe("the new item", () => {
    it("is named after the proposal, else after the kind", () => {
        expect(defaultDeviceName(false, undefined, { name: "Lamp" } as IProposal)).toBe("Lamp");
        expect(defaultDeviceName(false, undefined, undefined)).not.toBe(defaultDeviceName(true, undefined, undefined));
    });
});

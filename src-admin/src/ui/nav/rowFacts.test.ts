import { describe, expect, it } from "vitest";
import type { NavRow } from "../../lib/grouping";
import { rowFacts, rowId } from "./rowFacts";

describe("what a row of the tree shows", () => {
    it("takes the type of the primary service, and marks an item without a name", () => {
        const row = {
            kind: "item",
            key: "k",
            depth: 1,
            entry: {
                item: { publishAsOwnDevice: true, services: [{ type: "Switch" }, { type: "Fan", isPrimary: true }] },
                enabled: true,
                duplicate: false,
            },
        } as unknown as NavRow;
        expect(rowId(row)).toBe("i:k");
        expect(rowFacts(row)).toMatchObject({ serviceType: "Fan", own: true, unnamed: true, folder: false });
    });
});

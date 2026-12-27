import { describe, expect, it } from "vitest";
import { inTriangle } from "./inTriangle";

describe("hover intent of the grouped menu", () => {
    const from = { x: 0, y: 50 };
    const top = { x: 100, y: 0 };
    const bottom = { x: 100, y: 100 };

    it("tells whether the pointer is on its way to the submenu", () => {
        expect(inTriangle({ x: 50, y: 50 }, from, top, bottom)).toBe(true);
        expect(inTriangle({ x: 50, y: 10 }, from, top, bottom)).toBe(false);
        expect(inTriangle({ x: -10, y: 50 }, from, top, bottom)).toBe(false);
    });
});

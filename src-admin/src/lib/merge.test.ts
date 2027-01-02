import { expect, it } from "vitest";
import { merge } from "./merge";

const config = (): any => ({ bridge: { devices: [{ name: "a" }, { name: "b" }] }, cameras: [{ name: "c" }] });

it("a save keeps the page's own objects, so the open editor stays open", () => {
    const page = config();
    const stored = structuredClone(page);
    stored.bridge.username = "filled in by the adapter";
    const shown = merge(page, page, stored).value as any;
    expect(shown).toEqual(stored);
    expect(shown.bridge.devices).toBe(page.bridge.devices);
    expect(shown.cameras).toBe(page.cameras);
});

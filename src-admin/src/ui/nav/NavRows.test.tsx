// Tree rows are redrawn only when they change. A row that was not redrawn must still act on the list as it is NOW,
// and everything a row shows must still arrive.
import { cleanup, createEvent, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { makeAdmin } from "../../../test/adminHost";
import { entry, selectEntry } from "../../../test/harness";
import { fixture } from "../../../test/helpers";
import { folderAction, folderRow, grip, rowAction, visibleRows } from "../../../test/nav-helpers";

afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
});

/** EG: Wohnzimmer Licht, Heizung Bad, Rollladen Küche; top level: Flur Dimmer, Garagentor. */
const native = (): Record<string, any> => {
    const config = fixture("b-typical-bridge.v1.expected") as Record<string, any>;
    ["EG", "EG", "EG", "", ""].forEach((group, i) => {
        config.bridge.devices[i].groupString = group;
    });
    return config;
};

function open(extra?: Record<string, unknown>) {
    const made = makeAdmin("DeviceTree", "bridge.devices", native(), { extra });
    const view = render(<made.Admin />);
    return { ...made, view };
}

const devices = (admin: { current: () => Record<string, any> }): any[] => admin.current().bridge.devices;
const names = (admin: { current: () => Record<string, any> }): string[] => devices(admin).map(d => d.name);
const rename = (from: string, to: string): void => {
    selectEntry(from);
    fireEvent.change(screen.getByTestId("yahka-name"), { target: { value: to } });
};
const renameFolder = (id: string, to: string): void => {
    folderAction(id, "Rename folder");
    fireEvent.change(screen.getByTestId("yahka-folder-name"), { target: { value: to } });
    fireEvent.click(within(screen.getByTestId("yahka-folder-dialog")).getByRole("button", { name: "Rename" }));
};
const remove = (name: string): void => {
    rowAction(name, "Remove");
    fireEvent.click(within(screen.getByTestId("yahka-confirm")).getByRole("button", { name: "Remove" }));
};

describe("a row that was not redrawn works on the current list", () => {
    it("keyboard reorder after the folder was renamed", () => {
        const { admin } = open();
        renameFolder("eg", "Unten");
        fireEvent.keyDown(entry("Rollladen Küche"), { key: "ArrowUp", altKey: true });
        expect(visibleRows().slice(0, 3)).toEqual(["[unten]", "Rollladen Küche", "Heizung Bad"]);
        expect(devices(admin).map(d => d.groupString)).toEqual(["Unten", "Unten", "Unten", "", ""]);
    });

    it("menu Duplicate and Remove after another device changed", () => {
        const { admin } = open();
        rename("Wohnzimmer Licht", "Lampe");
        remove("Heizung Bad");
        rowAction("Garagentor", "Duplicate");
        expect(names(admin)).toHaveLength(5);
        expect(names(admin).slice(0, 4)).toEqual(["Lampe", "Rollladen Küche", "Flur Dimmer", "Garagentor"]);
        expect(names(admin)[4]).toContain("Garagentor");
        remove("Flur Dimmer");
        expect(names(admin).slice(0, 3)).toEqual(["Lampe", "Rollladen Küche", "Garagentor"]);
    });

    it("a drag after another device changed keeps that change", () => {
        const { admin } = open();
        rename("Wohnzimmer Licht", "Lampe");
        const rows = screen.getAllByRole("treeitem");
        rows.forEach((row, index) => {
            const top = index * 20;
            row.getBoundingClientRect = () => new DOMRect(0, top, 100, 20);
        });
        const data = new Map<string, string>();
        const dataTransfer = {
            setData: (type: string, value: string) => data.set(type, value),
            getData: (type: string) => data.get(type) ?? "",
        };
        fireEvent.dragStart(grip(entry("Garagentor")), { dataTransfer });
        const target = folderRow("eg");
        const drop = createEvent.drop(target, { dataTransfer });
        Object.defineProperty(drop, "clientY", { value: rows.indexOf(target) * 20 + 10 });
        fireEvent(target, drop);
        expect(names(admin)[0]).toBe("Lampe");
        expect(devices(admin)[4].groupString).toBe("EG");
    });
});

describe("rows follow what they show", () => {
    it("duplicate warning, disabled and own-device marks", () => {
        open();
        rename("Flur Dimmer", "Garagentor");
        expect(screen.getAllByTestId("yahka-duplicate-marker")).toHaveLength(2);
        fireEvent.click(within(screen.getByTestId("yahka-editor")).getByRole("checkbox", { name: "Enabled" }));
        expect(within(screen.getAllByTestId("yahka-entry")[3]).getByRole("img", { name: "Disabled" })).toBeTruthy();
        expect(screen.getAllByTestId("yahka-disabled-marker")).toHaveLength(1);
    });

    it("selection, tab stop and search", () => {
        open();
        selectEntry("Garagentor");
        expect(entry("Garagentor").getAttribute("aria-selected")).toBe("true");
        expect(entry("Garagentor").tabIndex).toBe(0);
        selectEntry("Flur Dimmer");
        expect(entry("Garagentor").getAttribute("aria-selected")).toBe("false");
        expect(entry("Garagentor").tabIndex).toBe(-1);
        fireEvent.change(screen.getByTestId("yahka-search"), { target: { value: "tor" } });
        expect(visibleRows()).toEqual(["Garagentor"]);
        expect(entry("Garagentor").tabIndex).toBe(0);
    });

    it("the drag handle is off while searching, also on a row that looks the same", () => {
        open();
        selectEntry("Garagentor");
        expect(grip(entry("Garagentor")).getAttribute("draggable")).toBe("true");
        fireEvent.change(screen.getByTestId("yahka-search"), { target: { value: "tor" } });
        expect(grip(entry("Garagentor")).getAttribute("draggable")).toBe("false");
        fireEvent.change(screen.getByTestId("yahka-search"), { target: { value: "" } });
        expect(grip(entry("Garagentor")).getAttribute("draggable")).toBe("true");
    });
});

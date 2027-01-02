// The editors follow what the host hands them, and the stable keys survive every change.
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { makeAdmin } from "../../test/adminHost";
import { addViaDialog, selectEntry } from "../../test/harness";
import { clone, fixture } from "../../test/helpers";

afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
});

const typical = (): Record<string, any> => fixture("b-typical-bridge.v1.expected") as Record<string, any>;
const nameField = (): HTMLInputElement => screen.getByTestId<HTMLInputElement>("yahka-name");
const type = (text: string): void => {
    fireEvent.change(nameField(), { target: { value: text } });
};

function openTree(native = typical()) {
    const made = makeAdmin("DeviceTree", "bridge.devices", native);
    const view = render(<made.Admin />);
    return { ...made, view };
}

describe("changes from outside show up", () => {
    it("saving: the saved config is the new baseline of the HomeKit-ID check", () => {
        const native = typical();
        const { admin } = openTree(native);
        const taken = clone(native);
        taken.bridge.devices[1].hapUuidSeed = taken.bridge.devices[0].hapUuidSeed;
        admin.set({ data: taken });
        selectEntry("Heizung Bad");
        expect(screen.getByTestId("yahka-hapid-error")).toBeTruthy();
        admin.set({ original: clone(taken) });
        expect(screen.queryByTestId("yahka-hapid-error")).toBeNull();
    });
});

describe("stable keys with one render per change", () => {
    const open = () => openTree();
    const names = (admin: { current: () => Record<string, any> }): unknown[] =>
        admin.current().bridge.devices.map((d: any) => d.name);
    const action = (entry: string, item: string): void => {
        fireEvent.click(screen.getByRole("button", { name: `Actions for ${entry}` }));
        fireEvent.click(within(screen.getByRole("menu")).getByRole("menuitem", { name: item }));
    };

    it("a new device stays selected and takes the edits", () => {
        const { admin } = open();
        addViaDialog();
        type("Neu");
        type("Neu 2");
        expect(names(admin)[5]).toBe("Neu 2");
        expect(nameField().value).toBe("Neu 2");
    });

    it("a copy stays selected and takes the edits", () => {
        const { admin } = open();
        action("Wohnzimmer Licht", "Duplicate");
        type("Kopie");
        expect(names(admin)[0]).toBe("Wohnzimmer Licht");
        expect(names(admin)).toContain("Kopie");
    });

    it("moving a device keeps the selection", () => {
        const { admin } = open();
        selectEntry("Wohnzimmer Licht");
        action("Wohnzimmer Licht", "Move to folder…");
        fireEvent.click(within(screen.getByTestId("yahka-move-dialog")).getByLabelText("Top level"));
        fireEvent.click(screen.getByTestId("yahka-move-confirm"));
        type("Verschoben");
        expect(names(admin)[0]).toBe("Verschoben");
        expect(admin.current().bridge.devices[0].groupString).toBe("");
    });

    it("services and characteristics: add, edit, delete", () => {
        const { admin } = open();
        selectEntry("Wohnzimmer Licht");
        const services = (): HTMLElement[] => screen.getAllByTestId("yahka-service");
        const stored = (): any[] => admin.current().bridge.devices[0].services;
        fireEvent.click(screen.getByRole("button", { name: "Add Service" }));
        const subType = (i: number): HTMLInputElement =>
            within(services()[i]).getByTestId<HTMLInputElement>("yahka-service-subtype");
        fireEvent.change(subType(1), { target: { value: "zwei" } });
        fireEvent.change(subType(1), { target: { value: "zwei b" } });
        expect(stored().map(s => s.subType)).toEqual(["", "zwei b"]);
        fireEvent.click(within(services()[0]).getByRole("button", { name: "Delete service" }));
        expect(services()).toHaveLength(1);
        expect(subType(0).value).toBe("zwei b");
        fireEvent.change(subType(0), { target: { value: "geblieben" } });
        expect(stored().map(s => s.subType)).toEqual(["geblieben"]);
    });
});

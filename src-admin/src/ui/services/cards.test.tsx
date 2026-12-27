// Cards are drawn again only when their own content changes, but must write into the services as they are NOW.
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { makeAdmin } from "../../../test/adminHost";
import { chooseFunction, comboByLabel, functionMenuByLabel, selectEntry } from "../../../test/harness";
import { fixture } from "../../../test/helpers";

afterEach(cleanup);

const state = (id: string): Record<string, any> => ({
    inOutFunction: "ioBroker.State",
    inOutParameters: id,
    conversionFunction: "passthrough",
});

/** the first device gets a light and a switch */
const native = (): Record<string, any> => {
    const config = fixture("b-typical-bridge.v1.expected") as Record<string, any>;
    config.bridge.devices[0].services = [
        {
            name: "Alpha",
            type: "Lightbulb",
            subType: "",
            characteristics: [
                { name: "On", enabled: true, ...state("a.on") },
                { name: "Brightness", enabled: true, ...state("a.bri") },
            ],
        },
        {
            name: "Beta",
            type: "Switch",
            subType: "",
            characteristics: [{ name: "On", enabled: true, ...state("b.on") }],
        },
    ];
    return config;
};

const panel = (i: number): HTMLElement => screen.getAllByTestId("yahka-service")[i];
const row = (i: number, name: string): HTMLElement => within(panel(i)).getByTestId(`yahka-char-${name}`);
const expand = (card: HTMLElement): void => {
    fireEvent.click(card.querySelector<HTMLElement>("[aria-expanded]")!);
};
const serviceName = (i: number): HTMLInputElement =>
    within(panel(i)).getByRole<HTMLInputElement>("textbox", { name: "Service Name" });
const stateOf = (i: number, name: string): HTMLInputElement =>
    within(row(i, name)).getAllByLabelText<HTMLInputElement>("State", { selector: "input" })[0];
const type = (field: HTMLInputElement, value: string): void => {
    fireEvent.change(field, { target: { value } });
};
const enabledBox = (card: HTMLElement): HTMLElement => within(card).getAllByRole("checkbox", { name: "Enabled" })[0];

/** opens both services and the rows with a state */
function openCards(): void {
    expand(panel(0));
    expand(panel(1));
    expand(row(0, "On"));
    expand(row(0, "Brightness"));
    expand(row(1, "On"));
}

describe("every card writes into the services as they are now", () => {
    const open = (config = native()) => {
        const made = makeAdmin("DeviceTree", "bridge.devices", config);
        render(<made.Admin />);
        selectEntry("Wohnzimmer Licht");
        openCards();
        return made.admin;
    };
    const services = (admin: { current: () => Record<string, any> }): any[] =>
        admin.current().bridge.devices[0].services;

    it("typing in one characteristic", () => {
        const admin = open();
        type(stateOf(0, "On"), "neu.on");
        expect(services(admin)[0].characteristics[0].inOutParameters).toBe("neu.on");
        expect(stateOf(0, "On").value).toBe("neu.on");
    });

    it("after deleting a characteristic, the other rows write into what is left", () => {
        const admin = open();
        fireEvent.click(within(row(0, "Brightness")).getByRole("button", { name: /^Delete / }));
        fireEvent.click(enabledBox(row(1, "On")));
        type(stateOf(0, "On"), "neu");
        expect(services(admin)[0].characteristics).toEqual([{ name: "On", enabled: true, ...state("neu") }]);
        expect(services(admin)[1].characteristics[0].enabled).toBe(false);
    });

    it("after deleting a service, the other one writes to its own place", () => {
        const admin = open();
        fireEvent.click(within(panel(0)).getByRole("button", { name: "Delete service" }));
        type(serviceName(0), "Beta 2");
        type(stateOf(0, "On"), "b.neu");
        expect(services(admin).map(s => [s.name, s.characteristics[0].inOutParameters])).toEqual([["Beta 2", "b.neu"]]);
    });

    it("after adding a service, and after an outside change that undoes everything", () => {
        const admin = open();
        fireEvent.click(screen.getByRole("button", { name: "Add Service" }));
        type(serviceName(0), "Alpha 2");
        expect(services(admin).map(s => s.name)).toEqual(["Alpha 2", "Beta", ""]);
        admin.set({ data: native() });
        selectEntry("Wohnzimmer Licht");
        expand(panel(0));
        expand(row(0, "On"));
        type(stateOf(0, "On"), "frisch");
        expect(services(admin).map(s => s.name)).toEqual(["Alpha", "Beta"]);
        expect(services(admin)[0].characteristics[0].inOutParameters).toBe("frisch");
    });

    it("after copying the device, the copy is edited and the original is left alone", () => {
        const admin = open();
        fireEvent.click(screen.getByRole("button", { name: "Duplicate" }));
        expand(panel(0));
        type(serviceName(0), "Kopie");
        const devices = admin.current().bridge.devices;
        expect(devices[0].services[0].name).toBe("Alpha");
        expect(devices[devices.length - 1].services[0].name).toBe("Kopie");
    });

    it("a sibling changes: link targets and the subtype warning follow", () => {
        open();
        type(serviceName(1), "Gamma");
        fireEvent.mouseDown(comboByLabel(panel(0), "Link to"));
        expect(screen.getByRole("listbox").textContent).toContain("Gamma");
        fireEvent.keyDown(screen.getByRole("listbox"), { key: "Escape" });
        const subType = (): HTMLInputElement => within(panel(1)).getByTestId<HTMLInputElement>("yahka-service-subtype");
        expect(subType().required).toBe(false);
        chooseFunction(functionMenuByLabel(panel(1), "Service Type"), /^Lightbulb/);
        expect(subType().required).toBe(true);
        expect(subType().getAttribute("aria-invalid")).toBe("true");
        fireEvent.click(within(screen.getByTestId("yahka-editor")).getAllByRole("checkbox", { name: "Enabled" })[0]);
        expect(subType().required).toBe(false);
    });
});

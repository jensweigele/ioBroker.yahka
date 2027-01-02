// The content of a service panel or characteristic row is drawn when it is first opened, and stays from then on.
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { focusField } from "../show";
import { makeAdmin } from "../../../test/adminHost";
import { selectEntry } from "../../../test/harness";
import { clone, fixture } from "../../../test/helpers";

afterEach(cleanup);

const typical = (): Record<string, any> => fixture("b-typical-bridge.v1.expected") as Record<string, any>;

function open(native = typical()) {
    const made = makeAdmin("DeviceTree", "bridge.devices", native);
    render(<made.Admin />);
    return made.admin;
}

const service = (i = 0): HTMLElement => screen.getAllByTestId("yahka-service")[i];

/** the header of a panel or row: its first button is the one that expands it */
const header = (card: HTMLElement): HTMLElement => card.querySelector<HTMLElement>("[aria-expanded]")!;
const toggle = (card: HTMLElement): void => {
    fireEvent.click(header(card));
};

describe("closed cards", () => {
    it("closed services are validated and saved as they are", () => {
        const native = typical();
        native.bridge.devices[0].services[0].characteristics[1].inOutParameters = "";
        const admin = open(native);
        selectEntry("Wohnzimmer Licht");
        expect(screen.getByTestId("yahka-validation").textContent).toContain("On");
        fireEvent.change(screen.getByTestId("yahka-name"), { target: { value: "Lampe" } });
        expect(admin.current().bridge.devices[0].services).toEqual(native.bridge.devices[0].services);
    });
});

const showButtonOf = (code: string): HTMLElement =>
    within(
        within(screen.getByTestId("yahka-validation"))
            .getAllByRole("alert")
            .find(alert => alert.getAttribute("data-code") === code)!,
    ).getByTestId("yahka-validation-show");
const activeField = (): string | null | undefined =>
    document.activeElement?.closest("[data-yahka-field]")?.getAttribute("data-yahka-field");

describe("Show opens closed cards and focuses the field", () => {
    /** adds a device with the problem; it is not the selected one */
    const broken = (edit: (service: any) => void): Record<string, any> => {
        const native = typical();
        const light = clone(native.bridge.devices[0]);
        light.name = "Kaputt";
        delete light.hapUuidSeed;
        edit(light.services[0]);
        native.bridge.devices.push(light);
        return native;
    };

    it("a conversion parameter of another device, again after the cards were closed", async () => {
        const code = "scale-bounds-invalid";
        const field = "service.0.char.Brightness.conversionParameters";
        const native = broken(s => {
            s.characteristics[2].conversionParameters = { "homekit.min": 1, "homekit.max": 1 };
        });
        open(native);
        selectEntry("Garagentor");
        fireEvent.click(showButtonOf(code));
        await waitFor(() => expect(activeField()).toBe(field));
        expect(screen.getByTestId("yahka-breadcrumb").textContent).toContain("Kaputt");
        toggle(service());
        expect(header(service()).getAttribute("aria-expanded")).toBe("false");
        (document.activeElement as HTMLElement).blur();
        fireEvent.click(showButtonOf(code));
        await waitFor(() => expect(activeField()).toBe(field));
        expect(header(service()).getAttribute("aria-expanded")).toBe("true");
    });

    it("a characteristic of a camera service", async () => {
        const native = fixture("c-camera.v1.expected") as Record<string, any>;
        native.cameras[0].services[0].characteristics[0].inOutParameters = "";
        const made = makeAdmin("CameraList", "cameras", native);
        render(<made.Admin />);
        fireEvent.click(showButtonOf("characteristic-state-missing"));
        await waitFor(() => expect(activeField()).toBe("service.0.char.MotionDetected.inOutParameters"));
        expect(made.admin.onChange).not.toHaveBeenCalled();
    });
});

describe("Show waits for a card that is still opening", () => {
    it("scrolls and focuses only once the card around the field has its full height", () => {
        vi.useFakeTimers();
        try {
            const root = document.body.appendChild(document.createElement("div"));
            root.innerHTML = '<div class="MuiCollapse-root"><input data-yahka-field="name"></div>';
            const input = root.querySelector("input")!;
            const scroll = vi.fn();
            input.scrollIntoView = scroll;
            const done = vi.fn();
            focusField(root, { list: "devices", index: 0, field: "name" }, done);
            vi.advanceTimersByTime(200);
            expect([scroll.mock.calls.length, done.mock.calls.length]).toEqual([0, 0]);
            root.firstElementChild!.classList.add("MuiCollapse-entered");
            vi.advanceTimersByTime(50);
            expect([scroll.mock.calls.length, done.mock.calls.length]).toEqual([1, 1]);
            expect(document.activeElement).toBe(input);
            root.remove();
        } finally {
            vi.useRealTimers();
        }
    });
});

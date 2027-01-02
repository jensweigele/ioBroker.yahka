// Typing in the middle of a text: admin's first pass still has the OLD data. It must not reach the input, or the
// cursor jumps to the end after the first character.
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { makeAdmin, recordWrites, typeAt } from "../../test/adminHost";
import { selectEntry } from "../../test/harness";
import { fixture } from "../../test/helpers";

afterEach(cleanup);

const typical = (): Record<string, any> => fixture("b-typical-bridge.v1.expected") as Record<string, any>;

/** Types "XY" in the middle of the field, one keystroke each, and checks text and caret after each. */
function typeInTheMiddle(field: () => HTMLInputElement | HTMLTextAreaElement, at = 3): string {
    const before = field().value;
    let expected = before;
    for (const [i, char] of ["X", "Y"].entries()) {
        typeAt(field(), at + i, char);
        expected = expected.slice(0, at + i) + char + expected.slice(at + i);
        expect(field().value).toBe(expected);
        expect([field().selectionStart, field().selectionEnd]).toEqual([at + i + 1, at + i + 1]);
    }
    return expected;
}

const openDevices = (native = typical()) => {
    const made = makeAdmin("DeviceTree", "bridge.devices", native);
    render(<made.Admin />);
    return made.admin;
};

const openPanel = (element: HTMLElement): void => {
    fireEvent.click(within(element).getAllByRole("button", { expanded: false })[0]);
};

describe("the caret stays where the typing happens", () => {
    it("a state id", () => {
        openDevices();
        selectEntry("Heizung Bad");
        openPanel(screen.getAllByTestId("yahka-service")[0]);
        openPanel(screen.getByTestId("yahka-char-TargetTemperature"));
        typeInTheMiddle(
            () =>
                within(screen.getByTestId("yahka-char-TargetTemperature")).getAllByLabelText<HTMLInputElement>(
                    "State",
                    {
                        selector: "input",
                    },
                )[0],
        );
    });

    it("the HomeKit-ID", () => {
        const admin = openDevices();
        selectEntry("Wohnzimmer Licht");
        fireEvent.click(screen.getByRole("button", { name: "Unlock HomeKit-ID" }));
        fireEvent.click(within(screen.getByTestId("yahka-confirm")).getByRole("button", { name: "Unlock" }));
        const value = typeInTheMiddle(() => screen.getByTestId<HTMLInputElement>("yahka-hapid"));
        expect(admin.current().bridge.devices[0].hapUuidSeed).toBe(value);
    });

    it("a number field: the old value is never written back into it", () => {
        const native = typical();
        native.cameras = (fixture("c-camera.v1.expected") as Record<string, any>).cameras;
        const made = makeAdmin("CameraList", "cameras", native);
        render(<made.Admin />);
        selectEntry("Haustür Kamera");
        const field = screen.getByLabelText<HTMLInputElement>("Maximum frame rate");
        const writes = recordWrites(field);
        // type="number" has no caret to read: the jump is the old value being written over the new one
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(field, "310");
        fireEvent.input(field);
        expect(writes).not.toContain("30");
        expect(field.value).toBe("310");
        expect(made.admin.current().cameras[0].maxFPS).toBe(310);
    });

    it("a script", () => {
        const native = typical();
        const characteristic = native.bridge.devices[0].services[0].characteristics[1];
        characteristic.conversionFunction = "script";
        characteristic.conversionParameters = { toHomeKit: "return value;", toIOBroker: "return value;" };
        const admin = openDevices(native);
        selectEntry("Wohnzimmer Licht");
        openPanel(screen.getAllByTestId("yahka-service")[0]);
        openPanel(screen.getByTestId("yahka-char-On"));
        const area = (): HTMLTextAreaElement =>
            within(screen.getByTestId("yahka-char-On")).getAllByRole<HTMLTextAreaElement>("textbox", {
                name: /HomeKit/,
            })[0];
        const value = typeInTheMiddle(area);
        expect(admin.current().bridge.devices[0].services[0].characteristics[1].conversionParameters.toHomeKit).toBe(
            value,
        );
    });

    it("IME composition: nothing old is written into the field while composing", () => {
        const admin = openDevices();
        selectEntry("Wohnzimmer Licht");
        const field = screen.getByTestId<HTMLInputElement>("yahka-name");
        const writes = recordWrites(field);
        act(() => field.focus());
        fireEvent.compositionStart(field, { data: "" });
        const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
        for (const [text, caret] of [
            ["Wohn´zimmer Licht", 5],
            ["Wohnézimmer Licht", 5],
        ] as const) {
            set.call(field, text);
            field.setSelectionRange(caret, caret);
            fireEvent.compositionUpdate(field, { data: text[4] });
            fireEvent.input(field, { isComposing: true });
            expect([field.value, field.selectionStart]).toEqual([text, caret]);
        }
        fireEvent.compositionEnd(field, { data: "é" });
        expect([field.value, field.selectionStart]).toEqual(["Wohnézimmer Licht", 5]);
        expect(writes).not.toContain("Wohnzimmer Licht");
        expect(admin.current().bridge.devices[0].name).toBe("Wohnézimmer Licht");
    });
});

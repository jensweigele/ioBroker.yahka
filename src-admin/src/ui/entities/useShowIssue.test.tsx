import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { I18n } from "@iobroker/gui-components";
import { subTypeRules, validateNative, type IValidationIssue } from "@yahka/shared-config";
import { afterEach, describe, expect, it, vi } from "vitest";
import CameraList from "../../components/CameraList";
import DeviceTree from "../../components/DeviceTree";
import { issueMessage, issuesFor } from "../../lib/validation";
import { CameraEditor } from "../devices/CameraEditor";
import { focusField, ShowContext } from "../show";
import { makeHost, selectEntry, mountCards } from "../../../test/harness";
import { fixture } from "../../../test/helpers";

afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
});

const lang = (code: string): void => {
    vi.spyOn(I18n, "getLanguage").mockReturnValue(code);
};
const issue = (code: IValidationIssue["code"], params: IValidationIssue["params"]): IValidationIssue => ({
    code,
    severity: "warn",
    path: "x",
    message: "english",
    params,
});

describe("translated messages", () => {
    const cases: Array<[IValidationIssue, string, string]> = [
        [
            issue("bridge-ident-missing", { device: "" }),
            "The bridge identifier (ident) is missing",
            "Die Bridge-Kennung (ident) fehlt",
        ],
        [
            issue("duplicate-device-name", { device: "Lamp", count: 3, folder: "EG/Bad" }),
            '"Lamp" in folder "EG/Bad": another device in this folder has the same name',
            '"Lamp" im Ordner "EG/Bad": In diesem Ordner hat noch ein Gerät denselben Namen',
        ],
        [
            issue("duplicate-device-name", { device: "Lamp", count: 2, folder: "" }),
            '"Lamp": another device on the top level has the same name',
            '"Lamp": Auf der obersten Ebene hat noch ein Gerät denselben Namen',
        ],
        [
            issue("duplicate-username", { device: "Lamp", username: "aa:bb:cc:dd:ee:ff", other: "Door" }),
            '"Lamp": the username aa:bb:cc:dd:ee:ff is already used by "Door"',
            '"Lamp": Der Benutzername aa:bb:cc:dd:ee:ff wird bereits von "Door" verwendet',
        ],
        [
            issue("username-invalid", { device: "Lamp", username: "zz" }),
            '"Lamp": "zz" is not a valid username',
            '"Lamp": "zz" ist kein gültiger Benutzername',
        ],
        [
            issue("username-invalid", { device: "Lamp", username: "" }),
            '"Lamp": the username is empty',
            '"Lamp": Der Benutzername ist leer',
        ],
        [
            issue("pincode-invalid", { device: "Lamp" }),
            '"Lamp": the pincode must have the form 123-45-678',
            '"Lamp": Der Pincode muss die Form 123-45-678 haben',
        ],
        [
            issue("script-conversion", undefined),
            "You're using a script conversion",
            "Du nutzt eine Skript-Konvertierung",
        ],
        [issue("device-name-missing", { number: 4 }), "Device number 4 has no name", "Gerät Nummer 4 hat keinen Namen"],
        [
            issue("characteristic-state-missing", {
                device: "Lamp",
                service: "Light",
                characteristic: "On",
                function: "ioBroker.State",
            }),
            '"Lamp", service "Light", characteristic "On": the function ioBroker.State needs a state',
            '"Lamp", Dienst "Light", Charakteristik "On": Die Funktion ioBroker.State braucht einen Datenpunkt',
        ],
        [
            issue("multistate-read-missing", {
                device: "Lamp",
                service: "Light",
                characteristic: "On",
                blank: 0,
                usable: 0,
            }),
            "none of the MultiState rows has a read state",
            "Keine der MultiState-Zeilen hat einen Lese-Datenpunkt",
        ],
        [
            issue("multistate-read-missing", {
                device: "Lamp",
                service: "Light",
                characteristic: "On",
                blank: 2,
                usable: 1,
            }),
            "2 MultiState row(s) have no read state",
            "2 MultiState-Zeile(n) haben keinen Lese-Datenpunkt",
        ],
        [
            issue("scale-bounds-invalid", {
                device: "Lamp",
                service: "Light",
                characteristic: "On",
                reason: "not-numeric",
                key: "homekit.min",
            }),
            'the scale value "HomeKit Minimum" is not a number',
            'Der Skalierungswert "HomeKit-Minimum" ist keine Zahl',
        ],
        [
            issue("scale-bounds-invalid", {
                device: "Lamp",
                service: "Light",
                characteristic: "On",
                reason: "zero-range",
                key: "iobroker",
            }),
            "the ioBroker minimum and maximum are equal",
            "Minimum und Maximum von ioBroker sind gleich",
        ],
        [
            issue("scale-bounds-invalid", {
                device: "Lamp",
                service: "Light",
                characteristic: "On",
                reason: "incomplete",
                key: "",
            }),
            "needs all four values",
            "braucht alle vier Werte",
        ],
        [
            issue("scale-bounds-invalid", {
                device: "Lamp",
                service: "Light",
                characteristic: "On",
                reason: "stored-as-text",
                key: "",
            }),
            "stored as text",
            "als Text gespeichert",
        ],
        [
            issue("service-subtype-missing", {
                device: "Lamp",
                service: "Two",
                type: "Lightbulb",
                reason: "missing",
                subType: "",
            }),
            '"Lamp", service "Two": HomeKit tells services of the same type',
            '"Lamp", Dienst "Two": HomeKit unterscheidet Dienste desselben Typs',
        ],
        [
            issue("service-subtype-missing", {
                device: "Lamp",
                service: "Two",
                type: "Lightbulb",
                reason: "duplicate",
                subType: "x",
            }),
            'the subtype "x" is used by more than one service of the type "Lightbulb"',
            'Der Untertyp "x" wird von mehr als einem Dienst des Typs "Lightbulb" verwendet',
        ],
    ];

    it.each(cases)("%# renders in en and de with params", (item, en, de) => {
        lang("en");
        expect(issueMessage(item)).toContain(en);
        lang("de");
        expect(issueMessage(item)).toContain(de);
        expect(issueMessage(item)).not.toMatch(/\{\w+\}/);
    });
});

const showButtons = (): HTMLElement[] => screen.queryAllByTestId("yahka-validation-show");
const showFor = (code: string, index = 0): void => {
    const alerts = within(screen.getByTestId("yahka-validation"))
        .getAllByRole("alert")
        .filter(alert => alert.getAttribute("data-code") === code);
    fireEvent.click(within(alerts[index]).getByTestId("yahka-validation-show"));
};
const activeField = (): string | null => {
    let element: Element | null = document.activeElement;
    while (element && !element.hasAttribute("data-yahka-field")) {
        element = element.parentElement;
    }
    return element?.getAttribute("data-yahka-field") ?? null;
};
const twoLights = (native = fixture("b-typical-bridge.v1.expected")) => {
    const dev = native.bridge!.devices[0] as any;
    dev.services = [
        { name: "One", type: "Lightbulb", subType: "", characteristics: [] },
        { name: "Two", type: "Lightbulb", subType: "", characteristics: [] },
    ];
    return native;
};

describe("Show (select, expand, focus)", () => {
    it("a device field: selects the device and focuses the field", async () => {
        const native = fixture("b-typical-bridge.v1.expected");
        native.bridge!.devices[4].pincode = "abc";
        const { Host, handle } = makeHost(DeviceTree, "bridge.devices", native);
        render(<Host />);
        expect(screen.queryByTestId("yahka-editor")).toBeNull();
        showFor("pincode-invalid");
        await waitFor(() => expect(activeField()).toBe("pincode"));
        expect(screen.getByTestId("yahka-editor")).toBeTruthy();
        expect(document.activeElement).toBe(screen.getByTestId("yahka-pincode"));
        expect(screen.getByTestId("yahka-breadcrumb").textContent).toContain("Garagentor");
        expect(handle.onChange).not.toHaveBeenCalled();
    });

    it("a service subtype: opens the (collapsed) service and focuses the subtype", async () => {
        const { Host, handle } = makeHost(DeviceTree, "bridge.devices", twoLights());
        render(<Host />);
        showFor("service-subtype-missing");
        await waitFor(() => expect(activeField()).toBe("service.1.subType"));
        const panels = screen.getAllByTestId("yahka-service");
        expect(within(panels[1]).getByRole("button", { name: /Two/ }).getAttribute("aria-expanded")).toBe("true");
        expect(document.activeElement).toBe(within(panels[1]).getByTestId("yahka-service-subtype"));
        expect(handle.onChange).not.toHaveBeenCalled();
    });

    it("a characteristic field: opens service and characteristic row and focuses the parameter field", async () => {
        const native = fixture("b-typical-bridge.v1.expected");
        const on = (native.bridge!.devices[0] as any).services[0].characteristics.find(
            (c: any) => c.name === "On" && c.inOutFunction === "ioBroker.State",
        );
        on.inOutParameters = "";
        const { Host, handle } = makeHost(DeviceTree, "bridge.devices", native);
        render(<Host />);
        showFor("characteristic-state-missing");
        await waitFor(() => expect(activeField()).toBe("service.0.char.On.inOutParameters"));
        const row = screen.getByTestId("yahka-char-On");
        expect(row.querySelector("[aria-expanded]")?.getAttribute("aria-expanded")).toBe("true");
        expect(row.contains(document.activeElement)).toBe(true);
        expect(handle.onChange).not.toHaveBeenCalled();
    });

    it("a camera device field via the cameras tab", async () => {
        const native = fixture("c-camera.v1.expected");
        native.cameras![0].pincode = "abc";
        const { Host, handle } = makeHost(CameraList, "cameras", native);
        render(<Host />);
        showFor("pincode-invalid");
        await waitFor(() => expect(activeField()).toBe("pincode"));
        expect(handle.onChange).not.toHaveBeenCalled();
    });

    it("a camera advanced field: the collapsed Advanced Settings open and the field is focused", async () => {
        const native = fixture("c-camera.v1.expected");
        const target = { list: "cameras" as const, index: 0, field: "ffmpegCommandLine.stream" };
        render(
            <ShowContext.Provider value={{ id: 1, target }}>
                <CameraEditor
                    camera={native.cameras![0] as any}
                    cameraKey="c1"
                    onChange={() => undefined}
                    otherNames={[]}
                    editable
                    onReport={() => undefined}
                />
            </ShowContext.Provider>,
        );
        expect(screen.getByRole("button", { name: "Advanced Settings" }).getAttribute("aria-expanded")).toBe("true");
        const done = vi.fn();
        focusField(document.body, target, done);
        await waitFor(() => expect(done).toHaveBeenCalled());
        expect(document.activeElement).toBe(screen.getByTestId(/^yahka-ffmpeg-.*:stream$/));
    });

    it("a target on another tab is named, not clickable", () => {
        const native = fixture("b-typical-bridge.v1.expected");
        delete (native.bridge as { ident?: string }).ident;
        native.firstTimeInitialized = true;
        const { Host } = makeHost(DeviceTree, "bridge.devices", native);
        render(<Host />);
        const alert = within(screen.getByTestId("yahka-validation"))
            .getAllByRole("alert")
            .find(a => a.getAttribute("data-code") === "bridge-ident-missing")!;
        expect(within(alert).queryByTestId("yahka-validation-show")).toBeNull();
        expect(within(alert).getByTestId("yahka-validation-other-tab").textContent).toBe("On the Bridge tab");
        expect(showButtons().length).toBe(0);
    });
});

describe("subtype field mirrors the validator", () => {
    const device = (subtypes: string[]) => {
        const native = fixture("b-typical-bridge.v1.expected");
        (native.bridge!.devices[0] as any).services = subtypes.map((subType, i) => ({
            name: `S${i}`,
            type: "Lightbulb",
            subType,
            characteristics: [],
        }));
        return native;
    };
    const fields = (): HTMLInputElement[] => screen.getAllByTestId<HTMLInputElement>("yahka-service-subtype");

    it.each([
        [["", ""], [1]],
        [["", "x"], []],
        [["x", ""], [1]],
        [
            ["a", "b", "b"],
            [1, 2],
        ],
        [["a", "b"], []],
        [[""], []],
    ])("%j: inline errors on services %j, the same as the validator", (subtypes, flagged) => {
        const native = device(subtypes);
        const { Host } = makeHost(DeviceTree, "bridge.devices", native);
        render(<Host />);
        selectEntry("Wohnzimmer Licht");
        mountCards();
        // the validator's service indexes
        expect(
            validateNative(native)
                .filter(i => i.code === "service-subtype-missing")
                .map(i => i.target!.service),
        ).toEqual(flagged);
        // the inline errors
        expect(fields().flatMap((field, i) => (field.getAttribute("aria-invalid") === "true" ? [i] : []))).toEqual(
            flagged,
        );
        const reasons = flagged.filter(i => subtypes[i] === "");
        expect(screen.queryAllByText(/^Several services of this type need different subtypes\./)).toHaveLength(
            reasons.length,
        );
        // visibly required from the second service of the type on
        fields().forEach((field, i) => expect(field.required).toBe(i > 0));
        expect(subTypeRules(native.bridge!.devices[0].services).size).toBe(subtypes.length);
    });
});

describe("validation messages: fixes", () => {
    const subtypeFields = (): HTMLInputElement[] => screen.getAllByTestId<HTMLInputElement>("yahka-service-subtype");

    it("a disabled device does not get the subtype rule; enabling it does", () => {
        const native = twoLights();
        (native.bridge!.devices[0] as any).enabled = false;
        expect(issuesFor(native, "bridge").some(i => i.code === "service-subtype-missing")).toBe(false);
        const { Host } = makeHost(DeviceTree, "bridge.devices", native);
        render(<Host />);
        selectEntry("Wohnzimmer Licht");
        mountCards();
        subtypeFields().forEach(field => {
            expect(field.getAttribute("aria-invalid")).not.toBe("true");
            expect(field.required).toBe(false);
        });
        expect(screen.queryByText(/^Several services of this type need/)).toBeNull();
        fireEvent.click(within(screen.getByTestId("yahka-editor")).getAllByLabelText("Enabled")[0]);
        expect(subtypeFields().map(field => field.getAttribute("aria-invalid"))).toEqual(["false", "true"]);
        expect(within(screen.getByTestId("yahka-validation")).getAllByText(/Repeated service type/).length).toBe(1);
    });
});

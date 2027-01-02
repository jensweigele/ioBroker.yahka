// Labels and info tips on all form fields.
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import CameraList from "../components/CameraList";
import DeviceTree from "../components/DeviceTree";
import { ParameterEditor } from "./params/ParameterEditor";
import { makeHost, selectEntry } from "../../test/harness";
import { fixture } from "../../test/helpers";

afterEach(cleanup);

const tipIds = (): string[] =>
    screen.queryAllByTestId(/^yahka-tip-/).map(el => el.getAttribute("data-testid")?.replace("yahka-tip-", "") ?? "");

/** number of helper texts of the form control that holds `input` */
const helperTexts = (input: HTMLElement): number =>
    input.closest(".MuiFormControl-root")?.querySelectorAll(".MuiFormHelperText-root").length ?? -1;

describe("device form", () => {
    it("has a tip next to every field and keeps hints out of the helper text", () => {
        const { Host } = makeHost(DeviceTree, "bridge.devices", fixture("b-typical-bridge.v1.expected"));
        render(<Host />);
        selectEntry(
            ((fixture("b-typical-bridge.v1.expected").bridge?.devices ?? []) as Array<{ name: string }>)[0].name,
        );
        const ids = tipIds();
        // folders are managed in the tree only: no Group field
        expect(ids).not.toContain("group");
        for (const id of ["enabled", "name", "manufacturer", "model", "serial", "firmware", "category"]) {
            expect(ids).toContain(id);
        }
        expect(ids).toContain("availableState");
        expect(ids).toContain("publishAsOwn");
        // hints live in the tips: no helper text at all while nothing is wrong
        for (const id of ["yahka-name"]) {
            expect(helperTexts(screen.getByTestId(id))).toBe(0);
        }
        expect(screen.getByTestId("yahka-tip-name").getAttribute("aria-label")).toBe("More information: Name");
    });

    it("opens the long text of an identity field", () => {
        const { Host } = makeHost(DeviceTree, "bridge.devices", fixture("b-typical-bridge.v1.expected"));
        render(<Host />);
        selectEntry(
            ((fixture("b-typical-bridge.v1.expected").bridge?.devices ?? []) as Array<{ name: string }>)[0].name,
        );
        fireEvent.click(screen.getByTestId("yahka-tip-name"));
        expect(screen.getByRole("dialog").textContent).toContain("HomeKit identity");
    });
});

describe("camera form", () => {
    const open = (): void => {
        const { Host } = makeHost(CameraList, "cameras", fixture("c-camera.v1.expected"));
        render(<Host />);
        selectEntry("Haustür Kamera");
    };

    it("has a tip on every field, the pairing and network fields included", () => {
        open();
        const ids = tipIds();
        expect(ids).not.toContain("group");
        for (const id of [
            "enabled",
            "name",
            "username",
            "pincode",
            "port",
            "interface",
            "advertiser",
            "source",
            "codec",
            "numberOfStreams",
            "maxWidth",
            "maxHeight",
            "maxFPS",
            "enableAudio",
            "verboseLogging",
            "ffmpegSnapshot",
            "ffmpegStream",
            "ffmpegStreamAudio",
        ]) {
            expect(ids, id).toContain(id);
        }
    });

    it("shows the pincode error and not the hint as helper text", () => {
        open();
        const pin = screen.getByTestId("yahka-pincode");
        expect(helperTexts(pin)).toBe(0);
        fireEvent.change(pin, { target: { value: "12" } });
        expect(screen.getByText("Format: 123-45-678")).toBeTruthy();
        expect(helperTexts(pin)).toBe(1);
    });

    it("the Advanced Settings button expands the ffmpeg editors", () => {
        open();
        const button = screen.getByRole("button", { name: "Advanced Settings" });
        expect(button.getAttribute("aria-expanded")).toBe("false");
        fireEvent.click(button);
        expect(button.getAttribute("aria-expanded")).toBe("true");
        expect(screen.getByTestId(/^yahka-ffmpeg-.*:snapshot$/)).toBeTruthy();
    });

    it("hints at a firmware format HomeKit does not know, without an error", () => {
        open();
        const firmware = screen.getByTestId("yahka-firmware");
        expect(helperTexts(firmware)).toBe(0);
        fireEvent.change(firmware, { target: { value: "v1.2.3.4_5" } });
        expect(screen.getByText(/up to three numbers/)).toBeTruthy();
        expect(firmware.getAttribute("aria-invalid")).toBe("false");
        fireEvent.change(firmware, { target: { value: "1.2.3" } });
        expect(helperTexts(firmware)).toBe(0);
    });
});

describe("parameter editors", () => {
    const cases: Array<[string, unknown, string[]]> = [
        ["const", 1, ["constValue"]],
        ["inverse", 100, ["inverseMax"]],
        ["ioBroker.State", "a.b", ["state"]],
        ["ioBroker.MultiState", [{ readState: "a.b" }], ["multiRead", "multiWrite"]],
        ["scaleInt", {}, ["scaleHkMin", "scaleHkMax", "scaleIoMin", "scaleIoMax"]],
        ["map", { mappings: [{ left: 1, right: 2 }] }, ["mapSimple", "mapIo", "mapHk"]],
        ["ioBroker.homematic.Dimmer.On", {}, ["levelState", "restoreLevel", "defaultLevel"]],
        ["ioBroker.homematic.WindowCovering.TargetPosition", {}, ["coveringLevel", "coveringWorking"]],
    ];
    it.each(cases)("%s has a tip on each field", (functionName, value, expected) => {
        render(
            <ParameterEditor
                functionName={functionName}
                value={value}
                onChange={() => undefined}
            />,
        );
        expect(tipIds().sort()).toEqual([...expected].sort());
    });
});

/** a label, aria-label or aria-labelledby that names the control */
function hasName(el: HTMLElement): boolean {
    if (el.getAttribute("aria-label")?.trim()) {
        return true;
    }
    const ids = el.getAttribute("aria-labelledby")?.split(/\s+/).filter(Boolean) ?? [];
    if (ids.some(id => document.getElementById(id)?.textContent?.trim())) {
        return true;
    }
    const labels = (el as HTMLInputElement).labels;
    return Boolean(labels && Array.from(labels).some(l => l.textContent?.trim()));
}

describe("every form control is named (device, services and camera editors)", () => {
    const roles = ["textbox", "combobox", "checkbox", "switch", "spinbutton", "radio"];
    const unnamed = (): string[] =>
        roles
            .flatMap(role => screen.queryAllByRole(role))
            .filter(el => !hasName(el))
            .map(el => `${el.tagName} ${el.getAttribute("data-testid") ?? el.getAttribute("class")?.slice(0, 40)}`);

    it("device with services and characteristics", () => {
        const { Host } = makeHost(DeviceTree, "bridge.devices", fixture("b-typical-bridge.v1.expected"));
        render(<Host />);
        selectEntry("Wohnzimmer Licht");
        // open every service and characteristic row (the properties and parameter editors live inside)
        for (let round = 0; round < 4; round++) {
            for (const toggle of screen
                .queryAllByRole("button")
                .filter(b => b.getAttribute("aria-expanded") === "false")) {
                fireEvent.click(toggle);
            }
        }
        expect(roles.flatMap(role => screen.queryAllByRole(role)).length).toBeGreaterThan(20);
        expect(unnamed()).toEqual([]);
    });

    it("camera", () => {
        const { Host } = makeHost(CameraList, "cameras", fixture("c-camera.v1.expected"));
        render(<Host />);
        selectEntry("Haustür Kamera");
        expect(unnamed()).toEqual([]);
    });
});

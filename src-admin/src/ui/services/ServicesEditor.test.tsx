import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import DeviceTree from "../../components/DeviceTree";
import CameraList from "../../components/CameraList";
import {
    allFunctionEntries,
    choose,
    chooseCustomCharacteristic,
    chooseFunction,
    openFunctionMenu,
    comboByLabel,
    functionMenuByLabel,
    makeHost,
    selectEntry,
    mountCards,
} from "../../../test/harness";
import { fixture } from "../../../test/helpers";

afterEach(cleanup);

const char = (name: string): HTMLElement => screen.getByTestId(`yahka-char-${name}`);
const combo = (root: HTMLElement, name: string): HTMLElement => comboByLabel(root, name);

describe("services and characteristics", () => {
    const open = (name = "Wohnzimmer Licht", native = fixture("b-typical-bridge.v1.expected")) => {
        const host = makeHost(DeviceTree, "bridge.devices", native);
        render(<host.Host />);
        selectEntry(name);
        mountCards();
        return host.handle;
    };

    it("lists all characteristics of the type, with enable/disable", () => {
        const handle = open();
        for (const name of ["On", "Brightness", "Hue", "Saturation", "Name"]) {
            expect(char(name)).toBeTruthy();
        }
        // Saturation is configured but disabled; ColorTemperature is not offered by the stub, On is required
        fireEvent.click(within(char("Saturation")).getByLabelText("Enabled", { selector: "input" }));
        const saturation = handle
            .current()
            .bridge.devices[0].services[0].characteristics.find((c: any) => c.name === "Saturation");
        expect(saturation.enabled).toBe(true);
    });

    it("enabling an unconfigured characteristic creates its config entry", () => {
        const handle = open("Heizung Bad");
        const before = handle.current().bridge.devices[1].services[0].characteristics.length;
        fireEvent.click(within(char("CurrentRelativeHumidity")).getByLabelText("Enabled", { selector: "input" }));
        const chars = handle.current().bridge.devices[1].services[0].characteristics;
        expect(chars).toHaveLength(before + 1);
        expect(chars[before]).toEqual({ name: "CurrentRelativeHumidity", enabled: true });
    });

    it("shows the HAP defaults and writes edited properties", () => {
        const handle = open("Heizung Bad");
        const field = within(char("TargetTemperature")).getByLabelText<HTMLInputElement>("Minimal value", {
            selector: "input",
        });
        expect(field.placeholder).toBe("10");
        fireEvent.change(field, { target: { value: "7" } });
        const c = handle
            .current()
            .bridge.devices[1].services[0].characteristics.find((x: any) => x.name === "TargetTemperature");
        expect(c.properties).toEqual({ minValue: 7, maxValue: 30, minStep: 0.5 });
        // clearing removes the property again
        fireEvent.change(field, { target: { value: "" } });
        expect(
            handle
                .current()
                .bridge.devices[1].services[0].characteristics.find((x: any) => x.name === "TargetTemperature")
                .properties,
        ).toEqual({ maxValue: 30, minStep: 0.5 });
    });

    it("focusing a property without a change writes nothing", () => {
        const handle = open("Heizung Bad");
        const field = within(char("TargetTemperature")).getByLabelText("Minimal value", { selector: "input" });
        fireEvent.focus(field);
        fireEvent.blur(field);
        expect(handle.onChange).not.toHaveBeenCalled();
    });

    it("inOut function select writes the function and keeps the parameters, a state edit writes the id", () => {
        const handle = open("Heizung Bad");
        chooseFunction(functionMenuByLabel(char("CurrentTemperature"), "In-Out Data"), /State \(deferred\)/);
        let c = handle.current().bridge.devices[1].services[0].characteristics[0];
        expect(c).toMatchObject({
            name: "CurrentTemperature",
            inOutFunction: "ioBroker.State.Defered",
            inOutParameters: "hm-rpc.1.000A1B2C3D4E5F.1.ACTUAL_TEMPERATURE",
        });
        fireEvent.change(within(char("CurrentTemperature")).getAllByLabelText("State", { selector: "input" })[0], {
            target: { value: "x.y" },
        });
        c = handle.current().bridge.devices[1].services[0].characteristics[0];
        expect(c.inOutParameters).toBe("x.y");
        // the empty selection removes the key like the legacy select
        chooseFunction(functionMenuByLabel(char("CurrentTemperature"), "In-Out Data"), /^None/);
        expect("inOutFunction" in handle.current().bridge.devices[1].services[0].characteristics[0]).toBe(false);
    });

    it("adds a custom characteristic including a Community: one, and removes it again", () => {
        const handle = open("Wohnzimmer Licht");
        chooseCustomCharacteristic(screen.getAllByTestId("yahka-service")[0], /Community: Watts/);
        fireEvent.click(screen.getAllByText("Add")[0]);
        const chars = handle.current().bridge.devices[0].services[0].characteristics;
        expect(chars[chars.length - 1]).toEqual({
            name: "Community: Watts",
            enabled: true,
            customCharacteristic: true,
        });
        fireEvent.click(screen.getByLabelText("Delete Consumption (Community: Watts)"));
        expect(
            handle
                .current()
                .bridge.devices[0].services[0].characteristics.some((c: any) => c.name === "Community: Watts"),
        ).toBe(false);
    });

    it("a configured community service shows its own characteristics and keeps the stored config", () => {
        const native = fixture("b-typical-bridge.v1.expected");
        const stored = {
            type: "Community: NotificationService",
            name: "Meldung",
            subType: "n1",
            characteristics: [
                // added by hand, the only way while the type did not offer it
                {
                    name: "Community: NotificationText",
                    enabled: true,
                    customCharacteristic: true,
                    inOutFunction: "ioBroker.State",
                    inOutParameters: "a.text",
                },
            ],
        };
        native.bridge!.devices[4].services.push(JSON.parse(JSON.stringify(stored)));
        const handle = open("Garagentor", native);
        for (const name of ["NotificationCode", "NotificationText", "LastEventTime"]) {
            expect(char(`Community: ${name}`)).toBeTruthy();
        }
        expect(handle.onChange).not.toHaveBeenCalled();
        fireEvent.change(
            within(char("Community: NotificationText")).getAllByLabelText("State", { selector: "input" })[0],
            { target: { value: "b.text" } },
        );
        // only the edited value differs: the other offered characteristics are not written
        expect(handle.current().bridge.devices[4].services[1]).toEqual({
            ...stored,
            characteristics: [{ ...stored.characteristics[0], inOutParameters: "b.text" }],
        });
    });

    // two smaller tests instead of one long one: every edit re-renders the device, so the sum grows quickly under load
    const addNotificationService = () => {
        const handle = open("Garagentor");
        fireEvent.click(screen.getByText("Add Service"));
        const services = () => handle.current().bridge.devices[4].services;
        expect(services()).toHaveLength(2);
        const panel = screen.getAllByTestId("yahka-service")[1];
        chooseFunction(functionMenuByLabel(panel, "Service Type"), /Community: NotificationService/);
        expect(services()[1].type).toBe("Community: NotificationService");
        return { services, panel };
    };

    it("add service, pick a community type, set name and subType", () => {
        const { services, panel } = addNotificationService();
        fireEvent.change(within(panel).getByLabelText("Service Name"), { target: { value: "Meldung" } });
        fireEvent.change(within(panel).getByLabelText(/^Service Subtype/), { target: { value: "n1" } });
        expect(services()[1]).toMatchObject({ name: "Meldung", subType: "n1" });
    });

    it("a new service: linkTo and primary", () => {
        const { services, panel } = addNotificationService();
        choose(combo(panel, "Link to"), /^Garagentor/);
        fireEvent.click(within(panel).getByLabelText("Primary Service"));
        expect(services()[1]).toMatchObject({ linkTo: "Garagentor", isPrimary: true });
    });

    it("a new service: hidden, disabled, then delete", () => {
        const { services, panel } = addNotificationService();
        fireEvent.click(within(panel).getByLabelText("Hidden Service"));
        fireEvent.click(within(panel).getAllByLabelText("Enabled")[0]);
        expect(services()[1]).toMatchObject({ isHidden: true, enabled: false });
        fireEvent.click(within(panel).getByLabelText("Delete service"));
        expect(services()).toHaveLength(1);
    });

    it("legacy service type names are shown as the type the runtime serves, without a write", () => {
        const native = fixture("b-typical-bridge.v1.expected");
        native.bridge!.devices[1].services[0].type = "BatteryService";
        const handle = open("Heizung Bad", native);
        const panel = screen.getAllByTestId("yahka-service")[0];
        expect(functionMenuByLabel(panel, "Service Type").textContent).toBe("Battery");
        expect(within(panel).getByText('Stored as "BatteryService", served as "Battery".')).toBeTruthy();
        expect(handle.onChange).not.toHaveBeenCalled();
    });

    it("shows a subtype that 1.1.6 stored as a number", () => {
        const native = fixture("b-typical-bridge.v1.expected");
        const { services } = native.bridge!.devices[0];
        services.push({ name: "Zweite", type: "Lightbulb", subType: 2 as unknown as string, characteristics: [] });
        open("Wohnzimmer Licht", native);
        const fields = screen.getAllByTestId<HTMLInputElement>("yahka-service-subtype");
        expect(fields.map(field => field.value)).toEqual(["", "2"]);
        expect(fields[1].getAttribute("aria-invalid")).toBe("false");
    });

    it("the category dropdown is populated (#456) and writes a number", () => {
        const handle = open("Wohnzimmer Licht");
        const select = screen.getByRole("combobox", { name: "Category" });
        expect(select.textContent).toBe("Lightbulb");
        chooseFunction(select, "Fan");
        expect(handle.current().bridge.devices[0].category).toBe(3);
        // a two-level menu: groups plus the direct entries Other, Bridge and Sensor
        openFunctionMenu(screen.getByRole("combobox", { name: "Category" }));
        expect(screen.getAllByRole("menuitem").length).toBe(8);
        expect(allFunctionEntries().length).toBe(36);
    });

    it("own device switch pre-fills username/pincode/port/advertiser once", () => {
        const handle = open("Wohnzimmer Licht");
        fireEvent.click(screen.getByLabelText("Publish as own device"));
        const device = handle.current().bridge.devices[0];
        expect(device.publishAsOwnDevice).toBe(true);
        expect(device.username).toMatch(/^([0-9a-f]{2}:){5}[0-9a-f]{2}$/);
        expect(device.pincode).toMatch(/^\d{3}-\d{2}-\d{3}$/);
        expect(device).toMatchObject({
            port: 0,
            advertiser: "ciao",
            useCiaoAdvertiser: true,
            useLegacyAdvertiser: false,
        });
        expect(handle.onChange).toHaveBeenCalledTimes(1);
    });
});

describe("IP camera editor", () => {
    const open = () => {
        const host = makeHost(CameraList, "cameras", fixture("c-camera.v1.expected"));
        render(<host.Host />);
        selectEntry("Haustür Kamera");
        mountCards();
        return host.handle;
    };

    it("edits stream properties as numbers and flags", () => {
        const handle = open();
        fireEvent.change(screen.getByLabelText("Source"), { target: { value: "rtsp://x" } });
        fireEvent.change(screen.getByLabelText("Maximum frame rate"), { target: { value: "15" } });
        fireEvent.click(screen.getByLabelText("Enable Audio"));
        expect(handle.current().cameras[0]).toMatchObject({ source: "rtsp://x", maxFPS: 15, enableAudio: true });
    });

    it("validates the ffmpeg JSON: invalid JSON blocks saving and is not written, valid JSON is written", () => {
        const handle = open();
        const area = screen.getByTestId<HTMLTextAreaElement>(/^yahka-ffmpeg-.*:snapshot$/);
        const original = handle.current().cameras[0].ffmpegCommandLine.snapshot;
        fireEvent.change(area, { target: { value: '["-a", ' } });
        expect(handle.current().cameras[0].ffmpegCommandLine.snapshot).toEqual(original);
        expect(handle.onError).toHaveBeenLastCalledWith(
            "cameras",
            expect.stringContaining("FFMPEG Command Line - Snapshot"),
        );
        fireEvent.change(area, { target: { value: '["-re", "-i", "${source}"]' } });
        expect(handle.current().cameras[0].ffmpegCommandLine.snapshot).toEqual(["-re", "-i", "${source}"]);
        expect(handle.onError).toHaveBeenLastCalledWith("cameras", undefined);
        fireEvent.change(area, { target: { value: '{"a":1}' } });
        expect(handle.onError).toHaveBeenLastCalledWith("cameras", expect.stringContaining("JSON array"));
    });

    it("resets to the default and the webcam template", () => {
        const handle = open();
        const buttons = within(
            screen.getByTestId(/^yahka-ffmpeg-.*:stream$/).closest("div.MuiBox-root") as HTMLElement,
        );
        fireEvent.click(buttons.getByText("Use webcam template"));
        expect(handle.current().cameras[0].ffmpegCommandLine.stream).toContain("dshow");
        fireEvent.click(buttons.getByText("Reset to default"));
        expect(handle.current().cameras[0].ffmpegCommandLine.stream).not.toContain("dshow");
        expect(handle.current().cameras[0].ffmpegCommandLine.stream).toContain("${codec}");
        // snapshot, streamAudio of the camera are untouched
        expect(handle.current().cameras[0].ffmpegCommandLine.streamAudio).toEqual([]);
    });

    it("camera services use the same editor", () => {
        const handle = open();
        expect(screen.getAllByTestId("yahka-service")).toHaveLength(1);
        fireEvent.click(screen.getByText("Add Service"));
        expect(handle.current().cameras[0].services).toHaveLength(2);
    });
});

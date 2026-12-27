import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import CameraList from "../components/CameraList";
import DeviceTree from "../components/DeviceTree";
import { errorSummary, issuesFor } from "../lib/validation";
import { makeHost, selectEntry } from "../../test/harness";
import { clone, fixture } from "../../test/helpers";

afterEach(cleanup);

const panel = (): HTMLElement => screen.getByTestId("yahka-validation");
const severities = (): string[] =>
    within(panel())
        .getAllByRole("alert")
        .map(a => a.getAttribute("data-severity") ?? "blocked");

describe("validation panel", () => {
    it("duplicate device names: warning, does not block saving", () => {
        const { Host, handle } = makeHost(DeviceTree, "bridge.devices", fixture("d-legacy-edge.v1.expected"));
        render(<Host />);
        expect(severities()).toContain("warn");
        expect(severities()).not.toContain("error");
        expect(within(panel()).getByText("Same name in one folder")).toBeTruthy();
        expect(handle.onError).toHaveBeenLastCalledWith("bridge.devices", undefined);
    });

    it("a script conversion is only an info hint", () => {
        const { Host } = makeHost(DeviceTree, "bridge.devices", fixture("d-legacy-edge.v1.expected"));
        render(<Host />);
        expect(severities()).toContain("info");
    });

    it("duplicate usernames: error, blocks saving through onError, and clears when fixed", () => {
        const native = fixture("b-typical-bridge.v1.expected");
        native.bridge!.devices[4].username = native.bridge!.username;
        const { Host, handle } = makeHost(DeviceTree, "bridge.devices", native);
        render(<Host />);
        expect(severities()).toContain("error");
        expect(within(panel()).getByText("Duplicate username")).toBeTruthy();
        expect(handle.onError).toHaveBeenLastCalledWith("bridge.devices", expect.stringContaining("already used"));
        selectEntry("Garagentor");
        fireEvent.change(screen.getByTestId("yahka-username"), { target: { value: "5e:22:91:c4:7a:10" } });
        expect(handle.onError).toHaveBeenLastCalledWith("bridge.devices", undefined);
        expect(screen.queryByText("Duplicate username")).toBeNull();
    });

    it("a repeated service type without subType is an error that blocks saving but the editor still opens", () => {
        const native = fixture("b-typical-bridge.v1.expected");
        const dev = native.bridge!.devices[0] as any;
        dev.services = [
            { name: "One", type: "Lightbulb", subType: "", characteristics: [] },
            { name: "Two", type: "Lightbulb", subType: "", characteristics: [] },
        ];
        const { Host, handle } = makeHost(DeviceTree, "bridge.devices", native);
        render(<Host />);
        expect(severities()).toContain("error");
        expect(handle.onError).toHaveBeenLastCalledWith(
            "bridge.devices",
            expect.stringContaining("Give this service a unique subtype"),
        );
        selectEntry(dev.name);
        expect(screen.getAllByTestId("yahka-service").length).toBe(2);
    });

    it("bad MAC and bad PIN are errors (own device), shown inline as well", () => {
        const native = fixture("b-typical-bridge.v1.expected");
        native.bridge!.devices[4].username = "zz:22:91:c4:7a:10";
        native.bridge!.devices[4].pincode = "12345678";
        const { Host, handle } = makeHost(DeviceTree, "bridge.devices", native);
        render(<Host />);
        expect(within(panel()).getByText("Invalid username")).toBeTruthy();
        expect(within(panel()).getByText("Invalid pincode")).toBeTruthy();
        expect(handle.onError).toHaveBeenLastCalledWith("bridge.devices", expect.stringContaining("pincode"));
        selectEntry("Garagentor");
        expect(screen.getByText("Format: AA:BB:CC:DD:EE:FF")).toBeTruthy();
        expect(screen.getByText("Format: 123-45-678")).toBeTruthy();
    });

    it("camera errors go to the cameras attribute", () => {
        const native = fixture("c-camera.v1.expected");
        native.cameras![0].pincode = "abc";
        const { Host, handle } = makeHost(CameraList, "cameras", native);
        render(<Host />);
        expect(handle.onError).toHaveBeenLastCalledWith("cameras", expect.stringContaining("cameras[0].pincode"));
        // the devices tab does not see camera issues
        cleanup();
        const devices = makeHost(DeviceTree, "bridge.devices", native);
        render(<devices.Host />);
        expect(devices.handle.onError).toHaveBeenLastCalledWith("bridge.devices", undefined);
    });

    it("a camera username that equals the bridge username is a duplicate error", () => {
        const native = fixture("c-camera.v1.expected");
        native.cameras![0].username = native.bridge!.username;
        const { Host, handle } = makeHost(CameraList, "cameras", native);
        render(<Host />);
        expect(handle.onError).toHaveBeenLastCalledWith("cameras", expect.stringContaining("already used"));
    });

    it("a device without a name is a warning with a placeholder, not an error", () => {
        const native = fixture("b-typical-bridge.v1.expected");
        delete (native.bridge!.devices[0] as { name?: string }).name;
        const { Host, handle } = makeHost(DeviceTree, "bridge.devices", native);
        render(<Host />);
        expect(within(panel()).getByText("Device without a name")).toBeTruthy();
        expect(handle.onError).toHaveBeenLastCalledWith("bridge.devices", undefined);
    });

    it("a fresh install (no username yet) does not block the first save", () => {
        const { Host, handle } = makeHost(DeviceTree, "bridge.devices", fixture("a-fresh.v1.expected"));
        render(<Host />);
        expect(handle.onError).toHaveBeenLastCalledWith("bridge.devices", undefined);
        expect(screen.queryByTestId("yahka-validation")).toBeNull();
    });

    it("a valid config shows no panel and clears the error", () => {
        const { Host, handle } = makeHost(DeviceTree, "bridge.devices", fixture("b-typical-bridge.v1.expected"));
        render(<Host />);
        expect(screen.queryByTestId("yahka-validation")).toBeNull();
        expect(handle.onError).toHaveBeenLastCalledWith("bridge.devices", undefined);
    });
});

describe("validation helpers", () => {
    it("errorSummary is undefined without errors and lists every error otherwise", () => {
        const ok = fixture("b-typical-bridge.v1.expected");
        expect(errorSummary(issuesFor(ok, "bridge"))).toBeUndefined();
        const bad = clone(ok);
        bad.bridge!.pincode = "x";
        bad.bridge!.devices[4].username = "y";
        const summary = errorSummary(issuesFor(bad, "bridge"));
        expect(summary).toContain("bridge.pincode");
        expect(summary).toContain("bridge.devices[4].username");
    });
});

describe("onError identity", () => {
    it("a new onError function on every render does not clear a live ffmpeg error", () => {
        const { Host, handle } = makeHost(CameraList, "cameras", fixture("c-camera.v1.expected"));
        render(<Host />);
        selectEntry("Haustür Kamera");
        fireEvent.change(screen.getByTestId(/^yahka-ffmpeg-.*:stream$/), { target: { value: "{ not json" } });
        fireEvent.change(screen.getByLabelText("Maximum frame rate"), { target: { value: "15" } });
        fireEvent.change(screen.getByLabelText("Maximum frame rate"), { target: { value: "16" } });
        const calls = handle.onError.mock.calls.filter(([attr]) => attr === "cameras");
        expect(calls[calls.length - 1][1]).toEqual(expect.stringContaining("FFMPEG"));
    });
});

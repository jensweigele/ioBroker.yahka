import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { BridgeAdvertiser, BridgeInterface } from "./BridgeFields";
import CameraList from "./CameraList";
import DeviceTree from "./DeviceTree";
import { addViaDialog, choose, entry, makeHost, mountCards, selectEntry } from "../../test/harness";
import { rowAction } from "../../test/nav-helpers";
import { clone, fixture, V1_FIXTURES } from "../../test/helpers";

afterEach(cleanup);

describe("round trip: load, view, save without edits is a no-op", () => {
    // One `it` per fixture, component and device: each stays far below the default timeout even on a loaded machine
    // (the b-typical-bridge fixture used to be a single test that took 40 s under load).
    const VIEW_COMPONENTS = [
        [DeviceTree, "bridge.devices", "device"],
        [CameraList, "cameras", "camera"],
    ] as const;
    for (const name of V1_FIXTURES) {
        const loaded = fixture(name);
        for (const [Component, attr, label] of VIEW_COMPONENTS) {
            const list = (attr === "cameras" ? loaded.cameras : loaded.bridge?.devices) ?? [];
            const indexes = list.length ? list.map((_, i) => i) : [-1];
            // list-less fixtures still render the (empty) list once
            it.each(indexes)(`${name}: viewing ${label} #%i never writes and never mutates`, index => {
                const original = fixture(name);
                const input = clone(original);
                const { Host, handle } = makeHost(Component, attr, input);
                render(<Host />);
                const entries = screen.queryAllByTestId("yahka-entry");
                const targets = index < 0 ? [] : entries.slice(index, index + 1);
                if (index >= 0) {
                    expect(entries.length).toBe(list.length);
                }
                for (const el of targets) {
                    fireEvent.click(within(el).getAllByRole("button")[0]);
                    // open every collapsed panel as well
                    for (const summary of document.querySelectorAll('[aria-expanded="false"]')) {
                        fireEvent.click(summary);
                    }
                }
                expect(handle.onChange).not.toHaveBeenCalled();
                expect(handle.current()).toEqual(original);
                if (index < 0) {
                    expect(entries).toHaveLength(0);
                } else if (entries.length >= 2) {
                    // switching to another device while panels are open must not write either
                    fireEvent.click(within(entries[(index + 1) % entries.length]).getAllByRole("button")[0]);
                    expect(handle.onChange).not.toHaveBeenCalled();
                    expect(handle.current()).toEqual(original);
                }
                // saving = native as it is: deep-equal with the loaded fixture (byte-identical JSON)
                expect(JSON.stringify(input)).toBe(JSON.stringify(original));
            });
        }
        it(`${name}: the bridge fields do not write either`, () => {
            const original = fixture(name);
            const input = clone(original);
            const bridgeHost = makeHost(BridgeAdvertiser, "bridge.advertiser", input);
            render(<bridgeHost.Host />);
            const ifaceHost = makeHost(BridgeInterface, "bridge.interface", input);
            render(<ifaceHost.Host />);
            expect(bridgeHost.handle.onChange).not.toHaveBeenCalled();
            expect(ifaceHost.handle.onChange).not.toHaveBeenCalled();
            expect(JSON.stringify(input)).toBe(JSON.stringify(original));
        });
    }
});

describe("unknown keys are preserved", () => {
    it("an edit keeps unknown keys on the device, service and characteristic", () => {
        const native = fixture("b-typical-bridge.v1.expected");
        native.futureKey = { a: 1 };
        native.bridge!.devices[1].futureDeviceKey = [1, 2];
        native.bridge!.devices[1].services[0].futureServiceKey = "x";
        native.bridge!.devices[1].services[0].characteristics[0].futureCharKey = true;
        const { Host, handle } = makeHost(DeviceTree, "bridge.devices", native);
        render(<Host />);
        selectEntry("Heizung Bad");
        fireEvent.change(screen.getByTestId("yahka-name"), { target: { value: "Heizung Bad X" } });
        mountCards();
        // toggle a characteristic and edit its state
        fireEvent.click(
            within(screen.getByTestId("yahka-char-CurrentTemperature")).getByLabelText("Enabled", {
                selector: "input",
            }),
        );
        const device = handle.current().bridge.devices[1];
        expect(device.futureDeviceKey).toEqual([1, 2]);
        expect(device.services[0].futureServiceKey).toBe("x");
        expect(device.services[0].characteristics.find((c: any) => c.name === "CurrentTemperature").futureCharKey).toBe(
            true,
        );
        expect(handle.current().futureKey).toEqual({ a: 1 });
        // always the FULL native (admin replaces its data with the payload)
        for (const [payload] of handle.onChange.mock.calls) {
            expect(payload).toHaveProperty("bridge");
            expect(payload).toHaveProperty("cameras");
            expect(payload).toHaveProperty("configVersion");
        }
    });
});

describe("a device without a name (#521)", () => {
    const nameless = () => ({
        configVersion: 1,
        firstTimeInitialized: true,
        bridge: {
            ident: "Yahka-0",
            name: "Yahka-0",
            username: "3c:a1:7e:52:0b:d4",
            pincode: "031-45-154",
            devices: [{ enabled: true, services: [] }],
        },
        cameras: [],
    });

    it("shows a placeholder for nameless devices and never writes a fixed name", () => {
        const { Host, handle } = makeHost(DeviceTree, "bridge.devices", nameless());
        render(<Host />);
        expect(screen.getByText(/\(no name\)/)).toBeTruthy();
        // select the nameless first device, change another field: the name stays missing
        const row = screen.getAllByTestId("yahka-entry").find(el => el.textContent?.includes("(no name)"))!;
        fireEvent.click(within(row).getAllByRole("button")[0]);
        fireEvent.change(screen.getByLabelText("Manufacturer"), { target: { value: "ACME" } });
        const devices = handle.current().bridge.devices;
        const edited = devices.find((d: any) => d && d.manufacturer === "ACME");
        expect("name" in edited).toBe(false);
    });
});

describe("tree: grouping, search, expand and collapse", () => {
    it("filters by search text", () => {
        const { Host } = makeHost(DeviceTree, "bridge.devices", fixture("b-typical-bridge.v1.expected"));
        render(<Host />);
        fireEvent.change(screen.getByTestId("yahka-search"), { target: { value: "rollladen" } });
        expect(screen.getAllByTestId("yahka-entry")).toHaveLength(1);
        expect(screen.getByText("Rollladen Küche")).toBeTruthy();
        fireEvent.change(screen.getByTestId("yahka-search"), { target: { value: "nope" } });
        expect(screen.queryAllByTestId("yahka-entry")).toHaveLength(0);
        expect(screen.getByText("No devices found.")).toBeTruthy();
    });

    it("collapses and expands all groups", () => {
        const { Host } = makeHost(DeviceTree, "bridge.devices", fixture("b-typical-bridge.v1.expected"));
        render(<Host />);
        expect(screen.getAllByTestId("yahka-entry")).toHaveLength(5);
        fireEvent.click(screen.getByLabelText("Collapse all groups"));
        expect(screen.queryAllByTestId("yahka-entry")).toHaveLength(0);
        fireEvent.click(screen.getByLabelText("Expand all groups"));
        expect(screen.getAllByTestId("yahka-entry")).toHaveLength(5);
    });
});

describe("tree actions", () => {
    it("add device appends a custom device with the object-form write and selects it", () => {
        const { Host, handle } = makeHost(DeviceTree, "bridge.devices", fixture("b-typical-bridge.v1.expected"));
        render(<Host />);
        addViaDialog();
        expect(handle.onChange).toHaveBeenCalledTimes(1);
        expect(handle.onChange.mock.calls[0][0]).toHaveProperty("cameras");
        const devices = handle.current().bridge.devices;
        expect(devices).toHaveLength(6);
        expect(devices[5]).toMatchObject({ configType: "customdevice", enabled: true, services: [] });
        expect(screen.getByTestId<HTMLInputElement>("yahka-name").value).toBe(devices[5].name);
    });

    it("add camera (CameraList) gets a fresh username, its own HomeKit ID and port 0", () => {
        const { Host, handle } = makeHost(CameraList, "cameras", fixture("c-camera.v1.expected"));
        render(<Host />);
        addViaDialog();
        const cameras = handle.current().cameras;
        expect(cameras).toHaveLength(2);
        expect(cameras[1]).toMatchObject({ configType: "ipcamera", port: 0 });
        expect(cameras[1].hapUuidSeed).toMatch(/^Camera:[0-9a-f]{8}$/);
        expect(cameras[1].username).toMatch(/^([0-9a-f]{2}:){5}[0-9a-f]{2}$/);
        expect(cameras[1].username).not.toBe(cameras[0].username);
        expect(handle.onChange.mock.calls[0][0]).toHaveProperty("bridge");
    });

    it('duplicate of an own device regenerates the username, port 0, "<name> copy"', () => {
        const { Host, handle } = makeHost(DeviceTree, "bridge.devices", fixture("b-typical-bridge.v1.expected"));
        render(<Host />);
        rowAction("Garagentor", "Duplicate");
        const devices = handle.current().bridge.devices;
        expect(devices).toHaveLength(6);
        const copy = devices[5];
        expect(copy.name).toBe("Garagentor copy");
        expect(copy.username).not.toBe(devices[4].username);
        expect(copy.username).toMatch(/^([0-9a-f]{2}:){5}[0-9a-f]{2}$/);
        expect(copy.port).toBe(0);
        // the source and the order of all others are unchanged
        expect(devices.slice(0, 5)).toEqual(fixture("b-typical-bridge.v1.expected").bridge!.devices);
        // second duplicate
        rowAction("Garagentor", "Duplicate");
        expect(handle.current().bridge.devices[6].name).toBe("Garagentor copy 2");
    });

    it("duplicate of a camera regenerates username and HomeKit ID", () => {
        const native = fixture("c-camera.v1.expected");
        native.cameras![0].hapUuidSeed = "old-id";
        native.cameras![0].port = 51999;
        const { Host, handle } = makeHost(CameraList, "cameras", native);
        render(<Host />);
        rowAction("Haustür Kamera", "Duplicate");
        const [source, copy] = handle.current().cameras;
        expect(source.hapUuidSeed).toBe("old-id");
        expect(copy.hapUuidSeed).toMatch(/^Camera:[0-9a-f]{8}$/);
        expect(copy.username).not.toBe(source.username);
        expect(copy.port).toBe(0);
        expect(copy.name).toBe("Haustür Kamera copy");
    });

    it("duplicate of a bridged device gets a new random hapUuidSeed", () => {
        const { Host, handle } = makeHost(DeviceTree, "bridge.devices", fixture("b-typical-bridge.v1.expected"));
        render(<Host />);
        rowAction("Heizung Bad", "Duplicate");
        const copy = handle.current().bridge.devices[5];
        expect(copy.name).toBe("Heizung Bad copy");
        expect(copy.hapUuidSeed).toMatch(/^Yahka-0:[0-9a-f]{8}$/);
        // the original keeps its own
        expect(handle.current().bridge.devices[1].hapUuidSeed).toBe("Yahka-0:Heizung Bad");
    });

    it("remove asks for confirmation; cancel keeps, confirm removes", () => {
        const { Host, handle } = makeHost(DeviceTree, "bridge.devices", fixture("b-typical-bridge.v1.expected"));
        render(<Host />);
        rowAction("Flur Dimmer", "Remove");
        expect(screen.getByTestId("yahka-confirm")).toBeTruthy();
        expect(handle.onChange).not.toHaveBeenCalled();
        fireEvent.click(screen.getByText("Cancel"));
        expect(handle.onChange).not.toHaveBeenCalled();
        rowAction("Flur Dimmer", "Remove");
        fireEvent.click(within(screen.getByTestId("yahka-confirm")).getByRole("button", { name: "Remove" }));
        expect(handle.current().bridge.devices.map((d: any) => d.name)).toEqual([
            "Wohnzimmer Licht",
            "Heizung Bad",
            "Rollladen Küche",
            "Garagentor",
        ]);
    });

    it("delete then edit hits the right device (selection is by key, not by index)", () => {
        const { Host, handle } = makeHost(DeviceTree, "bridge.devices", fixture("b-typical-bridge.v1.expected"));
        render(<Host />);
        selectEntry("Rollladen Küche");
        // delete a device that sits before the selected one in the array
        rowAction("Wohnzimmer Licht", "Remove");
        fireEvent.click(within(screen.getByTestId("yahka-confirm")).getByRole("button", { name: "Remove" }));
        expect(screen.getByTestId<HTMLInputElement>("yahka-name").value).toBe("Rollladen Küche");
        fireEvent.change(screen.getByLabelText("Manufacturer"), { target: { value: "ACME" } });
        const devices = handle.current().bridge.devices;
        expect(devices.map((d: any) => d.name)).toEqual([
            "Heizung Bad",
            "Rollladen Küche",
            "Flur Dimmer",
            "Garagentor",
        ]);
        expect(devices[1].manufacturer).toBe("ACME");
        expect(devices[0].manufacturer).toBe("eQ-3");
    });

    it("deleting the selected device clears the editor", () => {
        const { Host } = makeHost(DeviceTree, "bridge.devices", fixture("b-typical-bridge.v1.expected"));
        render(<Host />);
        selectEntry("Flur Dimmer");
        expect(screen.getByTestId("yahka-editor")).toBeTruthy();
        rowAction("Flur Dimmer", "Remove");
        fireEvent.click(within(screen.getByTestId("yahka-confirm")).getByRole("button", { name: "Remove" }));
        expect(screen.queryByTestId("yahka-editor")).toBeNull();
    });
});

describe("identity warnings", () => {
    it("rename warns only for an unpinned bridged device (not pinned, own or camera: pairing follows the username)", () => {
        const native = fixture("b-typical-bridge.v1.expected");
        delete native.bridge!.devices[0].hapUuidSeed;
        const { Host } = makeHost(DeviceTree, "bridge.devices", native);
        render(<Host />);
        // pinned (hapUuidSeed): identity does not follow the name
        selectEntry("Heizung Bad");
        fireEvent.change(screen.getByTestId("yahka-name"), { target: { value: "Heizung Bad neu" } });
        expect(screen.queryByTestId("yahka-rename-warning")).toBeNull();
        // unpinned bridged device
        selectEntry("Wohnzimmer Licht");
        expect(screen.queryByTestId("yahka-rename-warning")).toBeNull();
        fireEvent.change(screen.getByTestId("yahka-name"), { target: { value: "Wohnzimmer Licht 2" } });
        expect(screen.getByTestId("yahka-rename-warning").textContent).toMatch(/identity/);
        // own device: pairing is keyed by the username, a rename keeps it (F6a)
        selectEntry("Garagentor");
        fireEvent.change(screen.getByTestId("yahka-name"), { target: { value: "Garage" } });
        expect(screen.queryByTestId("yahka-rename-warning")).toBeNull();
    });

    it("a camera rename shows no identity warning (F6a)", () => {
        const { Host } = makeHost(CameraList, "cameras", fixture("c-camera.v1.expected"));
        render(<Host />);
        selectEntry("Haustür Kamera");
        expect(screen.queryByTestId("yahka-rename-warning")).toBeNull();
        fireEvent.change(screen.getByTestId("yahka-name"), { target: { value: "Tür" } });
        expect(screen.queryByTestId("yahka-rename-warning")).toBeNull();
    });

    it("a camera's username edit shows the re-pair warning", () => {
        const { Host } = makeHost(CameraList, "cameras", fixture("c-camera.v1.expected"));
        render(<Host />);
        selectEntry("Haustür Kamera");
        expect(screen.queryByTestId("yahka-username-warning")).toBeNull();
        fireEvent.change(screen.getByTestId("yahka-username"), { target: { value: "a2:4f:19:c7:3e:89" } });
        expect(screen.getByTestId("yahka-username-warning").textContent).toMatch(/paired again/);
    });

    it("the own device username shows the same warning", () => {
        const { Host } = makeHost(DeviceTree, "bridge.devices", fixture("b-typical-bridge.v1.expected"));
        render(<Host />);
        selectEntry("Garagentor");
        fireEvent.change(screen.getByTestId("yahka-username"), { target: { value: "5e:22:91:c4:7a:11" } });
        expect(screen.getByTestId("yahka-username-warning")).toBeTruthy();
    });
});

describe("advertiser: enum and legacy flags are written together", () => {
    it("own device", () => {
        const { Host, handle } = makeHost(DeviceTree, "bridge.devices", fixture("b-typical-bridge.v1.expected"));
        render(<Host />);
        selectEntry("Garagentor");
        handle.onChange.mockClear();
        choose(screen.getByRole("combobox", { name: "mDNS Advertiser" }), /Bonjour/);
        expect(handle.onChange).toHaveBeenCalledTimes(1);
        const device = handle.current().bridge.devices[4];
        expect(device).toMatchObject({ advertiser: "bonjour", useLegacyAdvertiser: true, useCiaoAdvertiser: false });
        choose(screen.getByRole("combobox", { name: "mDNS Advertiser" }), /CIAO/);
        expect(handle.current().bridge.devices[4]).toMatchObject({
            advertiser: "ciao",
            useLegacyAdvertiser: false,
            useCiaoAdvertiser: true,
        });
        choose(screen.getByRole("combobox", { name: "mDNS Advertiser" }), /^Avahi/);
        expect(handle.current().bridge.devices[4]).toMatchObject({
            advertiser: "avahi",
            useLegacyAdvertiser: false,
            useCiaoAdvertiser: false,
        });
        choose(screen.getByRole("combobox", { name: "mDNS Advertiser" }), /resolved/);
        expect(handle.current().bridge.devices[4]).toMatchObject({
            advertiser: "resolved",
            useLegacyAdvertiser: false,
            useCiaoAdvertiser: false,
        });
    });

    it("camera", () => {
        const { Host, handle } = makeHost(CameraList, "cameras", fixture("c-camera.v1.expected"));
        render(<Host />);
        selectEntry("Haustür Kamera");
        choose(screen.getByRole("combobox", { name: "mDNS Advertiser" }), /CIAO/);
        expect(handle.onChange).toHaveBeenCalledTimes(1);
        expect(handle.current().cameras[0]).toMatchObject({
            advertiser: "ciao",
            useCiaoAdvertiser: true,
            useLegacyAdvertiser: false,
        });
    });
});

describe("read-only until the config is migrated", () => {
    it("v0 data: buttons are disabled and nothing is written", () => {
        const { Host, handle } = makeHost(DeviceTree, "bridge.devices", fixture("b-typical-bridge.v0"));
        render(<Host />);
        expect(screen.getByTestId<HTMLButtonElement>("yahka-add").disabled).toBe(true);
        expect(
            within(entry("Garagentor")).getByRole<HTMLButtonElement>("button", { name: /^Actions for / }).disabled,
        ).toBe(true);
        expect(handle.onChange).not.toHaveBeenCalled();
        expect(handle.onError).not.toHaveBeenCalledWith("bridge.devices", expect.any(String));
    });
});

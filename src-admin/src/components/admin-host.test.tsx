import type React from "react";
import { useState } from "react";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import DeviceTree from "./DeviceTree";
import MigrationGate from "./MigrationGate";
import Settings from "./Settings";
import type { CustomItemProps } from "../types";
import { choose, flush, makeHost, mountCards } from "../../test/harness";
import { clone, fixture } from "../../test/helpers";

afterEach(cleanup);

/** The tabs of the settings page on one shared `data`. */
function Tabs(props: CustomItemProps): React.JSX.Element | null {
    const [tab, setTab] = useState("bridge");
    return (
        <Settings
            {...props}
            tab={tab}
            onTab={setTab}
        />
    );
}

/** A realistic v1 config: bridge with group, 5 devices (own device, pinned, multi state, Homematic), 2 cameras, unknown keys everywhere. */
function realistic(): Record<string, any> {
    const native = fixture("b-typical-bridge.v1.expected") as Record<string, any>;
    native.bridge.groupString = "Haus";
    native.futureTop = { a: [1, 2] };
    native.bridge.futureBridge = "x";
    native.bridge.devices[0].futureDevice = { k: 1 };
    native.bridge.devices[0].services[0].futureService = true;
    const camera = fixture("c-camera.v1.expected").cameras![0] as Record<string, any>;
    camera.futureCamera = 7;
    const second = clone(camera);
    second.name = "Garten Kamera";
    second.username = "5e:22:91:c4:7a:99";
    second.ident = "cam2";
    native.cameras = [camera, second];
    return native;
}

const socket = {
    getObject: vi.fn().mockResolvedValue({ common: { host: "h" } }),
    getHostByIp: vi.fn().mockResolvedValue([{ name: "eth0", address: "10.0.0.2", family: "ipv4" }]),
    getObjects: vi.fn(),
};

const tab = (name: string): void => {
    fireEvent.click(screen.getByRole("tab", { name: new RegExp(`^${name}$`, "i") }));
};
const select = (testId: string, name: string): void => {
    const found = within(screen.getByTestId(testId))
        .getAllByTestId("yahka-entry")
        .find(el => el.textContent?.includes(name));
    fireEvent.click(within(found!).getAllByRole("button")[0]);
};
const char = (name: string): HTMLElement => screen.getByTestId(`yahka-char-${name}`);

describe("edits across the tabs", () => {
    const open = (): ReturnType<typeof makeHost>["handle"] => {
        const { Host, handle } = makeHost(Tabs, "_gate", realistic(), {
            extra: { socket: socket as never },
        });
        render(<Host />);
        return handle;
    };
    const expectSaved = (
        handle: { save: () => Record<string, any> },
        mutate: (n: Record<string, any>) => void,
    ): void => {
        const expected = realistic();
        mutate(expected);
        expect(handle.save()).toEqual(expected);
    };

    it("a loaded config without edits writes nothing and saves to itself", () => {
        const handle = open();
        tab("devices");
        tab("cameras");
        expect(handle.onChange).not.toHaveBeenCalled();
        expect(handle.save()).toEqual(realistic());
    });

    it("a characteristic parameter", () => {
        const handle = open();
        tab("devices");
        select("yahka-device-tree", "Heizung Bad");
        mountCards();
        const field = within(char("TargetTemperature")).getAllByLabelText("State", { selector: "input" })[0];
        fireEvent.change(field, { target: { value: "hm-rpc.0.NEW.1.SET_TEMPERATURE" } });
        const changed = handle
            .save()
            .bridge.devices[1].services[0].characteristics.find((c: any) => c.name === "TargetTemperature");
        expect(changed.inOutParameters).toBe("hm-rpc.0.NEW.1.SET_TEMPERATURE");
        expectSaved(handle, n => {
            n.bridge.devices[1].services[0].characteristics.find(
                (c: any) => c.name === "TargetTemperature",
            ).inOutParameters = "hm-rpc.0.NEW.1.SET_TEMPERATURE";
        });
    });

    it("bridge.interface", async () => {
        const handle = open();
        await vi.waitFor(() => expect(socket.getHostByIp).toHaveBeenCalled());
        await flush();
        choose(screen.getByRole("combobox", { name: "Interface" }), /eth0/);
        expectSaved(handle, n => {
            n.bridge.interface = "10.0.0.2";
        });
    });

    it("the bridge advertiser", () => {
        const handle = open();
        choose(screen.getByRole("combobox", { name: "mDNS Advertiser" }), /CIAO/);
        expectSaved(handle, n => {
            Object.assign(n.bridge, { advertiser: "ciao", useCiaoAdvertiser: true, useLegacyAdvertiser: false });
        });
    });

    it("a Bridge-tab edit followed by a Devices-tab edit keeps both and everything else", () => {
        const handle = open();
        fireEvent.change(screen.getByTestId("yahka-bridge-name"), { target: { value: "Neue Bridge" } });
        tab("devices");
        select("yahka-device-tree", "Wohnzimmer Licht");
        fireEvent.change(screen.getByTestId("yahka-name"), { target: { value: "Lampe" } });
        tab("cameras");
        select("yahka-camera-list", "Garten Kamera");
        fireEvent.change(screen.getByLabelText("Maximum frame rate"), { target: { value: "12" } });
        tab("bridge");
        expectSaved(handle, n => {
            n.bridge.name = "Neue Bridge";
            n.bridge.devices[0].name = "Lampe";
            n.cameras[1].maxFPS = 12;
        });
    });

    it("a ready config is never auto-migrated, even when empty data comes in later", () => {
        const onChange = vi.fn();
        const { rerender } = render(
            <MigrationGate
                data={realistic()}
                attr="_gate"
                onChange={onChange}
            />,
        );
        rerender(
            <MigrationGate
                data={{}}
                attr="_gate"
                onChange={onChange}
            />,
        );
        expect(onChange).not.toHaveBeenCalled();
    });

    it("duplicate usernames across tabs block saving until fixed (gate reports on _gate)", () => {
        const native = realistic();
        native.cameras[0].username = native.bridge.devices[4].username;
        const { Host, handle } = makeHost(Tabs, "_gate", native);
        render(<Host />);
        expect(handle.onError).toHaveBeenCalledWith("_gate", expect.stringContaining("already used"));
        tab("cameras");
        select("yahka-camera-list", "Haustür Kamera");
        fireEvent.change(screen.getByTestId("yahka-username"), { target: { value: "5e:22:91:c4:7a:42" } });
        const gateCalls = handle.onError.mock.calls.filter(([attr]) => attr === "_gate");
        expect(gateCalls[gateCalls.length - 1]).toEqual(["_gate", undefined]);
        // the camera tab cleared its own error when it unmounted
        tab("bridge");
        expect(handle.onError).toHaveBeenCalledWith("cameras", undefined);
    });
});

describe("selection keys: equal-looking siblings never swap keys", () => {
    it("two deep-equal blank services: editing the first twice stays on the first", () => {
        const native = fixture("b-typical-bridge.v1.expected") as Record<string, any>;
        native.bridge.devices.length = 1;
        native.bridge.devices[0].services = [
            { name: "", subType: "", type: "", characteristics: [] },
            { name: "", subType: "", type: "", characteristics: [] },
        ];
        const { Host, handle } = makeHost(DeviceTree, "bridge.devices", native);
        render(<Host />);
        fireEvent.click(within(screen.getAllByTestId("yahka-entry")[0]).getAllByRole("button")[0]);
        const subType = (): HTMLInputElement =>
            within(screen.getAllByTestId("yahka-service")[0]).getByLabelText<HTMLInputElement>(/Sub ?Type/i);
        fireEvent.change(subType(), { target: { value: "a" } });
        fireEvent.change(subType(), { target: { value: "ab" } });
        const services = handle.current().bridge.devices[0].services;
        expect(services.map((s: any) => s.subType)).toEqual(["ab", ""]);
        expect(subType().value).toBe("ab");
    });
});

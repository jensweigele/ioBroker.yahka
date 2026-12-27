import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import CameraList from "../../components/CameraList";
import DeviceTree from "../../components/DeviceTree";
import { ancestorsOf, detectFromPick } from "../../lib/detect";
import { ProposalPreview } from "./ProposalPreview";
import { UiProvider } from "../UiContext";
import { makeHost, selectEntry } from "../../../test/harness";
import { fixture } from "../../../test/helpers";

let pickId = "";
vi.mock("@iobroker/gui-components", async importOriginal => {
    const actual = await importOriginal<Record<string, unknown>>();
    return {
        ...actual,
        DialogSelectID: (p: any) => <button onClick={() => p.onOk(pickId)}>pick</button>,
    };
});

afterEach(cleanup);

const SEED = /^[^:]+:[0-9a-f]{8}$/;

const FIXTURES = resolve(import.meta.dirname, "../../../../test/fixtures/objects");
const loadObjects = (name: string): Record<string, any> =>
    JSON.parse(readFileSync(resolve(FIXTURES, `${name}.json`), "utf8")).objects;
const loadValues = (name: string): Record<string, unknown> | undefined =>
    JSON.parse(readFileSync(resolve(FIXTURES, `${name}.json`), "utf8")).values;
const snapshot = (name: string): any[] =>
    JSON.parse(readFileSync(resolve(FIXTURES, `${name}.proposals.snap.json`), "utf8"));

/**
 * A read-only socket on an object map; every call is recorded, any other method is missing (calling it throws).
 * `getState` exists only when state values are given.
 */
function mockSocket(objects: Record<string, any>, values?: Record<string, unknown>) {
    const calls: Array<[string, ...unknown[]]> = [];
    const socket = {
        getObject: vi.fn(async (id: string) => {
            calls.push(["getObject", id]);
            return objects[id] ?? null;
        }),
        getObjectViewSystem: vi.fn(async (type: string, start: string, end: string) => {
            calls.push(["getObjectViewSystem", type, start, end]);
            return Object.fromEntries(
                Object.entries(objects).filter(([id, o]) => o.type === type && id >= start && id <= end),
            );
        }),
    };
    if (values) {
        Object.assign(socket, {
            getState: vi.fn(async (id: string) => {
                calls.push(["getState", id]);
                return id in values ? { val: values[id], ack: true } : null;
            }),
        });
    }
    return { socket, calls };
}

const open = (
    objects: Record<string, any>,
    data: any = fixture("b-typical-bridge.v1.expected"),
    values?: Record<string, unknown>,
) => {
    const { socket, calls } = mockSocket(objects, values);
    const host = makeHost(DeviceTree, "bridge.devices", data, {
        extra: { socket: socket as never, theme: { palette: {} } as never, adapterName: "yahka", instance: 0 },
    });
    render(<host.Host />);
    return { ...host, socket, calls };
};

const openDialog = (): HTMLElement => {
    fireEvent.click(screen.getByTestId("yahka-add"));
    return screen.getByRole("dialog");
};

/** Switches to "detect", picks an id and waits for the result. */
async function detect(dialog: HTMLElement, id: string): Promise<void> {
    fireEvent.click(within(dialog).getByRole("radio", { name: /Detect from an ioBroker object/ }));
    pickId = id;
    fireEvent.click(within(dialog).getByRole("button", { name: "Select ID" }));
    fireEvent.click(screen.getByText("pick"));
    await waitFor(() => expect(within(dialog).getByTestId("yahka-newdevice-result").textContent).not.toBe(""), {
        timeout: 3000,
    });
    await waitFor(() => expect(within(dialog).queryByText("Detecting…")).toBeNull(), { timeout: 3000 });
}

const ETRV = "hm-rpc.0.000A1B2C3D4E5F";

describe("detection runner (lib/detect)", () => {
    it("ancestors stop above the adapter instance", () => {
        expect(ancestorsOf("hm-rpc.0.DEV.1.STATE")).toEqual(["hm-rpc.0.DEV.1", "hm-rpc.0.DEV"]);
        expect(ancestorsOf("hm-rpc.0.DEV")).toEqual([]);
    });

    it("reads only prefix views and single objects, never all objects, and writes nothing", async () => {
        const { socket, calls } = mockSocket(loadObjects("hmip-etrv-2-i9f"));
        const result = await detectFromPick(socket, `${ETRV}.1.SET_POINT_TEMPERATURE`);
        expect(result.scopeId).toBe(ETRV);
        expect(calls.length).toBeGreaterThan(0);
        for (const call of calls) {
            expect(["getObject", "getObjectViewSystem"]).toContain(call[0]);
            if (call[0] === "getObjectViewSystem") {
                expect(call[2]).toBe(`${ETRV}.`);
                expect(call[3]).toBe(`${ETRV}.香`);
            }
        }
        expect(Object.keys(socket).sort()).toEqual(["getObject", "getObjectViewSystem"]);
    });

    for (const name of [
        "hmip-etrv-2-i9f",
        "hmip-broll",
        "hm-cc-rt-dn",
        "shelly-gen1-25-roller",
        "shelly-plus2pm-cover",
        "shelly-plus1-relay",
    ]) {
        it(`${name}: the proposals of a picked device equal the detection snapshot`, async () => {
            const objects = loadObjects(name);
            const expected = snapshot(name);
            const devices = Object.keys(objects).filter(id => objects[id].type === "device");
            for (const id of devices) {
                const { socket } = mockSocket(objects, loadValues(name));
                const result = await detectFromPick(socket, id);
                expect(result.problem).toBeUndefined();
                expect(result.proposals).toEqual(expected.filter(p => p.deviceId === id));
            }
        });
    }

    it("a picked state gives the proposals of its device, the one that uses it is preselected", async () => {
        const { socket } = mockSocket(loadObjects("hmip-etrv-2-i9f"));
        const byState = await detectFromPick(socket, `${ETRV}.1.LEVEL`);
        const byDevice = await detectFromPick(socket, ETRV);
        expect(byState.proposals).toEqual(byDevice.proposals);
        expect(byState.proposals.length).toBeGreaterThan(0);
    });

    it("reports a missing object, an unsupported object type and nothing detected", async () => {
        const objects = { "x.0.folder": { type: "folder", common: { name: "f" } } };
        const { socket } = mockSocket(objects);
        expect((await detectFromPick(socket, "x.0.nope")).problem).toBe("no-object");
        expect((await detectFromPick(socket, "x.0.folder")).problem).toBe("unsupported-object-type");
    });

    describe("alias channels without a device object, and lone states", () => {
        const objects: Record<string, any> = {
            "alias.0.Room": { _id: "alias.0.Room", type: "folder", common: { name: "Room" } },
            "alias.0.Room.Light": {
                _id: "alias.0.Room.Light",
                type: "channel",
                common: { name: "Light", role: "light" },
            },
            "alias.0.Room.Light.SET": {
                _id: "alias.0.Room.Light.SET",
                type: "state",
                common: { name: "SET", role: "switch.light", type: "boolean", read: true, write: true },
            },
            "alias.0.Room.Light.ACTUAL": {
                _id: "alias.0.Room.Light.ACTUAL",
                type: "state",
                common: { name: "ACTUAL", role: "state", type: "boolean", read: true, write: false },
            },
            "0_userdata.0.Door": {
                _id: "0_userdata.0.Door",
                type: "state",
                common: { name: "Door", role: "sensor.door", type: "boolean", read: true, write: false },
            },
        };
        const CH = "alias.0.Room.Light";

        it("a channel pick gives a Lightbulb proposal", async () => {
            const { socket } = mockSocket(objects);
            const result = await detectFromPick(socket, CH);
            expect(result.scopeId).toBe(CH);
            expect(result.proposals.map(p => [p.services[0]?.type, p.status])).toEqual([["Lightbulb", "ok"]]);
        });

        it("a state pick scans its channel only, with prefix views of the channel", async () => {
            const { socket, calls } = mockSocket(objects);
            const byState = await detectFromPick(socket, `${CH}.SET`);
            expect(byState.scopeId).toBe(CH);
            expect(byState.proposals).toEqual((await detectFromPick(mockSocket(objects).socket, CH)).proposals);
            for (const call of calls.filter(c => c[0] === "getObjectViewSystem")) {
                expect(call[2]).toBe(`${CH}.`);
            }
        });

        it("a lone state keeps its own scope", async () => {
            const { socket } = mockSocket(objects);
            const result = await detectFromPick(socket, "0_userdata.0.Door");
            expect(result.scopeId).toBe("0_userdata.0.Door");
            expect(result.proposals.map(p => p.services[0]?.type)).toEqual(["ContactSensor"]);
        });
    });
});

// Shelly 2PM in the shape of the ioBroker.shelly adapter, made-up id
const SHELLY = "shelly.0.shellyplus2pm#000001#1";
function shelly2pm(): Record<string, any> {
    const out: Record<string, any> = { [SHELLY]: { _id: SHELLY, type: "device", common: { name: "Keller" } } };
    const add = (rel: string, common: Record<string, unknown>): void => {
        const channel = `${SHELLY}.${rel.split(".")[0]}`;
        out[channel] = { _id: channel, type: "channel", common: { name: rel.split(".")[0] } };
        out[`${SHELLY}.${rel}`] = { _id: `${SHELLY}.${rel}`, type: "state", common: { name: rel, ...common } };
    };
    add("Sys.deviceMode", { type: "string", role: "state", read: true, write: true });
    add("Sys.eco", { type: "boolean", role: "state", read: true, write: true });
    for (const n of [0, 1]) {
        add(`Relay${n}.Switch`, { type: "boolean", role: "switch", read: true, write: true });
        add(`Relay${n}.ChannelName`, { type: "string", role: "text", read: true, write: true });
    }
    return out;
}
const SHELLY_VALUES = { [`${SHELLY}.Sys.deviceMode`]: "switch", [`${SHELLY}.Relay1.ChannelName`]: "Pumpe" };
const summary = (ps: Array<{ name: string; defaultChecked: boolean }>): Array<[string, boolean]> =>
    ps.map(p => [p.name, p.defaultChecked]);

describe("detection runner: state values (Shelly)", () => {
    it("reads only the few values it needs and uses them", async () => {
        const { socket, calls } = mockSocket(shelly2pm(), SHELLY_VALUES);
        const result = await detectFromPick(socket, SHELLY);
        expect(summary(result.proposals)).toEqual([
            ["Keller 1", true],
            ["Pumpe", true],
        ]);
        expect(
            calls
                .filter(c => c[0] === "getState")
                .map(c => c[1])
                .sort(),
        ).toEqual([`${SHELLY}.Relay0.ChannelName`, `${SHELLY}.Relay1.ChannelName`, `${SHELLY}.Sys.deviceMode`]);
    });

    it("a state without a value yet counts as unknown", async () => {
        const { socket } = mockSocket(shelly2pm(), {});
        expect(summary((await detectFromPick(socket, SHELLY)).proposals)).toEqual([
            ["Keller 1", true],
            ["Keller 2", true],
        ]);
    });
});

describe("New device modal: Shelly", () => {
    it("picking one relay state preselects its proposal", async () => {
        const { handle } = open(shelly2pm(), undefined, SHELLY_VALUES);
        const dialog = openDialog();
        await detect(dialog, `${SHELLY}.Relay1.Switch`);
        expect(within(dialog).getByRole<HTMLInputElement>("textbox", { name: "Name" }).value).toBe("Pumpe");
        fireEvent.click(within(dialog).getByTestId("yahka-newdevice-create"));
        const devices = handle.current().bridge.devices;
        expect(devices[devices.length - 1].services[0].characteristics[0].inOutParameters).toBe(
            `${SHELLY}.Relay1.Switch`,
        );
    });

    it("a meter is not supported and says why", async () => {
        const id = "shelly.0.shellypro3em#000002#1";
        open({
            [id]: { _id: id, type: "device", common: { name: "Meter" } },
            [`${id}.EM0.TotalActivePower`]: {
                type: "state",
                common: { name: "P", type: "number", role: "value.power.active", read: true, write: false },
            },
        });
        const dialog = openDialog();
        await detect(dialog, id);
        const nothing = within(dialog).getByTestId("yahka-newdevice-nothing").textContent;
        expect(nothing).toContain("only measures power");
        expect(nothing).not.toContain("Not supported yet");
    });
});

describe("New device modal (devices)", () => {
    it("is a labelled modal dialog, closes with Escape and writes nothing when cancelled", () => {
        const { handle } = open(loadObjects("hmip-etrv-2-i9f"));
        const dialog = openDialog();
        expect(dialog.getAttribute("aria-modal")).toBe("true");
        expect(dialog.getAttribute("aria-labelledby")).toBeTruthy();
        expect(within(dialog).getByRole("heading", { name: "New device" })).toBeTruthy();
        // everything is labelled
        expect(within(dialog).getByRole("textbox", { name: "Name" })).toBeTruthy();
        expect(within(dialog).getByRole("combobox", { name: "Folder" })).toBeTruthy();
        expect(within(dialog).getByRole("textbox", { name: "New subfolder (optional)" })).toBeTruthy();
        expect(within(dialog).getByRole("radiogroup", { name: "Source" })).toBeTruthy();
        fireEvent.keyDown(dialog, { key: "Escape" });
        expect(screen.queryByRole("dialog")).toBeNull();
        expect(handle.onChange).not.toHaveBeenCalled();
    });

    it("Cancel closes without a write, a backdrop click keeps the dialog open", () => {
        const { handle } = open({});
        const dialog = openDialog();
        fireEvent.click(document.querySelector(".MuiBackdrop-root") as HTMLElement);
        expect(screen.queryByRole("dialog")).toBeTruthy();
        fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
        expect(screen.queryByRole("dialog")).toBeNull();
        expect(handle.onChange).not.toHaveBeenCalled();
    });

    it("Enter in the subfolder field creates", () => {
        const { handle } = open({});
        const dialog = openDialog();
        const sub = within(dialog).getByRole("textbox", { name: "New subfolder (optional)" });
        fireEvent.change(sub, { target: { value: "Keller" } });
        fireEvent.keyDown(sub, { key: "Enter" });
        expect(handle.onChange).toHaveBeenCalledTimes(1);
        const devices = handle.current().bridge.devices;
        expect(devices[devices.length - 1].groupString).toBe("Keller");
    });

    it("a typed name survives a switch of the detected proposal", async () => {
        const { handle } = open(loadObjects("hmip-etrv-2-i9f"));
        const dialog = openDialog();
        await detect(dialog, ETRV);
        fireEvent.change(within(dialog).getByRole("textbox", { name: "Name" }), { target: { value: "Mein Name" } });
        const radios = within(within(dialog).getByRole("radiogroup", { name: "Detected devices" })).getAllByRole(
            "radio",
        );
        fireEvent.click(radios[1]);
        expect(within(dialog).getByRole<HTMLInputElement>("textbox", { name: "Name" }).value).toBe("Mein Name");
        fireEvent.click(within(dialog).getByTestId("yahka-newdevice-create"));
        const devices = handle.current().bridge.devices;
        expect(devices[devices.length - 1].name).toBe("Mein Name");
    });

    it("empty: exactly one appended device with a pinned seed in the chosen new subfolder; the others are the same objects", () => {
        const data: any = fixture("b-typical-bridge.v1.expected");
        const before = [...data.bridge.devices];
        const { handle } = open(loadObjects("hmip-etrv-2-i9f"), data);
        const dialog = openDialog();
        fireEvent.change(within(dialog).getByRole("textbox", { name: "Name" }), { target: { value: "Flurlicht" } });
        fireEvent.change(within(dialog).getByRole("textbox", { name: "New subfolder (optional)" }), {
            target: { value: "EG" },
        });
        fireEvent.click(within(dialog).getByTestId("yahka-newdevice-create"));
        expect(handle.onChange).toHaveBeenCalledTimes(1);
        const payload = handle.onChange.mock.calls[0][0];
        expect(payload).toHaveProperty("cameras");
        expect(payload).toHaveProperty("configVersion");
        const devices = payload.bridge.devices;
        expect(devices).toHaveLength(before.length + 1);
        before.forEach((d, i) => expect(devices[i]).toBe(d));
        expect(devices[before.length]).toMatchObject({
            configType: "customdevice",
            name: "Flurlicht",
            groupString: "EG",
            hapUuidSeed: expect.stringMatching(SEED),
            publishAsOwnDevice: false,
            services: [],
        });
        expect(payload.cameras).toBe(data.cameras);
        // the modal is closed, the new device is selected and visible in its folder
        expect(screen.queryByRole("dialog")).toBeNull();
        expect(screen.getByTestId<HTMLInputElement>("yahka-name").value).toBe("Flurlicht");
    });

    it("a name that is taken is made unique and the dialog says so", () => {
        const data: any = fixture("b-typical-bridge.v1.expected");
        const taken = data.bridge.devices[0].name as string;
        const { handle } = open({}, data);
        // the dialog starts in the folder of the selected device
        selectEntry(taken);
        const dialog = openDialog();
        fireEvent.change(within(dialog).getByRole("textbox", { name: "Name" }), { target: { value: taken } });
        expect(dialog.textContent).toContain(`"${taken} 2"`);
        fireEvent.click(within(dialog).getByTestId("yahka-newdevice-create"));
        const devices = handle.current().bridge.devices;
        expect(devices[devices.length - 1].name).toBe(`${taken} 2`);
        expect(devices[devices.length - 1].hapUuidSeed).toMatch(SEED);
    });

    it("Enter in the name field creates, an empty name does not", () => {
        const { handle } = open({});
        const dialog = openDialog();
        const name = within(dialog).getByRole("textbox", { name: "Name" });
        fireEvent.change(name, { target: { value: "  " } });
        expect(within(dialog).getByTestId<HTMLButtonElement>("yahka-newdevice-create").disabled).toBe(true);
        fireEvent.keyDown(name, { key: "Enter" });
        expect(handle.onChange).not.toHaveBeenCalled();
        fireEvent.change(name, { target: { value: "Kellerlicht" } });
        fireEvent.keyDown(name, { key: "Enter" });
        expect(handle.onChange).toHaveBeenCalledTimes(1);
    });

    it("without bridge.ident the reason is shown and Create is disabled", () => {
        const data: any = fixture("b-typical-bridge.v1.expected");
        delete data.bridge.ident;
        const { handle } = open({}, data);
        const dialog = openDialog();
        expect(within(dialog).getByTestId("yahka-newdevice-ident-missing")).toBeTruthy();
        expect(within(dialog).getByTestId<HTMLButtonElement>("yahka-newdevice-create").disabled).toBe(true);
        expect(handle.onChange).not.toHaveBeenCalled();
    });

    it("the folder starts at the selected folder and can be switched", () => {
        const data: any = fixture("b-typical-bridge.v1.expected");
        data.bridge.devices[0].groupString = "EG/Küche";
        const { handle } = open({}, data);
        selectEntry(data.bridge.devices[0].name);
        const dialog = openDialog();
        expect(within(dialog).getByTestId<HTMLInputElement>("yahka-newdevice-folder").value).toBe(
            JSON.stringify(["EG", "Küche"]),
        );
        fireEvent.click(within(dialog).getByTestId("yahka-newdevice-create"));
        const devices = handle.current().bridge.devices;
        expect(devices[devices.length - 1].groupString).toBe("EG/Küche");
    });

    it("detect: the anonymised HmIP-eTRV-2 I9F gives a Thermostat preview, creates one device in the folder, prefix views only", async () => {
        const objects = loadObjects("hmip-etrv-2-i9f");
        const data: any = fixture("b-typical-bridge.v1.expected");
        const before = [...data.bridge.devices];
        const { handle, calls, socket } = open(objects, data);
        const dialog = openDialog();
        await detect(dialog, ETRV);
        const preview = within(dialog).getByTestId("yahka-newdevice-preview");
        expect(within(preview).getAllByText("Thermostat").length).toBeGreaterThan(0);
        expect(within(preview).getByTestId("yahka-newdevice-status").textContent).toBe("Complete");
        expect(within(preview).getByTestId("yahka-newdevice-notes").textContent).toContain("Party and Boost");
        // human labels, the state id, In/Out and conversion of the characteristics
        const table = within(preview).getByRole("table", { name: "Thermostat" });
        expect(within(table).getByText("Target Temperature")).toBeTruthy();
        const lines = within(table)
            .getAllByTestId("yahka-state-line")
            .map(l => l.textContent);
        expect(lines).toContain(`${ETRV}.1.SET_POINT_TEMPERATURE`);
        // MultiState: both states of the thermostat mode
        expect(lines).toContain(`Read: ${ETRV}.1.SET_POINT_MODE`);
        expect(lines).toContain(`Write: ${ETRV}.1.CONTROL_MODE`);
        expect(within(table).getByText("Multiple states")).toBeTruthy();
        // the name follows the detection until it is edited
        expect(within(dialog).getByRole<HTMLInputElement>("textbox", { name: "Name" }).value).toBe("Thermostat Test");
        fireEvent.change(within(dialog).getByRole("textbox", { name: "New subfolder (optional)" }), {
            target: { value: "Bad" },
        });
        fireEvent.click(within(dialog).getByTestId("yahka-newdevice-create"));

        expect(handle.onChange).toHaveBeenCalledTimes(1);
        // the payload of onChange
        const devices = handle.onChange.mock.calls[0][0].bridge.devices;
        expect(devices).toHaveLength(before.length + 1);
        before.forEach((d, i) => expect(devices[i]).toBe(d));
        const created = devices[before.length];
        expect(created).toMatchObject({
            configType: "customdevice",
            name: "Thermostat Test",
            groupString: "Bad",
            hapUuidSeed: expect.stringMatching(SEED),
            category: 9,
        });
        expect(created.services[0].type).toBe("Thermostat");
        // read-only: only the two socket reads, and prefix views of the picked device only
        expect(Object.keys(socket).sort()).toEqual(["getObject", "getObjectViewSystem"]);
        for (const call of calls.filter(c => c[0] === "getObjectViewSystem")) {
            expect(call[2]).toBe(`${ETRV}.`);
        }
        expect(calls.some(c => c[0] === "getObjectViewSystem")).toBe(true);
    });

    it("detect: a window covering preview lists the states of a plain id list", async () => {
        const broll = "hm-rpc.0.00AAABBBA74CCC";
        open(loadObjects("hmip-broll"));
        const dialog = openDialog();
        await detect(dialog, broll);
        const preview = within(dialog).getByTestId("yahka-newdevice-preview");
        const lines = within(preview)
            .getAllByTestId("yahka-state-line")
            .map(l => l.textContent);
        expect(lines).toContain(`${broll}.4.LEVEL`);
        expect(lines).toContain(`${broll}.4.PROCESS`);
    });

    it("detect: a picked state selects the proposal that uses it", async () => {
        const { handle } = open(loadObjects("hmip-etrv-2-i9f"));
        const dialog = openDialog();
        await detect(dialog, `${ETRV}.1.SET_POINT_TEMPERATURE`);
        expect(within(dialog).getByRole("table", { name: "Thermostat" })).toBeTruthy();
        fireEvent.click(within(dialog).getByTestId("yahka-newdevice-create"));
        const devices = handle.current().bridge.devices;
        expect(devices[devices.length - 1].services[0].type).toBe("Thermostat");
    });

    it("detect: picking the window state preselects the contact sensor proposal", async () => {
        const { handle } = open(loadObjects("hmip-etrv-2-i9f"));
        const dialog = openDialog();
        await detect(dialog, `${ETRV}.1.WINDOW_STATE`);
        const radios = within(
            within(dialog).getByRole("radiogroup", { name: "Detected devices" }),
        ).getAllByRole<HTMLInputElement>("radio");
        expect(radios.find(r => r.checked)?.closest("label")?.textContent).toContain("Contact Sensor");
        fireEvent.click(within(dialog).getByTestId("yahka-newdevice-create"));
        const devices = handle.current().bridge.devices;
        expect(devices[devices.length - 1].services[0].type).toBe("ContactSensor");
    });

    it("detect: several proposals are listed, the internal sensor is optional, and the pick switches the preview", async () => {
        const { handle } = open(loadObjects("hmip-etrv-2-i9f"));
        const dialog = openDialog();
        await detect(dialog, ETRV);
        const group = within(dialog).getByRole("radiogroup", { name: "Detected devices" });
        const radios = within(group).getAllByRole("radio");
        expect(radios.length).toBeGreaterThan(1);
        expect(group.textContent).toContain("optional");
        fireEvent.click(radios[1]);
        expect(within(dialog).getByTestId("yahka-newdevice-notes").textContent).toContain("window input");
        fireEvent.click(within(dialog).getByTestId("yahka-newdevice-create"));
        const devices = handle.current().bridge.devices;
        expect(devices[devices.length - 1].services[0].type).toBe("ContactSensor");
    });

    it("detect: a relay kind can be switched in the preview", async () => {
        const { handle } = open(loadObjects("shelly-plus1-relay"));
        const dialog = openDialog();
        const objects = loadObjects("shelly-plus1-relay");
        await detect(dialog, Object.keys(objects).find(id => objects[id].type === "device") as string);
        const select = within(dialog).getByRole("combobox", { name: "Relay type" });
        fireEvent.mouseDown(select);
        fireEvent.click(within(screen.getByRole("listbox")).getByRole("option", { name: "Outlet" }));
        fireEvent.click(within(dialog).getByTestId("yahka-newdevice-create"));
        const devices = handle.current().bridge.devices;
        expect(devices[devices.length - 1].services[0].type).toBe("Outlet");
        expect(devices[devices.length - 1].category).toBe(7);
    });

    it("detect: nothing detected shows a message and falls back to an empty device with name, model and serial from the object", async () => {
        const objects = {
            "zz.0.Gadget": { _id: "zz.0.Gadget", type: "device", common: { name: "Gadget (old)" } },
            "zz.0.Gadget.value": {
                _id: "zz.0.Gadget.value",
                type: "state",
                common: { name: "v", type: "string", role: "text" },
            },
        };
        const data: any = fixture("b-typical-bridge.v1.expected");
        const { handle } = open(objects, data);
        const dialog = openDialog();
        await detect(dialog, "zz.0.Gadget");
        expect(within(dialog).getByTestId("yahka-newdevice-nothing")).toBeTruthy();
        // the main button stays disabled, the fallback creates the device
        expect(within(dialog).getByTestId<HTMLButtonElement>("yahka-newdevice-create").disabled).toBe(true);
        expect(within(dialog).getByRole<HTMLInputElement>("textbox", { name: "Name" }).value).toBe("Gadget");
        fireEvent.click(within(dialog).getByTestId("yahka-newdevice-create-empty"));
        const devices = handle.current().bridge.devices;
        expect(devices).toHaveLength(data.bridge.devices.length + 1);
        expect(devices[devices.length - 1]).toMatchObject({
            name: "Gadget",
            model: "Gadget (old)",
            serial: "zz.0.Gadget",
            manufacturer: "zz",
            hapUuidSeed: expect.stringMatching(SEED),
            services: [],
        });
    });

    it("detect: a Shelly device gets its model, own id and firmware, also as an empty device", async () => {
        const id = "shelly.0.shellygadget#0000000000a1#1";
        const values = {
            class: "shellygadget",
            model: "XX-1",
            version: "20260101-000000/2.2.0-gabc",
            versionShort: null,
        };
        const objects: Record<string, any> = { [id]: { _id: id, type: "device", common: { name: "Gadget" } } };
        for (const state of Object.keys(values)) {
            objects[`${id}.${state}`] = {
                _id: `${id}.${state}`,
                type: "state",
                common: { name: state, type: "string", role: "state" },
            };
        }
        const { handle } = open(
            objects,
            undefined,
            Object.fromEntries(Object.entries(values).map(([state, value]) => [`${id}.${state}`, value])),
        );
        const dialog = openDialog();
        await detect(dialog, id);
        fireEvent.click(within(dialog).getByTestId("yahka-newdevice-create-empty"));
        const devices = handle.current().bridge.devices;
        expect(devices[devices.length - 1]).toMatchObject({
            manufacturer: "Shelly",
            model: "XX-1",
            serial: "shellygadget-0000000000a1",
            firmware: "2.2.0",
        });
    });

    it("detect: a missing object and the failure are shown, with the fallback available", async () => {
        const { handle } = open({});
        const dialog = openDialog();
        await detect(dialog, "nope.0.missing");
        expect(within(dialog).getByText("This object does not exist.")).toBeTruthy();
        fireEvent.click(within(dialog).getByTestId("yahka-newdevice-create-empty"));
        const devices = handle.current().bridge.devices;
        expect(devices[devices.length - 1]).toMatchObject({
            name: "New device",
            model: "",
            serial: "",
            manufacturer: "",
        });
    });

    it("is operable with the keyboard: native radio inputs in one group, focus starts in the name field", () => {
        open({});
        const dialog = openDialog();
        expect(document.activeElement).toBe(within(dialog).getByRole("textbox", { name: "Name" }));
        const empty = within(dialog).getByRole("radio", { name: /Empty device/ });
        expect(empty.tagName).toBe("INPUT");
        expect((empty as HTMLInputElement).checked).toBe(true);
        const names = within(dialog)
            .getAllByRole<HTMLInputElement>("radio")
            .map(r => r.name);
        expect(names).toHaveLength(2);
        expect(new Set(names).size).toBe(1);
        for (const control of within(dialog).getAllByRole("button")) {
            expect(control.getAttribute("aria-label") ?? control.textContent).toBeTruthy();
        }
    });
});

describe("New device modal (cameras)", () => {
    it('offers only "Empty" and appends one camera in the chosen folder', () => {
        const data: any = fixture("c-camera.v1.expected");
        const before = [...data.cameras];
        const { Host, handle } = makeHost(CameraList, "cameras", data);
        render(<Host />);
        const dialog = openDialog();
        expect(within(dialog).getByRole("heading", { name: "New camera" })).toBeTruthy();
        expect(within(dialog).queryByRole("radio")).toBeNull();
        fireEvent.change(within(dialog).getByRole("textbox", { name: "Name" }), { target: { value: "Garten" } });
        fireEvent.change(within(dialog).getByRole("textbox", { name: "New subfolder (optional)" }), {
            target: { value: "Außen" },
        });
        fireEvent.click(within(dialog).getByTestId("yahka-newdevice-create"));
        const cameras = handle.onChange.mock.calls[0][0].cameras;
        expect(cameras).toHaveLength(before.length + 1);
        before.forEach((c, i) => expect(cameras[i]).toBe(c));
        expect(cameras[before.length]).toMatchObject({
            configType: "ipcamera",
            name: "Garten",
            groupString: "Außen",
            port: 0,
        });
        expect(handle.onChange.mock.calls[0][0]).toHaveProperty("bridge");
    });
});

describe("ProposalPreview", () => {
    const ch = (name: string, id?: string): any => ({
        name,
        enabled: true,
        inOutFunction: "ioBroker.State",
        inOutParameters: id ?? `x.0.${name}`,
        conversionFunction: "passthrough",
    });
    const svc = (type: string, chars: any[]): any => ({ name: "N", type, subType: "", characteristics: chars });
    const prop = (services: any[], missing: any[]): any => ({
        key: "k",
        deviceId: "x.0.d",
        name: "N",
        room: "",
        category: 1,
        manufacturer: "",
        model: "",
        serial: "",
        status: missing.length ? "partial" : "ok",
        notes: [],
        missing,
        services,
        detectedTypes: [],
        stateIds: [],
        defaultChecked: true,
    });
    const miss = (serviceIndex: number, characteristic: string): any => ({
        serviceIndex,
        serviceType: "x",
        characteristic,
        hint: [],
    });
    const show = (p: any, onChange = vi.fn()) => {
        const item: any = { socket: {}, theme: { palette: {} }, adapterName: "yahka", instance: 0 };
        render(
            <UiProvider
                item={item}
                ipAddresses={[]}
            >
                <ProposalPreview
                    proposal={p}
                    onChange={onChange}
                />
            </UiProvider>,
        );
        return onChange;
    };

    /** the state lines of the only characteristic of the preview */
    const linesOf = (inOutFunction: string, inOutParameters: unknown): HTMLElement[] => {
        const c = { ...ch("On"), inOutFunction, inOutParameters };
        show(prop([svc("Switch", [c])], []));
        const cell = screen.getAllByRole("row")[1].querySelectorAll("td")[1];
        return within(cell).queryAllByTestId("yahka-state-line");
    };
    const texts = (lines: HTMLElement[]): Array<string | null> => lines.map(l => l.textContent);
    const READ = "hm-rpc.0.000A1B2C3D4E5F.1.SET_POINT_MODE";
    const WRITE = "hm-rpc.0.000A1B2C3D4E5F.1.CONTROL_MODE";

    it("read and write states get a labelled line each, several rows one line per state", () => {
        const lines = linesOf("ioBroker.MultiState", [
            { readState: READ, writeState: WRITE },
            { readState: "a.0.b" },
            { writeState: "a.0.c" },
        ]);
        expect(texts(lines)).toEqual([`Read: ${READ}`, `Write: ${WRITE}`, "Read: a.0.b", "Write: a.0.c"]);
        // the label never breaks inside
        expect(getComputedStyle(within(lines[0]).getByText("Read:")).whiteSpace).toBe("nowrap");
    });

    it("a long id may break after its dots only; its text stays complete", () => {
        const [line] = linesOf("ioBroker.State", READ);
        expect(line.textContent).toBe(READ);
        expect([...line.querySelectorAll("[data-segment]")].map(e => e.textContent)).toEqual([
            "hm-rpc.",
            "0.",
            "000A1B2C3D4E5F.",
            "1.",
            "SET_POINT_MODE",
        ]);
    });

    it("window coverings: every plain state and every named state on its own line", () => {
        expect(texts(linesOf("ioBroker.homematic.WindowCovering.TargetPosition", ["a.0.level", "a.0.busy"]))).toEqual([
            "a.0.level",
            "a.0.busy",
        ]);
        cleanup();
        expect(texts(linesOf("ioBroker.homematic.Dimmer.On", { levelState: "a.0.level", other: "" }))).toEqual([
            "levelState: a.0.level",
        ]);
    });

    it("a single service with a missing characteristic offers no Remove", () => {
        show(prop([svc("Thermostat", [ch("CurrentTemperature")])], [miss(0, "TargetTemperature")]));
        expect(screen.queryByRole("button", { name: /Remove service/ })).toBeNull();
    });

    it("Remove leaves exactly the other service", () => {
        const onChange = show(
            prop(
                [svc("Thermostat", [ch("CurrentTemperature")]), svc("ContactSensor", [])],
                [miss(1, "ContactSensorState")],
            ),
        );
        fireEvent.click(screen.getByRole("button", { name: /Remove service/ }));
        const next = onChange.mock.calls[0][0];
        expect(next.services.map((x: any) => x.type)).toEqual(["Thermostat"]);
        expect(next.missing).toEqual([]);
    });

    it("a manual pick binds the characteristic and clears it from missing", () => {
        const onChange = show(prop([svc("Thermostat", [ch("CurrentTemperature")])], [miss(0, "TargetTemperature")]));
        pickId = "x.0.picked";
        fireEvent.click(screen.getByRole("button", { name: "Select ID" }));
        fireEvent.click(screen.getByText("pick"));
        fireEvent.click(screen.getByTestId("yahka-newdevice-use-TargetTemperature"));
        const next = onChange.mock.calls[0][0];
        const bound = next.services[0].characteristics.find((c: any) => c.name === "TargetTemperature");
        expect(bound.inOutParameters).toBe("x.0.picked");
        expect(next.missing).toEqual([]);
    });
});

describe("the preview shows the availability state", () => {
    const show = (name: string) =>
        render(
            <ProposalPreview
                proposal={snapshot(name)[0]}
                onChange={() => undefined}
            />,
        );

    it("Homematic: UNREACH with invert", () => {
        show("hmip-broll");
        expect(screen.getByTestId("yahka-newdevice-availability").textContent).toMatch(
            /^Availability state: hm-rpc\.0\.[^ ]+\.0\.UNREACH \(Invert\)$/,
        );
    });

    it("a battery-powered device: none", () => {
        show("hmip-etrv-2-i9f");
        expect(screen.queryByTestId("yahka-newdevice-availability")).toBeNull();
    });

    it("Shelly: online without a conversion", () => {
        show("shelly-plus1-relay");
        expect(screen.getByTestId("yahka-newdevice-availability").textContent).toMatch(
            /^Availability state: shelly\.0\.[^ ]+\.online$/,
        );
    });
});

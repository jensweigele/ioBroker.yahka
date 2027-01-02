// Names are unique within ONE folder only: in other folders the same name is fine, without a number or a hint.
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import CameraList from "./CameraList";
import DeviceTree from "./DeviceTree";
import { makeHost, selectEntry, choose } from "../../test/harness";
import { rowAction } from "../../test/nav-helpers";
import { fixture } from "../../test/helpers";

afterEach(cleanup);

const device = (name: string, groupString?: string, extra: Record<string, unknown> = {}): any => ({
    configType: "customdevice",
    enabled: true,
    name,
    category: 8,
    services: [],
    ...(groupString === undefined ? {} : { groupString }),
    ...extra,
});

function open(devices: any[]) {
    const data: any = fixture("b-typical-bridge.v1.expected");
    data.bridge.devices = devices;
    data.cameras = [{ configType: "ipcamera", enabled: false, name: "Nur Kamera", groupString: "EG" }];
    const host = makeHost(DeviceTree, "bridge.devices", data);
    render(<host.Host />);
    return host;
}
const last = (handle: { current: () => any }): any => handle.current().bridge.devices.at(-1);

const openDialog = (): HTMLElement => {
    fireEvent.click(screen.getByTestId("yahka-add"));
    return screen.getByRole("dialog");
};
const nameField = (dialog: HTMLElement): HTMLInputElement =>
    within(dialog).getByRole<HTMLInputElement>("textbox", { name: "Name" });
const typeName = (dialog: HTMLElement, value: string): void => {
    fireEvent.change(nameField(dialog), { target: { value } });
};
const chooseFolder = (dialog: HTMLElement, name: string): void => {
    choose(within(dialog).getByRole("combobox"), name);
};
const create = (dialog: HTMLElement): void => {
    fireEvent.click(within(dialog).getByTestId("yahka-newdevice-create"));
};

describe("New device: the name only has to be free in the target folder", () => {
    const devices = () => [device("Licht", "EG"), device("Licht 2", "OG"), device("Licht", "OG")];

    it("taken in another folder: kept as typed, no hint", () => {
        const { handle } = open(devices());
        const dialog = openDialog();
        typeName(dialog, "Licht");
        expect(dialog.textContent).not.toContain("already used");
        create(dialog);
        expect(last(handle).name).toBe("Licht");
    });

    it("the proposal follows the folder, the typed name stays", () => {
        const { handle } = open(devices());
        const dialog = openDialog();
        typeName(dialog, "Licht");
        chooseFolder(dialog, "EG");
        expect(dialog.textContent).toContain('"Licht 2"');
        chooseFolder(dialog, "OG");
        expect(dialog.textContent).toContain('"Licht 3"');
        expect(nameField(dialog).value).toBe("Licht");
        create(dialog);
        expect(last(handle)).toMatchObject({ name: "Licht 3", groupString: "OG" });
    });

    it("a subfolder is another folder, and another spelling of the folder is the same one", () => {
        open(devices());
        const dialog = openDialog();
        typeName(dialog, "Licht");
        chooseFolder(dialog, "EG");
        const sub = within(dialog).getByRole("textbox", { name: "New subfolder (optional)" });
        fireEvent.change(sub, { target: { value: "Bad" } });
        expect(dialog.textContent).not.toContain("already used");
        chooseFolder(dialog, "Top level");
        fireEvent.change(sub, { target: { value: "eg" } });
        expect(dialog.textContent).toContain('"Licht 2"');
    });

    it("camera names are a list of their own, per folder too", () => {
        open([device("Nur Gerät", "EG")]);
        const dialog = openDialog();
        chooseFolder(dialog, "EG");
        typeName(dialog, "Nur Kamera");
        expect(dialog.textContent).not.toContain("already used");
        cleanup();

        const data: any = fixture("c-camera.v1.expected");
        data.bridge.devices = [device("Nur Gerät")];
        data.cameras = [{ configType: "ipcamera", enabled: true, name: "Tür", groupString: "EG" }];
        const host = makeHost(CameraList, "cameras", data);
        render(<host.Host />);
        const cameras = openDialog();
        typeName(cameras, "Nur Gerät");
        expect(cameras.textContent).not.toContain("already used");
        typeName(cameras, "Tür");
        expect(cameras.textContent).not.toContain("already used");
        chooseFolder(cameras, "EG");
        expect(cameras.textContent).toContain('"Tür 2"');
    });
});

describe("copy", () => {
    it('" copy" only looks at the folder of the source', () => {
        const { handle } = open([device("Licht", "EG"), device("Licht copy", "OG"), device("Fan", "OG")]);
        rowAction("Licht", "Duplicate");
        expect(last(handle)).toMatchObject({ name: "Licht copy", groupString: "EG" });
        rowAction("Fan", "Duplicate");
        expect(last(handle).name).toBe("Fan copy");
    });
});

describe("marks, hints and the panel look at the folder", () => {
    const marks = (): number => screen.queryAllByTestId("yahka-duplicate-marker").length;
    const warning = (): HTMLElement | null =>
        screen.queryByTestId("yahka-validation") &&
        within(screen.getByTestId("yahka-validation")).queryByText("Same name in one folder");

    it("the same name in other folders: nothing", () => {
        open([device("Heizung", "EG"), device("Heizung", "OG"), device("Heizung")]);
        expect(marks()).toBe(0);
        expect(warning()).toBeNull();
        selectEntry("Heizung");
        expect(screen.queryByText("This name is already used in this folder.")).toBeNull();
    });

    it("in one folder: marks, editor hint and a warning that names device and folder; saving stays possible", () => {
        const { handle } = open([
            device("Heizung", "EG/Bad"),
            device("Heizung", " eg / bad ", { enabled: false, publishAsOwnDevice: true }),
        ]);
        expect(marks()).toBe(2);
        expect(warning()).not.toBeNull();
        const panel = screen.getByTestId("yahka-validation");
        expect(panel.textContent).toContain('"Heizung" in folder "EG/Bad"');
        expect(handle.onError).toHaveBeenLastCalledWith("bridge.devices", undefined);
        fireEvent.click(within(panel).getByTestId("yahka-validation-show"));
        expect(screen.getByTestId<HTMLInputElement>("yahka-name").value).toBe("Heizung");
        expect(screen.getByText("This name is already used in this folder.")).toBeTruthy();
    });

    it("moving a namesake into the folder warns and renames nothing", () => {
        const { handle } = open([device("Heizung", "EG"), device("Heizung", "OG"), device("Licht", "OG")]);
        expect(warning()).toBeNull();
        // the second entry in tree order is the one in OG
        rowAction("Heizung", "Move to folder…");
        fireEvent.click(within(screen.getByTestId("yahka-move-dialog")).getByLabelText("OG"));
        fireEvent.click(screen.getByTestId("yahka-move-confirm"));
        expect(warning()).not.toBeNull();
        expect(handle.current().bridge.devices.map((d: any) => d.name)).toEqual(["Heizung", "Heizung", "Licht"]);
        expect(handle.onError).toHaveBeenLastCalledWith("bridge.devices", undefined);
    });
});

describe("identity warning for existing devices without a fixed identity", () => {
    const title = "Identity depends on another device";
    const panelText = (): string => screen.queryByTestId("yahka-validation")?.textContent ?? "";

    it("names both devices, offers Show and does not block saving", () => {
        const { handle } = open([device("Heizung", "EG/Bad"), device("Heizung", "OG")]);
        expect(panelText()).toContain(title);
        expect(panelText()).toContain('"Heizung (EG/Bad)"');
        expect(panelText()).toContain('rename or publish "Heizung (EG/Bad)" on its own, "Heizung (OG)" moves up');
        expect(handle.onError).toHaveBeenLastCalledWith("bridge.devices", undefined);
        fireEvent.click(within(screen.getByTestId("yahka-validation")).getByTestId("yahka-validation-show"));
        expect(screen.getByTestId<HTMLInputElement>("yahka-name").value).toBe("Heizung");
        expect(screen.getByTestId("yahka-breadcrumb").textContent).toContain("OG");
    });

    it("not for pinned namesakes, new devices or copies", () => {
        open([device("Heizung", "EG", { hapUuidSeed: "Yahka-0:Heizung" }), device("Licht", "OG")]);
        rowAction("Heizung", "Duplicate");
        const dialog = openDialog();
        typeName(dialog, "Heizung");
        create(dialog);
        expect(panelText()).not.toContain(title);
    });
});

describe("places that name a device add the folder only when the name is not unique", () => {
    const devices = () => [device("Heizung", "EG"), device("Heizung", "OG"), device("Licht", "OG")];
    const confirmText = (): string => screen.getByTestId("yahka-confirm").textContent ?? "";

    it("delete confirmation and move dialog", () => {
        open(devices());
        rowAction("Licht", "Remove");
        expect(confirmText()).toContain('"Licht"');
        fireEvent.click(screen.getByText("Cancel"));
        cleanup();
        open(devices());
        rowAction("Heizung", "Remove");
        expect(confirmText()).toContain('"Heizung (EG)"');
        cleanup();
        open(devices());
        rowAction("Heizung", "Move to folder…");
        expect(screen.getByTestId("yahka-move-dialog").textContent).toContain('"Heizung (EG)"');
    });
});

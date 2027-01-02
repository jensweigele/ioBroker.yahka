// The page on the REAL GenericApp of the installed library; only the socket connection is faked. What the page
// overrides or relies on (src/lib/genericAppOverrides.tsx) is checked here, so that a change of the library breaks a
// test and not the config of a user.
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { I18n } from "@iobroker/gui-components";
import { initializeFreshInstall, migrateNative } from "@yahka/shared-config";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "../App";
import { clone, fixture, seededRng } from "../../test/helpers";

type Node = Record<string, any>;

/** The objects database behind the faked connection. */
const db = {
    objects: {} as Record<string, Node>,
    written: [] as Node[],

    /** what the next setObject does before it stores */
    beforeWrite: undefined as (() => Promise<void>) | undefined,
};

/** like a real system.config: GenericApp renders again when expertMode differs, which would hide a missing render */
const systemSettings = { language: "en", diag: "none", expertMode: false };

/** Stands for the socket connection: "new" on it gives this object. */
function FakeConnection(options: { onReady: () => void }): object {
    setTimeout(() => options.onReady(), 0);
    return {
        systemLang: "en",
        subscribeObject: (): Promise<void> => Promise.resolve(),
        getSystemConfig: (): Promise<Node> => Promise.resolve({ common: { ...systemSettings }, native: {} }),
        getObject: (id: string): Promise<Node | null> =>
            Promise.resolve(id in db.objects ? clone(db.objects[id]) : null),
        getState: (): Promise<null> => Promise.resolve(null),
        getHostByIp: (): Promise<unknown[]> => Promise.resolve([]),
        setObject: async (id: string, obj: Node): Promise<void> => {
            await db.beforeWrite?.();
            db.objects[id] = clone(obj);
            db.written.push(clone(obj));
        },
    };
}

const ID = "system.adapter.yahka.0";
const instanceObject = (native: Node): Node => ({
    _id: ID,
    type: "instance",
    common: { name: "yahka", host: "h", enabled: true },
    native,
    protectedNative: ["bridge", "cameras"],
    acl: { owner: "system.user.admin" },
});
const typical = (): Node => {
    const native = fixture("b-typical-bridge.v1.expected") as Node;
    native.futureTop = { a: [1, { b: null }] };
    native.bridge.futureBridge = "x";
    native.bridge.devices[0].futureDevice = [{ k: 1 }];
    return native;
};
const stored = (): Node => db.objects[ID].native;

let posted: ReturnType<typeof vi.spyOn>;

/** admin's iframe element */
let frame: Element | null = null;
const messages = (): unknown[] => posted.mock.calls.map((call: unknown[]) => call[0]);

beforeEach(() => {
    db.objects = { [ID]: instanceObject(typical()) };
    db.written = [];
    db.beforeWrite = undefined;
    frame = document.createElement("iframe");
    Object.defineProperty(window, "frameElement", { configurable: true, get: () => frame });
    posted = vi.spyOn(window.parent, "postMessage").mockImplementation(() => undefined);
    vi.spyOn(console, "log").mockImplementation(() => undefined);
    localStorage.clear();
    window.location.hash = "";
});

afterEach(() => {
    cleanup();
    I18n.setLanguage("en");
    vi.restoreAllMocks();
});

type View = ReturnType<typeof render>;

async function open(instance = 0): Promise<View> {
    const view = render(
        <App
            adapterName="yahka"
            instance={instance}
            Connection={FakeConnection as never}
        />,
    );
    await screen.findByRole("tab", { name: /./, selected: true });
    return view;
}

/** What admin does on a theme switch: the page in the same iframe element is loaded again. */
async function reload(view: View, instance?: number): Promise<View> {
    act(() => {
        window.dispatchEvent(new Event("pagehide"));
    });
    view.unmount();
    posted.mockClear();
    return open(instance);
}

const field = (testId: string): HTMLInputElement => screen.getByTestId<HTMLInputElement>(testId);
const type = (testId: string, value: string): void => {
    fireEvent.change(field(testId), { target: { value } });
};
const bridgeName = (): string => field("yahka-bridge-name").value;
const tab = (name: string): void => {
    fireEvent.click(screen.getByRole("tab", { name }));
};
const button = (name: "Save" | "Save and close" | "Close"): HTMLButtonElement =>
    screen.getByRole<HTMLButtonElement>("button", { name });
const select = (name: string): void => {
    const entry = screen.getAllByTestId("yahka-entry").find(el => el.textContent?.includes(name))!;
    fireEvent.click(within(entry).getAllByRole("button")[0]);
};
async function save(name: "Save" | "Save and close" = "Save"): Promise<void> {
    const before = db.written.length;
    fireEvent.click(button(name));
    await waitFor(() => expect(db.written).toHaveLength(before + 1));
    await act(async () => {});
}

/** Picks `content` in the file dialog of "Load configuration from file". */
async function importFile(content: Node): Promise<void> {
    const create = document.createElement.bind(document);
    const spy = vi.spyOn(document, "createElement").mockImplementation((tag: string, options?: object) => {
        const element = create(tag, options);
        if (element instanceof HTMLInputElement) {
            element.click = () => {
                Object.defineProperty(element, "files", {
                    value: [{ text: () => Promise.resolve(JSON.stringify(content)) }],
                });
                element.onchange?.(new Event("change"));
            };
        }
        return element;
    });
    fireEvent.click(screen.getByRole("button", { name: "Load configuration from file" }));
    spy.mockRestore();
    await act(async () => {});
}

describe("loading", () => {
    it("shows the stored config with nothing to save", async () => {
        await open();
        expect(bridgeName()).toBe(stored().bridge.name);
        expect(button("Save").disabled).toBe(true);
        expect(button("Save and close").disabled).toBe(true);
        expect(messages()).toEqual([]);
    });

    it("tells admin when there is something to save and when an edit is undone", async () => {
        await open();
        const before = bridgeName();
        type("yahka-bridge-name", "Neu");
        type("yahka-bridge-name", "Neue");
        expect(button("Save").disabled).toBe(false);
        type("yahka-bridge-name", before);
        expect(button("Save").disabled).toBe(true);
        expect(messages()).toEqual(["change", "nochange"]);
    });

    it("writes only the typed text into a field, so that the caret stays", async () => {
        await open();
        tab("Devices");
        select("Wohnzimmer Licht");
        const input = field("yahka-name");
        const native = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!;
        const writes: string[] = [];
        native.set!.call(input, "Wohnézimmer Licht");
        Object.defineProperty(input, "value", {
            configurable: true,
            get: () => native.get!.call(input) as string,
            set: (next: string) => {
                writes.push(next);
                native.set!.call(input, next);
            },
        });
        fireEvent.input(input);
        expect(writes.filter(text => text !== "Wohnézimmer Licht")).toEqual([]);
    });

    it("migrates a fresh install in memory, to be saved by the user", async () => {
        db.objects[ID] = instanceObject({ bridge: {}, cameras: [] });
        await open();
        expect(stored().configVersion).toBeUndefined();
        await save();
        expect(stored().configVersion).toBe(1);
    });
});

describe("saving", () => {
    it("writes the full native with unknown keys and nothing else of the object", async () => {
        await open();
        const expected = clone(db.objects[ID]);
        type("yahka-bridge-name", "Neue Bridge");
        await save();
        expected.native.bridge.name = "Neue Bridge";
        expect(db.objects[ID]).toEqual(expected);
        expect(button("Save").disabled).toBe(true);
        expect(messages()).toEqual(["change", "nochange"]);
    });

    it("a removed device stays removed", async () => {
        await open();
        tab("Devices");
        const names = stored().bridge.devices.map((d: Node) => d.name);
        fireEvent.click(screen.getByRole("button", { name: "Actions for Wohnzimmer Licht" }));
        fireEvent.click(within(screen.getByRole("menu")).getByRole("menuitem", { name: "Remove" }));
        fireEvent.click(within(screen.getByTestId("yahka-confirm")).getByRole("button", { name: "Remove" }));
        await save();
        expect(stored().bridge.devices.map((d: Node) => d.name)).toEqual(
            names.filter((name: string) => name !== "Wohnzimmer Licht"),
        );
    });

    it("does not undo what was stored in the meantime, and shows it", async () => {
        await open();
        type("yahka-bridge-name", "Neue Bridge");
        stored().configVersion = 1;
        stored().cameras = [{ name: "from elsewhere" }];
        stored().addedElsewhere = true;
        await save();
        expect(stored().cameras).toEqual([{ name: "from elsewhere" }]);
        expect(stored().addedElsewhere).toBe(true);
        expect(stored().bridge.name).toBe("Neue Bridge");
        expect(button("Save").disabled).toBe(true);
        tab("Cameras");
        expect(screen.getByTestId("yahka-camera-list").textContent).toContain("from elsewhere");
    });

    it("keeps what is edited while the save is running", async () => {
        await open();
        let finish = (): void => {};
        db.beforeWrite = () => new Promise<void>(resolve => (finish = resolve));
        type("yahka-bridge-name", "Erster");
        fireEvent.click(button("Save"));
        await act(async () => {});
        type("yahka-bridge-name", "Zweiter");
        await act(async () => finish());
        expect(stored().bridge.name).toBe("Erster");
        expect(bridgeName()).toBe("Zweiter");
        expect(button("Save").disabled).toBe(false);
    });

    it('"Save and close" closes after the config is stored', async () => {
        await open();
        type("yahka-bridge-name", "Neue Bridge");
        await save("Save and close");
        expect(messages()).toEqual(["change", "nochange", "close"]);
    });

    it("shows a message and keeps the edits when the write fails", async () => {
        await open();
        type("yahka-bridge-name", "Neue Bridge");
        db.beforeWrite = () => Promise.reject(new Error("no permission"));
        fireEvent.click(button("Save and close"));
        const dialog = await screen.findByRole("dialog");
        expect(dialog.textContent).toContain("Cannot save the settings");
        expect(bridgeName()).toBe("Neue Bridge");
        expect(db.written).toEqual([]);
        expect(messages()).toEqual(["change"]);
        fireEvent.click(within(dialog).getByRole("button"));
        await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
        expect(button("Save").disabled).toBe(false);
    });
});

describe("saving next to what was stored in the meantime", () => {
    /** what the adapter stores on its first start */
    const firstStart = (): void => {
        const native = clone(migrateNative(stored(), { isFreshInstall: true }).native);
        initializeFreshInstall(native, 0, seededRng(7));
        db.objects[ID].native = native;
    };
    const identity = (): Node => {
        const { ident, username, pincode, serial, port } = stored().bridge;
        return { ident, username, pincode, serial, port };
    };
    const newInstall = (): void => {
        db.objects[ID] = instanceObject(fixture("a-fresh.v0"));
    };
    const deviceNames = (): string[] => stored().bridge.devices.map((device: Node) => device.name);
    const rename = (from: string, to: string): void => {
        select(from);
        type("yahka-name", to);
    };
    async function refusal(): Promise<void> {
        fireEvent.click(button("Save and close"));
        const dialog = await screen.findByRole("dialog");
        expect(dialog.textContent).toContain("changed elsewhere");
        expect(db.written).toEqual([]);
        expect(messages()).not.toContain("close");
        fireEvent.click(within(dialog).getByRole("button"));
        await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    }

    it.each([undefined, ""])("an import never loses the identity of the bridge: %j in the file", async empty => {
        stored().bridge.interface = "192.0.2.7";
        await open();
        const values = identity();
        const file = typical();
        for (const key of ["ident", "username", "pincode"]) {
            file.bridge[key] = empty;
        }
        delete file.bridge.futureBridge;
        delete file.bridge.interface;
        file.bridge.name = "Imported";
        await importFile(file);
        await save();
        expect(identity()).toEqual(values);
        expect(stored().bridge.name).toBe("Imported");
        expect(stored().bridge).not.toHaveProperty("interface");
        expect(stored().bridge).not.toHaveProperty("futureBridge");
    });

    it("an imported identity replaces the stored one", async () => {
        await open();
        const file = typical();
        file.bridge.username = "aa:bb:cc:00:11:22";
        await importFile(file);
        await save();
        expect(stored().bridge.username).toBe("aa:bb:cc:00:11:22");
    });

    it("keeps the values of the first start on a page that was opened before it", async () => {
        newInstall();
        await open();
        firstStart();
        const values = identity();
        type("yahka-bridge-name", "Mine");
        await save();
        expect(identity()).toEqual(values);
        expect(stored().bridge.name).toBe("Mine");
        expect(field("yahka-bridge-ident").value).toBe(values.ident);
        expect(button("Save").disabled).toBe(true);
    });

    it("keeps them on a page that stays open after a save on a new installation", async () => {
        newInstall();
        await open();
        await save();
        firstStart();
        const values = identity();
        type("yahka-bridge-name", "Mine");
        await save();
        expect(identity()).toEqual(values);
        expect(stored().bridge.name).toBe("Mine");
    });

    it("keeps a device that was added elsewhere and a key that the page never saw", async () => {
        await open();
        stored().bridge.devices.push({ name: "Elsewhere", services: [] });
        stored().bridge.added = 1;
        type("yahka-bridge-name", "Mine");
        await save();
        expect(deviceNames()).toContain("Elsewhere");
        expect(stored().bridge).toMatchObject({ name: "Mine", added: 1, futureBridge: "x" });
        tab("Devices");
        expect(screen.getByTestId("yahka-device-tree").textContent).toContain("Elsewhere");
    });

    it("refuses to save devices that were changed here and elsewhere, and keeps the edits", async () => {
        await open();
        tab("Devices");
        rename("Heizung Bad", "Mine");
        stored().bridge.devices.push({ name: "Elsewhere", services: [] });
        await refusal();
        expect(field("yahka-name").value).toBe("Mine");
        expect(button("Save").disabled).toBe(false);
    });

    it("refuses the same for cameras", async () => {
        db.objects[ID] = instanceObject(fixture("c-camera.v1.expected"));
        await open();
        tab("Cameras");
        rename(stored().cameras[0].name, "Mine");
        stored().cameras.push({ name: "Elsewhere" });
        await refusal();
        expect(stored().cameras.at(-1).name).toBe("Elsewhere");
    });
});

describe("importing a config of an older version", () => {
    beforeEach(() => {
        db.objects[ID] = instanceObject(fixture("b-typical-bridge.v1.expected"));
        URL.createObjectURL = () => "blob:made-up";
        URL.revokeObjectURL = () => {};
        vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
    });

    it("cannot be saved before it is migrated, then saves the normal migration of the file", async () => {
        const file = fixture("b-typical-bridge.v0") as Node;
        file.futureKey = [1];
        file.bridge.name = "Imported";
        await open();
        await importFile(file);
        expect(screen.getByText("This configuration must be migrated first")).toBeTruthy();
        expect([button("Save").disabled, button("Save and close").disabled]).toEqual([true, true]);
        tab("Devices");
        expect(button("Save").disabled).toBe(true);
        fireEvent.click(screen.getByRole("button", { name: "Download backup and migrate now" }));
        await save();
        expect(stored()).toEqual(migrateNative(file, { isFreshInstall: false }).native);
    });
});

describe("theme switch (the page is loaded again in the same iframe element)", () => {
    it("keeps the unsaved edits", async () => {
        const view = await open();
        type("yahka-bridge-name", "Neue Bridge");
        await reload(view);
        expect(button("Save").disabled).toBe(false);
        expect(messages()).toEqual(["change"]);
        expect(bridgeName()).toBe("Neue Bridge");
        await save();
        expect(stored().bridge.name).toBe("Neue Bridge");
    });

    it("brings nothing back after a save", async () => {
        const view = await open();
        type("yahka-bridge-name", "Gespeichert");
        await save();
        stored().bridge.name = "Von woanders";
        await reload(view);
        expect(bridgeName()).toBe("Von woanders");
        expect(button("Save").disabled).toBe(true);
    });

    it("brings nothing back after the dialog was closed (admin makes a new iframe element)", async () => {
        const view = await open();
        const before = bridgeName();
        type("yahka-bridge-name", "Verworfen");
        fireEvent.click(button("Close"));
        // the element that admin throws away gets the draft, the new one has none
        act(() => {
            window.dispatchEvent(new Event("pagehide"));
        });
        view.unmount();
        frame = document.createElement("iframe");
        await open();
        expect(bridgeName()).toBe(before);
        expect(button("Save").disabled).toBe(true);
    });

    it("drops the edits when the stored config changed in the meantime", async () => {
        const view = await open();
        type("yahka-bridge-name", "Veraltet");
        stored().bridge.port = 1234;
        await reload(view);
        expect(bridgeName()).toBe(stored().bridge.name);
        expect(field("yahka-bridge-port").value).toBe("1234");
        expect(button("Save").disabled).toBe(true);
    });
});

describe("closing", () => {
    it("leaves the question about unsaved changes to admin: no second prompt", async () => {
        await open();
        type("yahka-bridge-name", "Neu");
        fireEvent.click(button("Close"));
        expect(screen.queryByRole("dialog")).toBeNull();
        expect(messages()).toEqual(["change", "close"]);
    });
});

describe("errors block both save buttons on every tab", () => {
    const blocked = (): boolean[] => [button("Save").disabled, button("Save and close").disabled];
    const everyTab = (expected: boolean): void => {
        for (const name of ["Devices", "Cameras", "Bridge"]) {
            tab(name);
            expect([name, ...blocked()]).toEqual([name, expected, expected]);
        }
    };

    it.each([
        ["username", "nope"],
        ["port", "70000"],
        ["pincode", "123"],
    ])("a wrong %s", async (name, value) => {
        await open();
        const before = field(`yahka-bridge-${name}`).value;
        type(`yahka-bridge-${name}`, value);
        everyTab(true);
        type(`yahka-bridge-${name}`, before === value ? "" : before);
        tab("Devices");
        tab("Bridge");
        type("yahka-bridge-name", "Neu");
        everyTab(false);
    });

    it("a device error, also while the Bridge tab is shown", async () => {
        stored().bridge.devices[4].username = "not-a-mac";
        await open();
        type("yahka-bridge-name", "Neu");
        everyTab(true);
    });
});

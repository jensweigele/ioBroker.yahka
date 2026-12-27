import { act, cleanup, createEvent, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import CameraList from "../../components/CameraList";
import DeviceTree from "../../components/DeviceTree";
import { entry, makeHost, selectEntry, type IHostHandle } from "../../../test/harness";
import { clone, fixture } from "../../../test/helpers";
import { folderAction, folderRow, grip, rowAction, visibleRows } from "../../../test/nav-helpers";

afterEach(cleanup);

/** b fixture with nested folders: EG/Wohnzimmer, OG/Bad, EG/Küche, EG, no folder. Array order is never touched. */
const nested = () => {
    const native = fixture("b-typical-bridge.v1.expected");
    const groups = ["EG/Wohnzimmer", "OG/Bad", "EG/Küche", "EG", ""];
    native.bridge!.devices.forEach((d: any, i: number) => {
        d.groupString = groups[i];
    });
    return native;
};

const names = (handle: IHostHandle): string[] => handle.current().bridge.devices.map((d: any) => d.name);

/**
 * The tree's one write: a full native, the arrays in the same order with the same length, every item equal to its
 * stored original except groupString/treeOrder, and everything outside the list reference-equal to what admin held.
 */
function expectTreeOnlyWrite(handle: IHostHandle, before: Record<string, any>, list = "devices"): Record<string, any> {
    expect(handle.onChange).toHaveBeenCalledTimes(1);
    const saved = handle.save();
    const items = (n: Record<string, any>): any[] => (list === "devices" ? n.bridge.devices : n.cameras);
    expect(items(saved)).toHaveLength(items(before).length);
    items(saved).forEach((item, i) => {
        const { groupString: _g, treeOrder: _t, ...rest } = item;
        const { groupString: _g0, treeOrder: _t0, ...rest0 } = items(before)[i];
        expect(rest).toEqual(rest0);
    });
    const { bridge: b1, cameras: c1, ...top1 } = saved;
    const { bridge: b0, cameras: c0, ...top0 } = before;
    expect(top1).toEqual(top0);
    if (list === "devices") {
        const { devices: _d, ...bridgeRest1 } = b1;
        const { devices: _d0, ...bridgeRest0 } = b0;
        expect(bridgeRest1).toEqual(bridgeRest0);
        expect(c1).toEqual(c0);
    } else {
        expect(b1).toEqual(b0);
    }
    return saved;
}

describe("navigation tree rendering", () => {
    it("shows nested folders first, with counts, levels and kind icons", () => {
        const { Host } = makeHost(DeviceTree, "bridge.devices", nested());
        render(<Host />);
        expect(visibleRows()).toEqual([
            "[eg]",
            "[eg/küche]",
            "Rollladen Küche",
            "[eg/wohnzimmer]",
            "Wohnzimmer Licht",
            "Flur Dimmer",
            "[og]",
            "[og/bad]",
            "Heizung Bad",
            "Garagentor",
        ]);
        const levels = screen.getAllByRole("treeitem").map(el => el.getAttribute("aria-level"));
        expect(levels).toEqual(["1", "2", "3", "2", "3", "2", "1", "2", "3", "1"]);
        expect(within(folderRow("eg")).getByTestId("yahka-folder-count").textContent).toBe("3");
        expect(within(entry("Garagentor")).getByText("own device")).toBeTruthy();
        // the icon follows the type of the first service
        expect(entry("Heizung Bad").querySelector('[data-testid="ThermostatOutlinedIcon"]')).toBeTruthy();
        expect(entry("Flur Dimmer").querySelector('[data-testid="LightbulbIcon"]')).toBeTruthy();
        expect(entry("Rollladen Küche").querySelector('[data-testid="BlindsClosedIcon"]')).toBeTruthy();
        expect(entry("Garagentor").querySelector('[data-testid="HomeIcon"]')).toBeTruthy();
        expect(folderRow("eg").getAttribute("aria-expanded")).toBe("true");
    });

    it("collapses a folder on click and expands it again", () => {
        const { Host } = makeHost(DeviceTree, "bridge.devices", nested());
        render(<Host />);
        fireEvent.click(within(folderRow("eg")).getAllByRole("button")[0]);
        expect(visibleRows()).toEqual(["[eg]", "[og]", "[og/bad]", "Heizung Bad", "Garagentor"]);
        fireEvent.click(within(folderRow("eg")).getAllByRole("button")[0]);
        expect(visibleRows()).toHaveLength(10);
    });

    it("cameras use the same tree, separately from the devices", () => {
        const native = fixture("c-camera.v1.expected");
        native.cameras![0].groupString = "Außen/Eingang";
        const { Host } = makeHost(CameraList, "cameras", native);
        render(<Host />);
        expect(visibleRows()).toEqual(["[außen]", "[außen/eingang]", "Haustür Kamera"]);
        expect(entry("Haustür Kamera").querySelector('[data-testid="PhotoCameraIcon"]')).toBeTruthy();
    });
});

describe("move to folder (dialog)", () => {
    it("moves into a folder with ONE full-native write that touches only groupString and treeOrder", () => {
        const native = nested();
        const { Host, handle } = makeHost(DeviceTree, "bridge.devices", native);
        render(<Host />);
        const before = clone(handle.stored);
        selectEntry("Heizung Bad");
        rowAction("Heizung Bad", "Move to folder…");
        const dialog = screen.getByTestId("yahka-move-dialog");
        fireEvent.click(within(dialog).getByLabelText("EG / Küche"));
        fireEvent.click(within(dialog).getByTestId("yahka-move-confirm"));
        const saved = expectTreeOnlyWrite(handle, before);
        expect(names(handle)).toEqual(before.bridge.devices.map((d: any) => d.name));
        expect(saved.bridge.devices[1].groupString).toBe("EG/Küche");
        // the first drop into a folder numbers its items: only the folder's items get a treeOrder
        const changed = saved.bridge.devices.filter(
            (d: any, i: number) => JSON.stringify(d) !== JSON.stringify(before.bridge.devices[i]),
        );
        expect(changed.map((d: any) => d.name).sort()).toEqual(["Heizung Bad", "Rollladen Küche"]);
        // the moved device stays selected and now sits in the new folder
        expect(screen.getByTestId<HTMLInputElement>("yahka-name").value).toBe("Heizung Bad");
        expect(screen.getByTestId("yahka-breadcrumb").textContent).toBe("EG›Küche›Heizung Bad");
    });

    it("moves to the top level and into a brand new subfolder", () => {
        const { Host, handle } = makeHost(DeviceTree, "bridge.devices", nested());
        render(<Host />);
        rowAction("Wohnzimmer Licht", "Move to folder…");
        fireEvent.click(within(screen.getByTestId("yahka-move-dialog")).getByLabelText("Top level"));
        fireEvent.click(screen.getByTestId("yahka-move-confirm"));
        expect(handle.current().bridge.devices[0].groupString).toBe("");
        rowAction("Flur Dimmer", "Move to folder…");
        fireEvent.click(within(screen.getByTestId("yahka-move-dialog")).getByLabelText("OG"));
        fireEvent.change(screen.getByTestId("yahka-move-new"), { target: { value: "Dach" } });
        fireEvent.click(screen.getByTestId("yahka-move-confirm"));
        expect(handle.current().bridge.devices[3].groupString).toBe("OG/Dach");
        expect(visibleRows()).toContain("[og/dach]");
    });

    it('does not offer a move to the folder the device is already in, and rejects a "/" name', () => {
        const { Host, handle } = makeHost(DeviceTree, "bridge.devices", nested());
        render(<Host />);
        rowAction("Heizung Bad", "Move to folder…");
        expect(screen.getByTestId<HTMLButtonElement>("yahka-move-confirm").disabled).toBe(true);
        fireEvent.change(screen.getByTestId("yahka-move-new"), { target: { value: "a/b" } });
        expect(screen.getByTestId<HTMLButtonElement>("yahka-move-confirm").disabled).toBe(true);
        fireEvent.click(screen.getByText("Cancel"));
        expect(handle.onChange).not.toHaveBeenCalled();
    });
});

describe("keyboard", () => {
    it("arrow keys move the focus between rows, left/right fold folders, Enter selects", () => {
        const { Host, handle } = makeHost(DeviceTree, "bridge.devices", nested());
        render(<Host />);
        const rows = () => screen.getAllByRole("treeitem");
        act(() => rows()[0].focus());
        fireEvent.keyDown(rows()[0], { key: "ArrowDown" });
        expect(document.activeElement).toBe(rows()[1]);
        fireEvent.keyDown(rows()[1], { key: "ArrowRight" });
        expect(document.activeElement).toBe(rows()[2]);
        fireEvent.keyDown(rows()[2], { key: "ArrowLeft" });
        expect(document.activeElement).toBe(rows()[1]);
        fireEvent.keyDown(rows()[1], { key: "ArrowLeft" });
        expect(rows()[1].getAttribute("aria-expanded")).toBe("false");
        expect(visibleRows()).not.toContain("Rollladen Küche");
        fireEvent.keyDown(rows()[1], { key: "ArrowRight" });
        fireEvent.keyDown(rows()[2], { key: "Enter" });
        expect(screen.getByTestId<HTMLInputElement>("yahka-name").value).toBe("Rollladen Küche");
        fireEvent.keyDown(rows()[0], { key: "End" });
        expect(document.activeElement).toBe(rows()[rows().length - 1]);
        expect(handle.onChange).not.toHaveBeenCalled();
    });

    it("Alt+ArrowDown / Alt+ArrowUp reorder inside the folder and write treeOrder only", () => {
        const native = nested();
        native.bridge!.devices[3].groupString = "EG/Wohnzimmer";
        const { Host, handle } = makeHost(DeviceTree, "bridge.devices", native);
        render(<Host />);
        const before = clone(handle.stored);
        expect(visibleRows().slice(3, 6)).toEqual(["[eg/wohnzimmer]", "Flur Dimmer", "Wohnzimmer Licht"]);
        fireEvent.keyDown(entry("Flur Dimmer"), { key: "ArrowDown", altKey: true });
        expectTreeOnlyWrite(handle, before);
        expect(names(handle)).toEqual(before.bridge.devices.map((d: any) => d.name));
        expect(visibleRows().slice(3, 6)).toEqual(["[eg/wohnzimmer]", "Wohnzimmer Licht", "Flur Dimmer"]);
        // at the edge nothing is written
        fireEvent.keyDown(entry("Flur Dimmer"), { key: "ArrowDown", altKey: true });
        expect(handle.onChange).toHaveBeenCalledTimes(1);
        fireEvent.keyDown(entry("Flur Dimmer"), { key: "ArrowUp", altKey: true });
        expect(handle.onChange).toHaveBeenCalledTimes(2);
        expect(visibleRows().slice(3, 6)).toEqual(["[eg/wohnzimmer]", "Flur Dimmer", "Wohnzimmer Licht"]);
    });

    it("the menu entries Move up / Move down do the same and are disabled at the edge", () => {
        const native = nested();
        native.bridge!.devices[3].groupString = "EG/Wohnzimmer";
        const { Host, handle } = makeHost(DeviceTree, "bridge.devices", native);
        render(<Host />);
        fireEvent.click(within(entry("Flur Dimmer")).getByRole("button", { name: /^Actions for / }));
        expect(
            within(screen.getByRole("menu")).getByRole("menuitem", { name: "Move up" }).getAttribute("aria-disabled"),
        ).toBe("true");
        fireEvent.click(within(screen.getByRole("menu")).getByRole("menuitem", { name: "Move down" }));
        expect(handle.onChange).toHaveBeenCalledTimes(1);
    });

    it("F2 renames the focused folder", () => {
        const { Host, handle } = makeHost(DeviceTree, "bridge.devices", nested());
        render(<Host />);
        fireEvent.keyDown(folderRow("og"), { key: "F2" });
        fireEvent.change(screen.getByTestId("yahka-folder-name"), { target: { value: "Obergeschoss" } });
        fireEvent.click(within(screen.getByTestId("yahka-folder-dialog")).getByRole("button", { name: "Rename" }));
        expect(handle.onChange).toHaveBeenCalledTimes(1);
        expect(handle.current().bridge.devices[1].groupString).toBe("Obergeschoss/Bad");
    });
});

const ROW_H = 20;

/** jsdom has no layout: stacks all rows, 20px high each, in document order (what the live hit test reads). */
const layoutRows = (offset = 0): void => {
    screen.getAllByRole("treeitem").forEach((row, index) => {
        const top = index * ROW_H - offset;
        row.getBoundingClientRect = () => ({
            top,
            height: ROW_H,
            bottom: top + ROW_H,
            left: 0,
            right: 100,
            width: 100,
            x: 0,
            y: top,
            toJSON: () => ({}),
        });
    });
};

/** the top of a row in the stacked layout */
const rowTop = (el: HTMLElement): number => screen.getAllByRole("treeitem").indexOf(el) * ROW_H;

/**
 * A drag event on `el` at height `y` inside that row (jsdom has no DragEvent, so clientY is defined by hand). The
 * handler hit-tests with the live rects of ALL rows, so the layout is stacked first.
 */
function dragAt(
    el: HTMLElement,
    type: "dragOver" | "dragEnter" | "drop",
    y: number,
    dataTransfer: object,
    offset = 0,
): void {
    layoutRows(offset);
    const event = createEvent[type](el, { dataTransfer });
    Object.defineProperty(event, "clientY", { value: rowTop(el) + y - offset });
    fireEvent(el, event);
}

/** a drag event at the middle of the row */
const over = (el: HTMLElement, type: "dragOver" | "dragEnter" | "drop", dataTransfer: object): void =>
    dragAt(el, type, ROW_H / 2, dataTransfer);

const dataTransfer = () => ({ setData: vi.fn(), getData: vi.fn(), effectAllowed: "", dropEffect: "" });
const withBox = (el: HTMLElement): HTMLElement => el;

describe("drag and drop (native): the handler contract a real browser needs", () => {
    // Root cause of "drag and drop does nothing" in Chrome/Edge: dragstart changed the DOM synchronously (state
    // update -> drop zone and dimmed row rendered at the end of the event) and Chrome then cancels the drag: no
    // dragenter, dragover, drop or dragend ever follows. jsdom cannot show the cancel, so the contract is asserted.
    it("dragstart sets the private type and the effect, and changes NOTHING in the DOM until the event is over", async () => {
        const { Host } = makeHost(DeviceTree, "bridge.devices", nested());
        render(<Host />);
        const row = entry("Garagentor");
        const dt = { ...dataTransfer(), setDragImage: vi.fn() };
        fireEvent.dragStart(grip(row), { dataTransfer: dt });
        expect(dt.setData).toHaveBeenCalledWith("application/x-yahka-nav", expect.any(String));
        expect(dt.effectAllowed).toBe("move");
        expect(dt.setDragImage).toHaveBeenCalledTimes(1);
        // the native image is the invisible 1x1 canvas, kept in the DOM
        const image = dt.setDragImage.mock.calls[0][0] as HTMLCanvasElement;
        expect(image.tagName).toBe("CANVAS");
        expect([image.width, image.height]).toEqual([1, 1]);
        expect(image.isConnected).toBe(true);
        await screen.findByTestId("yahka-drop-root");
    });

    describe("the pointer-following drag card", () => {
        const rectOf = (el: HTMLElement) =>
            vi.spyOn(el, "getBoundingClientRect").mockReturnValue({
                top: 100,
                left: 10,
                width: 300,
                height: 32,
                bottom: 132,
                right: 310,
                x: 10,
                y: 100,
                toJSON: () => ({}),
            });
        const start = async (el: HTMLElement) => {
            rectOf(el.closest('[role="treeitem"]') as HTMLElement);
            const dt = { ...dataTransfer(), setDragImage: vi.fn() };
            const event = createEvent.dragStart(grip(el), { dataTransfer: dt });
            Object.defineProperty(event, "clientX", { value: 300 });
            Object.defineProperty(event, "clientY", { value: 110 });
            fireEvent(grip(el), event);
            const card = await screen.findByTestId("yahka-drag-overlay");
            return { dt, card };
        };
        const moveTo = (x: number, y: number) => {
            const event = createEvent.dragOver(document.body, { dataTransfer: dataTransfer() });
            Object.defineProperty(event, "clientX", { value: x });
            Object.defineProperty(event, "clientY", { value: y });
            fireEvent(document.body, event);
        };

        it("follows the pointer", async () => {
            const { Host } = makeHost(DeviceTree, "bridge.devices", nested());
            render(<Host />);
            const { card } = await start(entry("Heizung Bad"));
            moveTo(500, 400);
            await vi.waitFor(() => expect(card.style.transform).toBe("translate(210px, 390px)"));
        });

        it("marks the drop target above the card: a line between rows, a frame around a folder", async () => {
            const { Host } = makeHost(DeviceTree, "bridge.devices", nested());
            render(<Host />);
            const { dt, card } = await start(entry("Heizung Bad"));
            const mark = screen.getByTestId("yahka-drag-mark");
            expect(mark.style.visibility).toBe("hidden");
            expect(Number(getComputedStyle(mark).zIndex)).toBeGreaterThan(Number(getComputedStyle(card).zIndex));
            const target = entry("Flur Dimmer");
            dragAt(target, "dragOver", 2, dt);
            expect(mark.style.visibility).toBe("visible");
            expect(mark.style.transform).toBe(`translate(0px, ${rowTop(target)}px)`);
            expect(mark.style.height).toBe("4px");
            dragAt(target, "dragOver", ROW_H - 2, dt);
            expect(mark.style.transform).toBe(`translate(0px, ${rowTop(target) + ROW_H - 4}px)`);
            over(folderRow("og"), "dragOver", dt);
            expect(mark.style.transform).toBe(`translate(0px, ${rowTop(folderRow("og"))}px)`);
            expect(mark.style.height).toBe(`${ROW_H}px`);
        });

        it("disappears on dragend", async () => {
            const { Host } = makeHost(DeviceTree, "bridge.devices", nested());
            render(<Host />);
            await start(entry("Heizung Bad"));
            fireEvent.dragEnd(grip(entry("Heizung Bad")));
            expect(screen.queryByTestId("yahka-drag-overlay")).toBeNull();
        });

        it("disappears on drop", async () => {
            const { Host } = makeHost(DeviceTree, "bridge.devices", nested());
            render(<Host />);
            const { dt } = await start(entry("Heizung Bad"));
            over(folderRow("eg"), "dragOver", dt);
            over(folderRow("eg"), "drop", dt);
            expect(screen.queryByTestId("yahka-drag-overlay")).toBeNull();
        });
    });

    it("scrolls the tree near its bottom edge while dragging and stops when the drag ends", () => {
        vi.useFakeTimers();
        try {
            const { Host } = makeHost(DeviceTree, "bridge.devices", nested());
            render(<Host />);
            const dt = dataTransfer();
            fireEvent.dragStart(grip(entry("Garagentor")), { dataTransfer: dt });
            const box = screen.getByRole("tree").parentElement as HTMLElement;
            box.getBoundingClientRect = () => ({
                top: 0,
                bottom: 200,
                height: 200,
                left: 0,
                right: 300,
                width: 300,
                x: 0,
                y: 0,
                toJSON: () => ({}),
            });
            Object.defineProperty(box, "scrollHeight", { value: 1000, configurable: true });
            Object.defineProperty(box, "clientHeight", { value: 200, configurable: true });
            Object.defineProperty(box, "scrollTop", { value: 0, configurable: true });
            const scrollBy = vi.fn();
            box.scrollBy = scrollBy;
            // over a ROW: the row stops the event, so the scroll zone has to listen in the capture phase
            dragAt(entry("Heizung Bad"), "dragOver", 195, dt);
            act(() => {
                vi.advanceTimersByTime(50);
            });
            expect(scrollBy).toHaveBeenCalled();
            expect(scrollBy.mock.calls[0][0].top).toBeGreaterThan(0);
            fireEvent.dragEnd(grip(entry("Garagentor")));
            scrollBy.mockClear();
            act(() => {
                vi.advanceTimersByTime(200);
            });
            expect(scrollBy).not.toHaveBeenCalled();
        } finally {
            vi.useRealTimers();
        }
    });

    it("dragstart renders nothing synchronously (no drop zone, no dimmed row)", () => {
        const { Host } = makeHost(DeviceTree, "bridge.devices", nested());
        render(<Host />);
        const row = entry("Garagentor");
        const before = row.outerHTML;
        fireEvent.dragStart(grip(row), { dataTransfer: dataTransfer() });
        expect(screen.queryByTestId("yahka-drop-root")).toBeNull();
        expect(entry("Garagentor").outerHTML).toBe(before);
    });

    it("dragenter and dragover call preventDefault on a folder row (else the browser refuses the drop)", () => {
        const { Host } = makeHost(DeviceTree, "bridge.devices", nested());
        render(<Host />);
        const dt = dataTransfer();
        fireEvent.dragStart(grip(entry("Garagentor")), { dataTransfer: dt });
        for (const type of ["dragEnter", "dragOver"] as const) {
            layoutRows();
            const event = createEvent[type](folderRow("og/bad"), { dataTransfer: dt });
            Object.defineProperty(event, "clientY", { value: rowTop(folderRow("og/bad")) + 10 });
            fireEvent(folderRow("og/bad"), event);
            expect(event.defaultPrevented, type).toBe(true);
        }
        expect(dt.dropEffect).toBe("move");
    });

    it("drop reads the dragged key from the drag data and calls moveItem with the folder", () => {
        const { Host, handle } = makeHost(DeviceTree, "bridge.devices", nested());
        render(<Host />);
        const dt = dataTransfer();
        fireEvent.dragStart(grip(entry("Garagentor")), { dataTransfer: dt });
        const key = dt.setData.mock.calls[0][1] as string;
        // a drop must not depend on the component's render state: the data transfer alone names the item
        dt.getData.mockImplementation((type: string) => (type === "application/x-yahka-nav" ? key : ""));
        layoutRows();
        const drop = createEvent.drop(folderRow("og/bad"), { dataTransfer: dt });
        Object.defineProperty(drop, "clientY", { value: rowTop(folderRow("og/bad")) + 10 });
        fireEvent(folderRow("og/bad"), drop);
        expect(drop.defaultPrevented).toBe(true);
        expect(dt.getData).toHaveBeenCalledWith("application/x-yahka-nav");
        expect(handle.current().bridge.devices[4].groupString).toBe("OG/Bad");
    });

    it("a collapsed folder opens after the pointer rested on it, and the hover is cleared on dragend", async () => {
        vi.useFakeTimers();
        try {
            const { Host } = makeHost(DeviceTree, "bridge.devices", nested());
            render(<Host />);
            fireEvent.click(within(folderRow("og")).getAllByRole("button")[0]);
            expect(visibleRows()).not.toContain("[og/bad]");
            const dt = dataTransfer();
            fireEvent.dragStart(grip(entry("Garagentor")), { dataTransfer: dt });
            over(folderRow("og"), "dragOver", dt);
            act(() => {
                vi.advanceTimersByTime(900);
            });
            expect(visibleRows()).toContain("[og/bad]");
            fireEvent.dragEnd(grip(entry("Garagentor")));
        } finally {
            vi.useRealTimers();
        }
    });
});

describe("drag handle", () => {
    it("every row, folders included, has a labelled handle; the row itself is not draggable", () => {
        const { Host } = makeHost(DeviceTree, "bridge.devices", nested());
        render(<Host />);
        const rows = screen.getAllByRole("treeitem");
        expect(screen.getAllByTestId("yahka-drag-handle")).toHaveLength(rows.length);
        for (const row of rows) {
            expect(row.getAttribute("draggable")).toBeNull();
            const handle = within(row).getByTestId("yahka-drag-handle");
            expect(handle.getAttribute("draggable")).toBe("true");
            expect(handle.getAttribute("aria-label")).toMatch(/^Drag to move /);
            // far right: the last element of the row
            expect(row.lastElementChild).toBe(handle);
        }
    });

    it("shows the translated type label instead of the raw id", () => {
        const { Host } = makeHost(DeviceTree, "bridge.devices", nested());
        render(<Host />);
        expect(within(entry("Rollladen Küche")).getByTestId("yahka-entry-secondary").textContent).toBe(
            "Window Covering",
        );
    });

    it("drags a folder by its handle into another folder: only groupString of the items below it changes", () => {
        const { Host, handle } = makeHost(DeviceTree, "bridge.devices", nested());
        render(<Host />);
        const before = clone(handle.stored);
        const dt = dataTransfer();
        fireEvent.dragStart(grip(folderRow("eg/küche")), { dataTransfer: dt });
        expect(dt.setData).toHaveBeenCalledWith("application/x-yahka-nav", "folder:eg/küche");
        over(folderRow("og"), "dragOver", dt);
        over(folderRow("og"), "drop", dt);
        const saved = expectTreeOnlyWrite(handle, before);
        expect(saved.bridge.devices[2].groupString).toBe("OG/Küche");
        expect(names(handle)).toEqual(before.bridge.devices.map((d: any) => d.name));
    });

    describe("moving to the top level", () => {
        /** a drop at `clientY` on `el`, wherever the pointer is (not inside a row) */
        const dropAtY = (el: HTMLElement, type: "dragOver" | "drop", clientY: number, dt: object): void => {
            layoutRows();
            const event = createEvent[type](el, { dataTransfer: dt });
            Object.defineProperty(event, "clientY", { value: clientY });
            fireEvent(el, event);
        };
        const belowTree = (): number => screen.getAllByRole("treeitem").length * ROW_H + 50;

        it("a nested folder dropped on the top level zone moves to the top level", async () => {
            const { Host, handle } = makeHost(DeviceTree, "bridge.devices", nested());
            render(<Host />);
            const before = clone(handle.stored);
            const dt = dataTransfer();
            fireEvent.dragStart(grip(folderRow("eg/küche")), { dataTransfer: dt });
            const zone = await screen.findByTestId("yahka-drop-root");
            over(zone, "dragOver", dt);
            over(zone, "drop", dt);
            const saved = expectTreeOnlyWrite(handle, before);
            expect(saved.bridge.devices[2].groupString).toBe("Küche");
            expect(names(handle)).toEqual(before.bridge.devices.map((d: any) => d.name));
        });

        it("a nested folder dropped on the empty space below the last row moves to the top level", async () => {
            const { Host, handle } = makeHost(DeviceTree, "bridge.devices", nested());
            render(<Host />);
            const before = clone(handle.stored);
            const dt = dataTransfer();
            fireEvent.dragStart(grip(folderRow("eg/küche")), { dataTransfer: dt });
            await screen.findByTestId("yahka-drop-root");
            const box = screen.getByRole("tree").parentElement as HTMLElement;
            const over1 = createEvent.dragOver(box, { dataTransfer: dt });
            Object.defineProperty(over1, "clientY", { value: belowTree() });
            layoutRows();
            fireEvent(box, over1);
            expect(over1.defaultPrevented).toBe(true);
            expect(dt.dropEffect).toBe("move");
            dropAtY(box, "drop", belowTree(), dt);
            const saved = expectTreeOnlyWrite(handle, before);
            expect(saved.bridge.devices[2].groupString).toBe("Küche");
        });

        it("an item dropped below the last row moves to the top level", async () => {
            const { Host, handle } = makeHost(DeviceTree, "bridge.devices", nested());
            render(<Host />);
            const dt = dataTransfer();
            fireEvent.dragStart(grip(entry("Heizung Bad")), { dataTransfer: dt });
            await screen.findByTestId("yahka-drop-root");
            const box = screen.getByRole("tree").parentElement as HTMLElement;
            dropAtY(box, "dragOver", belowTree(), dt);
            dropAtY(box, "drop", belowTree(), dt);
            expect(handle.current().bridge.devices[1].groupString).toBe("");
        });
    });

    it("refuses to drop a folder into itself or its own sub folder", () => {
        const { Host, handle } = makeHost(DeviceTree, "bridge.devices", nested());
        render(<Host />);
        const dt = dataTransfer();
        fireEvent.dragStart(grip(folderRow("eg")), { dataTransfer: dt });
        over(folderRow("eg/küche"), "dragOver", dt);
        over(folderRow("eg/küche"), "drop", dt);
        over(folderRow("eg"), "drop", dt);
        expect(handle.onChange).not.toHaveBeenCalled();
    });
});

describe("resizable nav", () => {
    afterEach(() => window.localStorage.clear());

    it("drags with pointer events, clamped to the range, and starts from the stored width", () => {
        window.localStorage.setItem("yahka.navWidth", "400");
        const { Host } = makeHost(DeviceTree, "bridge.devices", nested());
        render(<Host />);
        const splitter = screen.getByRole("separator");
        expect(splitter.getAttribute("aria-valuenow")).toBe("400");
        fireEvent.pointerDown(splitter, { button: 0, clientX: 400, pointerId: 1 });
        fireEvent.pointerMove(splitter, { clientX: 450, pointerId: 1 });
        expect(splitter.getAttribute("aria-valuenow")).toBe("450");
        fireEvent.pointerMove(splitter, { clientX: 5000, pointerId: 1 });
        expect(splitter.getAttribute("aria-valuenow")).toBe(splitter.getAttribute("aria-valuemax"));
        fireEvent.pointerUp(splitter, { clientX: 450, pointerId: 1 });
        expect(window.localStorage.getItem("yahka.navWidth")).toBe("450");
    });
});

describe("drag and drop (native)", () => {
    it("drops an item onto a folder row: moved to that folder, one write", () => {
        const { Host, handle } = makeHost(DeviceTree, "bridge.devices", nested());
        render(<Host />);
        const before = clone(handle.stored);
        const dt = dataTransfer();
        fireEvent.dragStart(grip(entry("Garagentor")), { dataTransfer: dt });
        // a private type only: text/plain could be dropped into a text field (the Name field) and change an identity
        expect(dt.setData).toHaveBeenCalledWith("application/x-yahka-nav", expect.any(String));
        expect(dt.setData).not.toHaveBeenCalledWith("text/plain", expect.anything());
        over(folderRow("og/bad"), "dragOver", dt);
        over(folderRow("og/bad"), "drop", dt);
        fireEvent.dragEnd(grip(entry("Garagentor")));
        const saved = expectTreeOnlyWrite(handle, before);
        expect(saved.bridge.devices[4].groupString).toBe("OG/Bad");
        expect(names(handle)).toEqual(before.bridge.devices.map((d: any) => d.name));
    });

    it("drops between two items: the dragged one lands before the lower half target / after the upper half target", () => {
        const native = nested();
        native.bridge!.devices[3].groupString = "EG/Wohnzimmer";
        native.bridge!.devices[4].groupString = "EG/Wohnzimmer";
        const { Host, handle } = makeHost(DeviceTree, "bridge.devices", native);
        render(<Host />);
        const before = clone(handle.stored);
        // Wohnzimmer: Flur Dimmer, Garagentor, Wohnzimmer Licht (by name). Drag Wohnzimmer Licht before Flur Dimmer.
        const dt = dataTransfer();
        fireEvent.dragStart(grip(entry("Wohnzimmer Licht")), { dataTransfer: dt });
        const target = withBox(entry("Flur Dimmer"));
        dragAt(target, "dragOver", 2, dt);
        dragAt(target, "drop", 2, dt);
        expectTreeOnlyWrite(handle, before);
        const rows = visibleRows();
        expect(rows.indexOf("Wohnzimmer Licht")).toBeLessThan(rows.indexOf("Flur Dimmer"));
        // and now after Garagentor (lower half)
        const dt2 = dataTransfer();
        fireEvent.dragStart(grip(entry("Wohnzimmer Licht")), { dataTransfer: dt2 });
        const last = withBox(entry("Garagentor"));
        dragAt(last, "dragOver", 18, dt2);
        dragAt(last, "drop", 18, dt2);
        const after = visibleRows();
        expect(after.indexOf("Wohnzimmer Licht")).toBeGreaterThan(after.indexOf("Garagentor"));
    });

    it("drops onto the top level zone", async () => {
        const { Host, handle } = makeHost(DeviceTree, "bridge.devices", nested());
        render(<Host />);
        const dt = dataTransfer();
        fireEvent.dragStart(grip(entry("Heizung Bad")), { dataTransfer: dt });
        await screen.findByTestId("yahka-drop-root");
        const zone = screen.getByTestId("yahka-drop-root");
        over(zone, "dragOver", dt);
        over(zone, "drop", dt);
        expect(handle.current().bridge.devices[1].groupString).toBe("");
    });

    it("a no-op drop writes nothing (onto itself, into its own gap, at its own position)", () => {
        const native = nested();
        native.bridge!.devices[3].groupString = "EG/Wohnzimmer";
        const { Host, handle } = makeHost(DeviceTree, "bridge.devices", native);
        render(<Host />);
        // Heizung Bad is alone in OG/Bad: dropping it on its own folder changes nothing
        let dt = dataTransfer();
        fireEvent.dragStart(grip(entry("Heizung Bad")), { dataTransfer: dt });
        over(folderRow("og/bad"), "drop", dt);
        // onto itself
        dt = dataTransfer();
        fireEvent.dragStart(grip(entry("Flur Dimmer")), { dataTransfer: dt });
        const self = withBox(entry("Flur Dimmer"));
        dragAt(self, "dragOver", 3, dt);
        dragAt(self, "drop", 3, dt);
        // the lower half of the item above it: its own place
        dt = dataTransfer();
        fireEvent.dragStart(grip(entry("Wohnzimmer Licht")), { dataTransfer: dt });
        const above = withBox(entry("Flur Dimmer"));
        dragAt(above, "dragOver", 18, dt);
        dragAt(above, "drop", 18, dt);
        expect(handle.onChange).not.toHaveBeenCalled();
        expect(handle.current()).toEqual(handle.stored);
    });
});

describe("focus, context menu and own-folder drops", () => {
    it("gives the focus back to the moved row after Alt+Down", () => {
        const native = nested();
        native.bridge!.devices[3].groupString = "EG/Wohnzimmer";
        const { Host } = makeHost(DeviceTree, "bridge.devices", native);
        render(<Host />);
        const spy = vi.spyOn(HTMLElement.prototype, "focus");
        fireEvent.keyDown(entry("Flur Dimmer"), { key: "ArrowDown", altKey: true });
        expect(spy.mock.contexts.some(el => el === entry("Flur Dimmer"))).toBe(true);
        spy.mockRestore();
    });

    it("the context menu event opens the menu too", () => {
        const { Host } = makeHost(DeviceTree, "bridge.devices", nested());
        render(<Host />);
        fireEvent.contextMenu(entry("Heizung Bad"));
        expect(screen.getByRole("menu")).toBeTruthy();
    });
});

describe("folders: new, rename, dissolve", () => {
    it("a new folder is empty, written nowhere, and exists until an item moves in", () => {
        const { Host, handle } = makeHost(DeviceTree, "bridge.devices", nested());
        render(<Host />);
        fireEvent.click(screen.getByTestId("yahka-new-folder"));
        fireEvent.change(screen.getByTestId("yahka-folder-name"), { target: { value: "Keller" } });
        fireEvent.click(within(screen.getByTestId("yahka-folder-dialog")).getByRole("button", { name: "Create" }));
        expect(handle.onChange).not.toHaveBeenCalled();
        expect(visibleRows()).toContain("[keller]");
        expect(within(folderRow("keller")).getByTestId("yahka-folder-count").textContent).toBe("0");
        // drop an item into it
        const dt = dataTransfer();
        fireEvent.dragStart(grip(entry("Garagentor")), { dataTransfer: dt });
        over(folderRow("keller"), "drop", dt);
        expect(handle.current().bridge.devices[4].groupString).toBe("Keller");
    });

    it("the new folder dialog defaults to the top level, even when a folder is selected", () => {
        const { Host, handle } = makeHost(DeviceTree, "bridge.devices", nested());
        render(<Host />);
        selectEntry("Heizung Bad");
        fireEvent.click(within(folderRow("eg")).getAllByRole("button")[0]);
        fireEvent.click(screen.getByTestId("yahka-new-folder"));
        const parent = screen.getByTestId<HTMLInputElement>("yahka-folder-parent");
        expect(parent.value).toBe("[]");
        expect(
            within(screen.getByTestId("yahka-folder-dialog")).getByRole("combobox", { name: "Parent folder" }),
        ).toBeTruthy();
        fireEvent.change(screen.getByTestId("yahka-folder-name"), { target: { value: "Keller" } });
        fireEvent.click(within(screen.getByTestId("yahka-folder-dialog")).getByRole("button", { name: "Create" }));
        expect(handle.onChange).not.toHaveBeenCalled();
        expect(visibleRows()).toContain("[keller]");
        expect(visibleRows()).not.toContain("[eg/keller]");
    });

    it('"New subfolder…" from a folder menu preselects that folder as the parent', () => {
        const { Host } = makeHost(DeviceTree, "bridge.devices", nested());
        render(<Host />);
        folderAction("og/bad", "New subfolder…");
        expect(screen.getByTestId<HTMLInputElement>("yahka-folder-parent").value).toBe('["OG","Bad"]');
    });

    it("a picked parent folder gets the new folder, opened and visible", () => {
        const { Host, handle } = makeHost(DeviceTree, "bridge.devices", nested());
        render(<Host />);
        // the parent is collapsed first: the new folder opens it
        fireEvent.click(within(folderRow("eg/küche")).getAllByRole("button")[0]);
        expect(visibleRows()).not.toContain("Rollladen Küche");
        fireEvent.click(screen.getByTestId("yahka-new-folder"));
        fireEvent.change(screen.getByTestId("yahka-folder-parent"), { target: { value: '["EG","Küche"]' } });
        fireEvent.change(screen.getByTestId("yahka-folder-name"), { target: { value: "Speis" } });
        fireEvent.click(within(screen.getByTestId("yahka-folder-dialog")).getByRole("button", { name: "Create" }));
        expect(handle.onChange).not.toHaveBeenCalled();
        expect(visibleRows()).toContain("[eg/küche/speis]");
        expect(visibleRows()).toContain("Rollladen Küche");
        // an item moved into it gets the full path
        const dt = dataTransfer();
        fireEvent.dragStart(grip(entry("Garagentor")), { dataTransfer: dt });
        over(folderRow("eg/küche/speis"), "drop", dt);
        expect(handle.current().bridge.devices[4].groupString).toBe("EG/Küche/Speis");
    });

    it('rejects folder names that are empty or contain "/"', () => {
        const { Host } = makeHost(DeviceTree, "bridge.devices", nested());
        render(<Host />);
        fireEvent.click(screen.getByTestId("yahka-new-folder"));
        const create = within(screen.getByTestId("yahka-folder-dialog")).getByRole("button", { name: "Create" });
        expect((create as HTMLButtonElement).disabled).toBe(true);
        fireEvent.change(screen.getByTestId("yahka-folder-name"), { target: { value: "a/b" } });
        expect((create as HTMLButtonElement).disabled).toBe(true);
    });

    it("rename rewrites the path prefix of every item inside, at any depth, in ONE write", () => {
        const { Host, handle } = makeHost(DeviceTree, "bridge.devices", nested());
        render(<Host />);
        const before = clone(handle.stored);
        folderAction("eg", "Rename folder");
        fireEvent.change(screen.getByTestId("yahka-folder-name"), { target: { value: "Erdgeschoss" } });
        fireEvent.click(within(screen.getByTestId("yahka-folder-dialog")).getByRole("button", { name: "Rename" }));
        const saved = expectTreeOnlyWrite(handle, before);
        expect(saved.bridge.devices.map((d: any) => d.groupString)).toEqual([
            "Erdgeschoss/Wohnzimmer",
            "OG/Bad",
            "Erdgeschoss/Küche",
            "Erdgeschoss",
            "",
        ]);
        expect(visibleRows()[0]).toBe("[erdgeschoss]");
    });

    it("dissolve moves the items up one level after a confirmation, in ONE write; nothing is deleted", () => {
        const { Host, handle } = makeHost(DeviceTree, "bridge.devices", nested());
        render(<Host />);
        const before = clone(handle.stored);
        folderAction("eg", "Dissolve folder");
        expect(handle.onChange).not.toHaveBeenCalled();
        fireEvent.click(within(screen.getByTestId("yahka-confirm")).getByRole("button", { name: "Dissolve" }));
        const saved = expectTreeOnlyWrite(handle, before);
        expect(saved.bridge.devices.map((d: any) => d.groupString)).toEqual(["Wohnzimmer", "OG/Bad", "Küche", "", ""]);
        expect(visibleRows().filter(r => r.startsWith("["))).toEqual(["[küche]", "[og]", "[og/bad]", "[wohnzimmer]"]);
    });
});

describe('"New device" in the folder menu', () => {
    const folderSelect = (): string => screen.getByTestId<HTMLInputElement>("yahka-newdevice-folder").value;

    it("opens the dialog with that folder preselected and creates the device there", () => {
        const { Host, handle } = makeHost(DeviceTree, "bridge.devices", nested());
        render(<Host />);
        selectEntry("Heizung Bad");
        folderAction("eg/küche", "New device");
        expect(folderSelect()).toBe('["EG","Küche"]');
        expect(handle.onChange).not.toHaveBeenCalled();
        fireEvent.click(screen.getByTestId("yahka-newdevice-create"));
        expect(handle.current().bridge.devices[5].groupString).toBe("EG/Küche");
    });

    it("works for an empty folder", () => {
        const { Host, handle } = makeHost(DeviceTree, "bridge.devices", nested());
        render(<Host />);
        fireEvent.click(screen.getByTestId("yahka-new-folder"));
        fireEvent.change(screen.getByTestId("yahka-folder-name"), { target: { value: "Keller" } });
        fireEvent.click(within(screen.getByTestId("yahka-folder-dialog")).getByRole("button", { name: "Create" }));
        folderAction("keller", "New device");
        expect(folderSelect()).toBe('["Keller"]');
        fireEvent.click(screen.getByTestId("yahka-newdevice-create"));
        expect(handle.current().bridge.devices[5].groupString).toBe("Keller");
    });

    it("the toolbar button still starts at the top level when nothing is selected", () => {
        const { Host } = makeHost(DeviceTree, "bridge.devices", nested());
        render(<Host />);
        fireEvent.click(screen.getByTestId("yahka-add"));
        expect(folderSelect()).toBe("[]");
    });

    it('cameras: "New camera" opens the camera dialog in that folder', () => {
        const native = nested() as Record<string, any>;
        native.cameras = [{ name: "Cam", enabled: true, groupString: "Garten" }];
        const { Host, handle } = makeHost(CameraList, "cameras", native);
        render(<Host />);
        folderAction("garten", "New camera");
        expect(folderSelect()).toBe('["Garten"]');
        fireEvent.click(screen.getByTestId("yahka-newdevice-create"));
        expect(handle.current().cameras[1].groupString).toBe("Garten");
    });
});

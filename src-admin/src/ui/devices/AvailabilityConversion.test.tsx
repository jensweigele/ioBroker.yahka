// The optional conversion of a device's availability state in the device editor.
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import DeviceTree from "../../components/DeviceTree";
import { duplicateNode } from "../../lib/identity";
import {
    allFunctionEntries,
    chooseFunction,
    functionMenuByLabel,
    makeHost,
    openFunctionMenu,
    selectEntry,
} from "../../../test/harness";
import { fixture } from "../../../test/helpers";

afterEach(cleanup);

const DEVICE = "Heizung Bad";

function open(keys: Record<string, unknown>) {
    const data = fixture("b-typical-bridge.v1.expected");
    Object.assign(data.bridge!.devices[1], keys);
    const host = makeHost(DeviceTree, "bridge.devices", data);
    render(<host.Host />);
    selectEntry(DEVICE);
    return {
        ...host,
        device: (): Record<string, any> => host.handle.current().bridge.devices[1],
    };
}

const menu = (): HTMLElement => functionMenuByLabel(screen.getByTestId("yahka-availability"), "Conversion");
const stateInput = (): HTMLInputElement =>
    screen.getByRole<HTMLInputElement>("textbox", { name: "Availability state" });
const UNREACH = "hm-rpc.0.DEV.0.UNREACH";

describe("availability conversion", () => {
    it('is always shown, disabled without a state, and says "None" (missing key and empty string)', () => {
        for (const availableState of ["", "  ", undefined]) {
            for (const conversion of ["", undefined]) {
                const { handle } = open({ availableState, availableStateConversionFunction: conversion });
                expect(menu().textContent).toContain("None");
                expect(menu().getAttribute("aria-disabled")).toBe("true");
                fireEvent.mouseDown(menu());
                expect(screen.queryByRole("menu")).toBeNull();
                // the tip stays reachable
                const tip = screen.getByTestId<HTMLButtonElement>("yahka-tip-availableStateConversion");
                expect(tip.disabled).toBe(false);
                expect(handle.onChange).not.toHaveBeenCalled();
                cleanup();
            }
        }
    });

    it('says "None" and is enabled with a state and no stored conversion', () => {
        for (const availableStateConversionFunction of ["", undefined]) {
            open({ availableState: UNREACH, availableStateConversionFunction });
            expect(menu().textContent).toContain("None");
            expect(menu().getAttribute("aria-disabled")).toBeNull();
            cleanup();
        }
    });

    it("state and conversion share one row", () => {
        open({ availableState: UNREACH });
        const row = screen.getByTestId("yahka-availability-row");
        expect(row.contains(stateInput())).toBe(true);
        expect(row.contains(menu())).toBe(true);
        expect(getComputedStyle(row).flexWrap).toBe("wrap");
    });

    it("the map and script editors sit below the row", () => {
        for (const [availableStateConversionFunction, find] of [
            ["map", () => screen.getByRole("button", { name: "Add new mapping" })],
            ["script", () => screen.getByRole("textbox", { name: "ioBroker → HomeKit" })],
        ] as const) {
            open({ availableState: UNREACH, availableStateConversionFunction });
            expect(screen.getByTestId("yahka-availability-row").contains(find())).toBe(false);
            cleanup();
        }
    });

    it("offers none, invert, map and script only", () => {
        open({ availableState: UNREACH });
        openFunctionMenu(menu());
        const entries = allFunctionEntries().map(e => e.textContent ?? "");
        expect(entries).toHaveLength(4);
        for (const label of ["None", "Invert", "Map table", "Script"]) {
            expect(entries.filter(text => text.startsWith(label))).toHaveLength(1);
        }
    });

    it("viewing a device never writes", () => {
        for (const keys of [{}, { availableStateConversionFunction: "invert" }]) {
            const { handle } = open({ availableState: UNREACH, ...keys });
            expect(menu()).toBeTruthy();
            expect(handle.onChange).not.toHaveBeenCalled();
            cleanup();
        }
    });

    it("invert stores the function only; none removes both keys", () => {
        const { handle, device } = open({ availableState: UNREACH });
        chooseFunction(menu(), /^Invert/);
        expect(device().availableStateConversionFunction).toBe("invert");
        expect(device()).not.toHaveProperty("availableStateConversionParameters");
        chooseFunction(menu(), /^None/);
        expect(device()).not.toHaveProperty("availableStateConversionFunction");
        expect(device()).not.toHaveProperty("availableStateConversionParameters");
        expect(device().availableState).toBe(UNREACH);
        expect(handle.onChange).toHaveBeenCalledTimes(2);
    });

    it('script: only the "to HomeKit" direction is shown, both parts are stored', () => {
        const { device } = open({ availableState: UNREACH });
        chooseFunction(menu(), /Script/);
        expect(device().availableStateConversionParameters).toEqual({
            toHomeKit: "return value",
            toIOBroker: "return value",
        });
        const block = screen.getByTestId("yahka-availability");
        expect(within(block).queryByRole("textbox", { name: "HomeKit → ioBroker" })).toBeNull();
        const code = within(block).getByRole("textbox", { name: "ioBroker → HomeKit" });
        fireEvent.change(code, { target: { value: "return value === false;" } });
        expect(device().availableStateConversionParameters).toEqual({
            toHomeKit: "return value === false;",
            toIOBroker: "return value",
        });
        fireEvent.change(code, { target: { value: "" } });
        expect(device().availableStateConversionParameters).toEqual({ toHomeKit: "", toIOBroker: "return value" });
    });

    it("map: the table editor stores the mappings", () => {
        const { device } = open({ availableState: UNREACH });
        chooseFunction(menu(), /Map table/);
        expect(device().availableStateConversionParameters).toEqual({ mappings: [] });
        fireEvent.click(screen.getByRole("button", { name: "Add new mapping" }));
        fireEvent.change(screen.getByRole("textbox", { name: "ioBroker Value" }), { target: { value: "true" } });
        fireEvent.change(screen.getByRole("textbox", { name: "HomeKit Value" }), { target: { value: "false" } });
        expect(device().availableStateConversionParameters).toEqual({ mappings: [{ left: "true", right: "false" }] });
    });

    it("clearing the state removes both keys in one write", () => {
        const { handle, device } = open({
            availableState: UNREACH,
            availableStateConversionFunction: "script",
            availableStateConversionParameters: { toHomeKit: "return !value;", toIOBroker: "return value" },
        });
        fireEvent.change(stateInput(), { target: { value: "" } });
        expect(handle.onChange).toHaveBeenCalledTimes(1);
        expect(device().availableState).toBe("");
        expect(device()).not.toHaveProperty("availableStateConversionFunction");
        expect(device()).not.toHaveProperty("availableStateConversionParameters");
        expect(menu().textContent).toContain("None");
        expect(menu().getAttribute("aria-disabled")).toBe("true");
        expect(screen.queryByRole("textbox", { name: "ioBroker → HomeKit" })).toBeNull();
    });

    it("changing the state keeps the conversion", () => {
        const { device } = open({ availableState: UNREACH, availableStateConversionFunction: "invert" });
        fireEvent.change(stateInput(), { target: { value: "other.0.state" } });
        expect(device().availableStateConversionFunction).toBe("invert");
    });

    it("a copy of a device keeps the conversion together with the state", () => {
        const source = {
            name: "A",
            availableState: UNREACH,
            availableStateConversionFunction: "script",
            availableStateConversionParameters: { toHomeKit: "return !value;", toIOBroker: "return value" },
        };
        const copy = duplicateNode(source, { ident: "Yahka-0", names: ["A"], usernames: [] });
        expect(copy).toEqual({
            ...source,
            name: "A copy",
            hapUuidSeed: expect.stringMatching(/^Yahka-0:[0-9a-f]{8}$/),
        });
    });
});

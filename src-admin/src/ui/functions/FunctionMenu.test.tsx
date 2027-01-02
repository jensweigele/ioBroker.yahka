import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { cleanup, fireEvent, render, screen, within, act } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import DeviceTree from "../../components/DeviceTree";
import {
    CONVERSION_CATALOG,
    CONVERSION_FUNCTIONS,
    HEATING_LEGACY,
    IN_OUT_CATALOG,
    IN_OUT_FUNCTIONS,
} from "../../lib/conversion";
import { HOVER_GRACE_MS } from "../menus/GroupedMenu";
import { fixture } from "../../../test/helpers";
import {
    allFunctionEntries,
    chooseFunction,
    findFunctionEntry,
    functionMenuByLabel,
    openFunctionMenu,
    makeHost,
    selectEntry,
    mountCards,
} from "../../../test/harness";

afterEach(cleanup);

const char = (name: string): HTMLElement => screen.getByTestId(`yahka-char-${name}`);

describe("function catalog", () => {
    it("lists exactly the functions that the backend registers", () => {
        const source = readFileSync(resolve(import.meta.dirname, "../../../../src/functions/register.ts"), "utf8");
        const registered = (factory: string): string[] =>
            [
                ...source.matchAll(
                    new RegExp(
                        `\\b${factory}\\s*(?:\\[\\s*(['"\`])([^'"\`]+)\\1\\s*\\]|\\.([A-Za-z_$][\\w$]*))\\s*=(?!=)`,
                        "g",
                    ),
                ),
            ].map(m => m[2] ?? m[3]);
        const inOut = registered("inOutFactory");
        const conversion = registered("conversionFactory");
        expect(inOut.length).toBeGreaterThan(5);
        expect(conversion.length).toBeGreaterThan(8);
        // the catalog also has "none" (empty id) and hides the legacy misspelling behind the canonical name
        expect([...IN_OUT_FUNCTIONS].filter(Boolean).sort()).toEqual([...inOut].sort());
        expect([...CONVERSION_FUNCTIONS].filter(Boolean).sort()).toEqual(
            conversion.filter(id => id !== HEATING_LEGACY).sort(),
        );
        expect(conversion).toContain(HEATING_LEGACY);
    });
});

const GROUPS: Record<string, string> = {
    Numbers: "numbers",
    Logic: "logic",
    Map: "map",
    Homematic: "homematic",
    Script: "script",
};

describe("FunctionMenu in the characteristic row", () => {
    const open = (inOut: string, conversion: string | undefined) => {
        const native = fixture("b-typical-bridge.v1.expected") as Record<string, any>;
        native.bridge.devices = [
            {
                configType: "customdevice",
                name: "Test",
                enabled: true,
                services: [
                    {
                        name: "S",
                        type: "Thermostat",
                        subType: "",
                        characteristics: [
                            {
                                name: "TargetHeatingCoolingState",
                                enabled: true,
                                inOutFunction: inOut,
                                inOutParameters: "x.y",
                                conversionFunction: conversion,
                            },
                        ],
                    },
                ],
            },
        ];
        if (conversion === undefined) {
            delete native.bridge.devices[0].services[0].characteristics[0].conversionFunction;
        }
        const { Host, handle } = makeHost(DeviceTree, "bridge.devices", native);
        render(<Host />);
        selectEntry("Test");
        mountCards();
        return handle;
    };
    const stored = (handle: ReturnType<typeof open>): Record<string, any> =>
        handle.current().bridge.devices[0].services[0].characteristics[0];

    it('shows the groups on level 1 and the entries in submenus, descriptions behind an "i"', () => {
        open("ioBroker.State", "scaleInt");
        const menu = openFunctionMenu(functionMenuByLabel(char("TargetHeatingCoolingState"), "Conversion"));
        // level 1: the groups (also the single-entry ones) plus the direct items none and passthrough
        for (const header of ["Numbers", "Logic", "Map", "Homematic", "Script"]) {
            const group = within(menu).getByTestId(`yahka-function-group-${GROUPS[header]}`);
            expect(group.textContent).toBe(header);
            expect(group.getAttribute("aria-haspopup")).toBe("menu");
        }
        const top = within(menu).getAllByRole("menuitemradio");
        expect(top.map(o => o.textContent?.replace(/\s+/g, " ").trim())).toEqual([
            expect.stringMatching(/^None/),
            expect.stringMatching(/^Pass through/),
        ]);
        expect(allFunctionEntries()).toHaveLength(CONVERSION_CATALOG.length);
        // the numbers submenu is open now (last group clicked is homematic): open numbers again
        fireEvent.click(within(menu).getByTestId("yahka-function-group-numbers"));
        const scale = screen.getAllByRole("menuitemradio").find(o => o.textContent?.includes("scaleInt"));
        expect(scale?.textContent).toContain("Scale (whole numbers)");
        expect(scale?.textContent).not.toContain("Maps a range");
        expect(scale?.getAttribute("aria-checked")).toBe("true");
        expect(scale?.getAttribute("aria-description")).toContain("Maps a range");
    });

    it("shows the in/out groups on level 1: ioBroker state and Homematic, with None and Constant direct", () => {
        open("ioBroker.State", "scaleInt");
        const menu = openFunctionMenu(functionMenuByLabel(char("TargetHeatingCoolingState"), "In-Out Data"));
        for (const [id, header] of [
            ["state", "ioBroker state"],
            ["homematic", "Homematic"],
        ]) {
            const group = within(menu).getByTestId(`yahka-function-group-${id}`);
            expect(group.textContent).toBe(header);
            expect(group.getAttribute("aria-haspopup")).toBe("menu");
        }
        expect(
            within(menu)
                .getAllByRole("menuitemradio")
                .map(o => o.textContent?.replace(/\s+/g, " ").trim()),
        ).toEqual([expect.stringMatching(/^None/), expect.stringMatching(/^Constant/)]);
        expect(allFunctionEntries()).toHaveLength(IN_OUT_CATALOG.length);
    });

    it('says "None" in the field when nothing is stored', () => {
        open("", undefined);
        for (const label of ["In-Out Data", "Conversion"]) {
            expect(functionMenuByLabel(char("TargetHeatingCoolingState"), label).textContent).toContain("None");
        }
    });

    it('shows the description in a tooltip when the "i" is clicked, without picking the row', () => {
        const handle = open("ioBroker.State", "scaleInt");
        openFunctionMenu(functionMenuByLabel(char("TargetHeatingCoolingState"), "Conversion"));
        fireEvent.click(screen.getByTestId("yahka-function-info-passthrough"));
        expect(screen.getByRole("tooltip").textContent).toBeTruthy();
        expect(handle.onChange).not.toHaveBeenCalled();
        expect(screen.getByRole("menu")).toBeTruthy();
    });

    it("shows no description tooltip when the menu opens, although the selected row is focused", () => {
        open("ioBroker.State", "passthrough");
        const menu = openFunctionMenu(functionMenuByLabel(char("TargetHeatingCoolingState"), "Conversion"));
        expect(screen.queryByRole("tooltip")).toBeNull();
        const selected = within(menu).getByRole("menuitemradio", { name: /^Pass through/ });
        act(() => selected.focus());
        fireEvent.focus(selected);
        expect(screen.queryByRole("tooltip")).toBeNull();
    });

    it('opens the description on hover of the "i" and closes it on mouse leave; a click pins it until a click elsewhere', () => {
        open("ioBroker.State", "passthrough");
        const button = functionMenuByLabel(char("TargetHeatingCoolingState"), "Conversion");
        openFunctionMenu(button);
        const info = screen.getByTestId("yahka-function-info-passthrough");
        vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
        try {
            // the tooltip leaves after its exit transition: advance the clock instead of waiting
            const gone = (): void => {
                act(() => {
                    vi.advanceTimersByTime(2000);
                });
                expect(screen.queryByRole("tooltip")).toBeNull();
            };
            fireEvent.mouseEnter(info);
            expect(screen.getByRole("tooltip")).toBeTruthy();
            fireEvent.mouseLeave(info);
            gone();
            fireEvent.click(info);
            expect(screen.getByRole("tooltip")).toBeTruthy();
            fireEvent.mouseDown(screen.getByRole("menu"));
            gone();
        } finally {
            vi.useRealTimers();
        }
    });

    it("keeps the submenu for a short grace period only while the pointer moves diagonally towards it", () => {
        open("ioBroker.State", "scaleInt");
        const menu = openFunctionMenu(functionMenuByLabel(char("TargetHeatingCoolingState"), "Conversion"));
        const numbers = within(menu).getByTestId("yahka-function-group-numbers");
        const logic = within(menu).getByTestId("yahka-function-group-logic");
        fireEvent.mouseEnter(numbers, { clientX: 100, clientY: 100 });
        const paper = screen.getByRole("menu", { name: "Numbers" }).parentElement as HTMLElement;
        paper.getBoundingClientRect = () =>
            ({ left: 200, right: 400, top: 80, bottom: 400, width: 200, height: 320 }) as DOMRect;
        fireEvent.mouseMove(numbers, { clientX: 100, clientY: 100 });
        vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
        try {
            // inside the triangle (towards the submenu): the submenu stays during the grace period
            fireEvent.mouseEnter(logic, { clientX: 150, clientY: 150 });
            expect(screen.getByRole("menuitemradio", { name: /^Round/ })).toBeTruthy();
            // reaching the submenu cancels the switch
            fireEvent.mouseEnter(paper);
            act(() => {
                vi.advanceTimersByTime(500);
            });
            expect(screen.getByRole("menuitemradio", { name: /^Round/ })).toBeTruthy();
            // lingering outside the submenu switches after the grace period
            fireEvent.mouseEnter(logic, { clientX: 150, clientY: 150 });
            act(() => {
                vi.advanceTimersByTime(HOVER_GRACE_MS + 10);
            });
            expect(screen.queryByRole("menuitemradio", { name: /^Round/ })).toBeNull();
            expect(screen.getByRole("menuitemradio", { name: /^Invert/ })).toBeTruthy();
        } finally {
            vi.useRealTimers();
        }
    });

    it("opens a submenu on hover, ArrowRight and Enter; ArrowLeft and Escape go back one level", () => {
        const handle = open("ioBroker.State", "scaleInt");
        const button = functionMenuByLabel(char("TargetHeatingCoolingState"), "Conversion");
        const menu = openFunctionMenu(button);
        const group = within(menu).getByTestId("yahka-function-group-numbers");
        expect(screen.queryByRole("menuitemradio", { name: /^Round/ })).toBeNull();
        fireEvent.mouseEnter(group);
        expect(screen.getByRole("menuitemradio", { name: /^Round/ })).toBeTruthy();
        // no opening delay; leaving to a direct item closes at once (the pointer does not move towards the submenu)
        fireEvent.mouseEnter(within(menu).getByRole("menuitemradio", { name: /^None/ }));
        expect(screen.queryByRole("menuitemradio", { name: /^Round/ })).toBeNull();
        fireEvent.mouseEnter(group);
        expect(screen.getByRole("menuitemradio", { name: /^Round/ })).toBeTruthy();
        // switching to another group is immediate too
        fireEvent.mouseEnter(within(menu).getByTestId("yahka-function-group-logic"));
        expect(screen.queryByRole("menuitemradio", { name: /^Round/ })).toBeNull();
        expect(screen.getByRole("menuitemradio", { name: /^Invert/ })).toBeTruthy();
        fireEvent.mouseEnter(group);
        for (const key of ["ArrowRight", "Enter"]) {
            group.focus();
            fireEvent.keyDown(group, { key });
            expect(screen.getByRole("menuitemradio", { name: /^Round/ })).toBeTruthy();
            expect(group.getAttribute("aria-expanded")).toBe("true");
            // focus moved into the submenu
            expect(document.activeElement?.closest('[role="menu"]')?.getAttribute("aria-label")).toBe("Numbers");
            fireEvent.keyDown(document.activeElement as HTMLElement, { key: "ArrowLeft" });
            expect(screen.queryByRole("menuitemradio", { name: /^Round/ })).toBeNull();
            expect(document.activeElement).toBe(group);
        }
        fireEvent.keyDown(group, { key: "ArrowRight" });
        fireEvent.keyDown(document.activeElement as HTMLElement, { key: "Escape" });
        expect(screen.queryByRole("menuitemradio", { name: /^Round/ })).toBeNull();
        expect(screen.getByRole("menu")).toBeTruthy();
        expect(handle.onChange).not.toHaveBeenCalled();
    });

    it("is keyboard operable, labelled and writes the unchanged id", () => {
        const handle = open("ioBroker.State", "scaleInt");
        const button = functionMenuByLabel(char("TargetHeatingCoolingState"), "Conversion");
        expect(button.getAttribute("aria-haspopup")).toBe("menu");
        fireEvent.keyDown(button, { key: "ArrowDown" });
        const menu = screen.getByRole("menu");
        expect(menu.getAttribute("aria-label")).toBe("Conversion");
        fireEvent.click(findFunctionEntry(/Round/));
        expect(stored(handle).conversionFunction).toBe("round");
        expect(stored(handle).inOutParameters).toBe("x.y");
    });

    it("keeps an unknown stored id visible and unchanged", () => {
        const handle = open("ioBroker.Future.Thing", "someNewConversion");
        const char1 = char("TargetHeatingCoolingState");
        const inOut = functionMenuByLabel(char1, "In-Out Data");
        const conversion = functionMenuByLabel(char1, "Conversion");
        expect(inOut.textContent).toContain("Unknown function");
        expect(inOut.textContent?.split("ioBroker.Future.Thing")).toHaveLength(2);
        expect(conversion.textContent).toContain("Unknown function");
        expect(conversion.textContent?.split("someNewConversion")).toHaveLength(2);
        expect(handle.onChange).not.toHaveBeenCalled();
        openFunctionMenu(conversion);
        const unknown = allFunctionEntries().find(o => o.textContent?.includes("someNewConversion"));
        expect(unknown).toBeTruthy();
        fireEvent.click(unknown as HTMLElement);
        expect(handle.onChange).not.toHaveBeenCalled();
        expect(stored(handle).conversionFunction).toBe("someNewConversion");
    });

    it("writes the full native object with only the function changed", () => {
        const handle = open("const", "passthrough");
        chooseFunction(functionMenuByLabel(char("TargetHeatingCoolingState"), "In-Out Data"), /Dimmer brightness/);
        const saved = handle.save().bridge.devices[0].services[0].characteristics[0];
        expect(saved).toMatchObject({
            name: "TargetHeatingCoolingState",
            inOutFunction: "ioBroker.homematic.Dimmer.Brightness",
            conversionFunction: "passthrough",
        });
    });
});

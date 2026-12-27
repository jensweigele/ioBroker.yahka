import { parseInputValue } from "../../lib/value";
import type React from "react";
import { useState } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
    buildCovering,
    buildDimmer,
    buildMap,
    buildMultiState,
    buildScale,
    buildScript,
    editMapRow,
    parseCovering,
    parseDimmer,
    parseMapRows,
    parseMultiState,
} from "../../lib/params";
import { ConversionScriptEditor } from "./ConversionScriptEditor";
import { ParameterEditor } from "./ParameterEditor";
import { fixture } from "../../../test/helpers";

afterEach(cleanup);

type Char = {
    name: string;
    inOutFunction?: string;
    inOutParameters?: unknown;
    conversionFunction?: string;
    conversionParameters?: unknown;
};
const chars = (fx: string): Char[] => {
    const native = fixture(fx);
    const devices = [...(native.bridge?.devices ?? []), ...(native.cameras ?? [])];
    return devices.flatMap(d => (d.services ?? []).flatMap(s => s.characteristics as Char[]));
};
const find = (fx: string, pick: (c: Char) => boolean): Char => {
    const c = chars(fx).find(pick);
    if (!c) {
        throw new Error("fixture characteristic not found");
    }
    return c;
};

describe("serialization equals the legacy shapes", () => {
    it("const / inverse: numeric text becomes a number, text stays a string, empty is undefined", () => {
        expect(parseInputValue("Wohnzimmer Licht")).toBe("Wohnzimmer Licht");
        expect(parseInputValue("1")).toBe(1);
        expect(parseInputValue("0.5")).toBe(0.5);
        expect(parseInputValue("-0.5")).toBe(-0.5);
        expect(parseInputValue("false")).toBe("false");
        expect(parseInputValue("")).toBeUndefined();
    });

    it("multiState: array of {readState, writeState}", () => {
        const stored = find(
            "b-typical-bridge.v1.expected",
            c => c.inOutFunction === "ioBroker.MultiState",
        ).inOutParameters;
        expect(buildMultiState(parseMultiState(stored))).toEqual(stored);
        expect(
            buildMultiState([
                { readState: "a", writeState: "b" },
                { readState: "c", writeState: "" },
            ]),
        ).toEqual([
            { readState: "a", writeState: "b" },
            { readState: "c", writeState: undefined },
        ]);
        expect(parseMultiState("a.b.c")).toEqual([{ readState: "a.b.c" }]);
        // rows without a readState are kept (the editor flags them, it never drops them)
        const incomplete = [{ writeState: "w" }, {}, { readState: "r" }];
        expect(parseMultiState(incomplete)).toEqual(incomplete);
        expect(JSON.parse(JSON.stringify(buildMultiState(parseMultiState(incomplete))))).toEqual(incomplete);
    });

    it("a dimmer editor that does not show the extended keys keeps them and unknown keys", () => {
        expect(
            buildDimmer(
                parseDimmer({ levelState: "x", restoreToPreviousLevel: true, defaultSwitchOnLevel: 80, futureKey: 1 }),
                { levelState: "y" },
                false,
            ),
        ).toEqual({ levelState: "y", restoreToPreviousLevel: true, defaultSwitchOnLevel: 80, futureKey: 1 });
    });

    it("Homematic WindowCovering: [level] or [level, working]", () => {
        const stored = find(
            "b-typical-bridge.v1.expected",
            c => c.inOutFunction === "ioBroker.homematic.WindowCovering.TargetPosition",
        ).inOutParameters as string[];
        const parsed = parseCovering(stored);
        expect(buildCovering(parsed.level, parsed.working)).toEqual(stored);
        expect(buildCovering("a.b", undefined)).toEqual(["a.b"]);
        expect(buildCovering("a.b", "")).toEqual(["a.b"]);
        expect(parseCovering("only.level")).toEqual({ level: "only.level" });
    });

    it("Homematic dimmer: On has the extended fields, Brightness only levelState", () => {
        const on = find(
            "b-typical-bridge.v1.expected",
            c => c.inOutFunction === "ioBroker.homematic.Dimmer.On",
        ).inOutParameters;
        const brightness = find(
            "b-typical-bridge.v1.expected",
            c => c.inOutFunction === "ioBroker.homematic.Dimmer.Brightness",
        ).inOutParameters;
        expect(buildDimmer(parseDimmer(on), {}, true)).toEqual(on);
        expect(buildDimmer(parseDimmer(brightness), {}, false)).toEqual(brightness);
        expect(buildDimmer(parseDimmer({ levelState: "x" }), { restoreToPreviousLevel: true }, true)).toEqual({
            levelState: "x",
            restoreToPreviousLevel: true,
            defaultSwitchOnLevel: undefined,
        });
    });

    it("scaleInt / scaleFloat: four bounds, numbers", () => {
        const stored = find("b-typical-bridge.v1.expected", c => c.conversionFunction === "scaleInt")
            .conversionParameters as Record<string, number>;
        expect(buildScale(stored, "homekit.max", "100")).toEqual(stored);
        expect(buildScale(stored, "iobroker.max", "255")).toEqual({ ...stored, "iobroker.max": 255 });
        expect(buildScale({}, "homekit.min", "")).toEqual({
            "homekit.min": undefined,
            "homekit.max": undefined,
            "iobroker.min": undefined,
            "iobroker.max": undefined,
        });
    });

    it("map: {mappings: [{left, right}]}; untouched rows are written back as loaded, edited rows as the legacy editor wrote them", () => {
        const stored = find("b-typical-bridge.v1.expected", c => c.conversionFunction === "map")
            .conversionParameters as { mappings: Array<{ left: unknown; right: unknown }> };
        const rows = parseMapRows(stored);
        expect(buildMap(rows)).toEqual(stored);
        const edited = rows.map(r => editMapRow(r, {}));
        // legacy: `left` of a simple value is a string, `right` a number when numeric
        expect(buildMap(edited)).toEqual({
            mappings: [
                { left: "true", right: 0 },
                { left: "false", right: 1 },
            ],
        });
        const object = editMapRow(rows[0], { isSimpleValue: false, leftText: '{"a":1}', rightText: "on" });
        expect(buildMap([object])).toEqual({ mappings: [{ left: { a: 1 }, right: "on" }] });
    });

    it("script: toHomeKit / toIOBroker code", () => {
        const stored = find("d-legacy-edge.v1.expected", c => c.conversionFunction === "script")
            .conversionParameters as Record<string, string>;
        expect(buildScript(stored, "toHomeKit", stored.toHomeKit)).toEqual(stored);
        expect(buildScript(stored, "toIOBroker", "return 1;")).toEqual({
            toHomeKit: stored.toHomeKit,
            toIOBroker: "return 1;",
        });
    });
});

describe("parameter editors (components)", () => {
    const mount = (functionName: string, value: unknown) => {
        const onChange = vi.fn();
        render(
            <ParameterEditor
                functionName={functionName}
                value={value}
                onChange={onChange}
            />,
        );
        return onChange;
    };
    const last = (fn: ReturnType<typeof vi.fn>): unknown => fn.mock.calls[fn.mock.calls.length - 1][0];

    it("shows nothing and never writes for functions without parameters", () => {
        for (const fn of ["passthrough", "hue", "level255", "round", "invert", ""]) {
            const { container } = render(
                <ParameterEditor
                    functionName={fn}
                    value="keep"
                    onChange={vi.fn()}
                />,
            );
            expect(container.textContent).toBe("");
            cleanup();
        }
    });

    it("const writes the legacy shape", () => {
        const onChange = mount("const", "1");
        fireEvent.change(screen.getByLabelText("Value"), { target: { value: "7" } });
        expect(last(onChange)).toBe(7);
    });

    it("scale editor writes all four bounds", () => {
        const stored = { "homekit.min": 0, "homekit.max": 100, "iobroker.min": 0, "iobroker.max": 254 };
        const onChange = mount("scaleInt", stored);
        fireEvent.change(screen.getByLabelText("ioBroker Maximum"), { target: { value: "255" } });
        expect(last(onChange)).toEqual({ ...stored, "iobroker.max": 255 });
    });

    it("only the body is editable; stored value unchanged", () => {
        const stored = { toHomeKit: 'return value === "an";', toIOBroker: "return 1;" };
        const onChange = mount("script", stored);
        expect(screen.getAllByText("function (value) {")).toHaveLength(2);
        expect(screen.getAllByRole("textbox")).toHaveLength(2);
        const area = screen.getByLabelText<HTMLTextAreaElement>("ioBroker → HomeKit");
        expect(area.value).toBe(stored.toHomeKit);
        fireEvent.change(area, { target: { value: "return 7;" } });
        expect(last(onChange)).toEqual({ ...stored, toHomeKit: "return 7;" });
    });

    it("Tab inserts two spaces and a syntax error shows a hint", () => {
        const onChange = mount("script", { toHomeKit: "ab", toIOBroker: "return (" });
        expect(screen.getByText(/^Syntax error: /).textContent).toMatch(/^Syntax error: /);
        const area = screen.getByLabelText<HTMLTextAreaElement>("ioBroker → HomeKit");
        area.setSelectionRange(1, 1);
        fireEvent.keyDown(area, { key: "Tab" });
        expect(last(onChange)).toEqual({ toHomeKit: "a  b", toIOBroker: "return (" });
    });

    it("the highlighted overlay always shows exactly the text of the textarea", () => {
        for (const body of [
            "",
            "return value * 2;",
            "return value === 'an' ? 1 : 0; // x",
            "return /re[/]/.test(value) ? a / b / c : `t${1}",
            "'unterminated\n/* open",
            "ü € \t\n\n",
        ]) {
            const { unmount } = render(
                <ConversionScriptEditor
                    value={{ toHomeKit: body, toIOBroker: "" }}
                    onChange={() => undefined}
                />,
            );
            const area = screen.getByLabelText<HTMLTextAreaElement>("ioBroker → HomeKit");
            const overlay = screen.getAllByTestId("yahka-code-highlight")[0];
            // the trailing newline keeps a final empty line the same height as in the textarea
            expect(overlay.textContent).toBe(`${area.value}\n`);
            unmount();
        }
    });

    it("the gutter numbers the fixed lines too", () => {
        mount("script", { toHomeKit: "ab", toIOBroker: "a\nb" });
        const gutters = screen.getAllByTestId("yahka-code-gutter").map(g => g.textContent);
        expect(gutters).toEqual(["2", "2\n3"]);
    });

    it("each direction heading has an info tip that says what the script receives and returns", async () => {
        render(
            <ConversionScriptEditor
                value={{ toHomeKit: "return value", toIOBroker: "return value" }}
                onChange={() => undefined}
            />,
        );
        const toHk = screen.getByTestId("yahka-tip-script-toHomeKit");
        const toIo = screen.getByTestId("yahka-tip-script-toIOBroker");
        expect(toHk.getAttribute("aria-label")).toContain("ioBroker → HomeKit");
        expect(toIo.getAttribute("aria-label")).toContain("HomeKit → ioBroker");
        fireEvent.mouseOver(toHk);
        expect((await screen.findByRole("tooltip")).textContent).toContain("Runs whenever HomeKit needs the value");
    });

    it("typing keeps whitespace and an empty body while the stored value is as before", () => {
        let latest: unknown;
        function Host(): React.JSX.Element {
            const [stored, setStored] = useState<unknown>({ toHomeKit: "", toIOBroker: "x" });
            latest = stored;
            return (
                <ConversionScriptEditor
                    value={stored}
                    onChange={setStored}
                />
            );
        }
        render(<Host />);
        const area = screen.getByLabelText<HTMLTextAreaElement>("ioBroker → HomeKit");
        fireEvent.keyDown(area, { key: "Tab" });
        expect(area.value).toBe("  ");
        let text = "";
        for (const ch of "1 + value") {
            text += ch;
            fireEvent.change(area, { target: { value: text } });
        }
        expect(area.value).toBe("1 + value");
        expect(latest).toEqual({ toHomeKit: "1 + value", toIOBroker: "x" });
        fireEvent.change(area, { target: { value: "1 " } });
        expect(area.value).toBe("1 ");
        expect(latest).toEqual({ toHomeKit: 1, toIOBroker: "x" });
    });

    it("dimmer On writes levelState, restoreToPreviousLevel and defaultSwitchOnLevel", () => {
        const onChange = mount("ioBroker.homematic.Dimmer.On", {
            levelState: "hm.LEVEL",
            restoreToPreviousLevel: true,
            defaultSwitchOnLevel: 100,
        });
        fireEvent.change(screen.getByLabelText("Default level on switch on"), { target: { value: "50" } });
        expect(last(onChange)).toEqual({
            levelState: "hm.LEVEL",
            restoreToPreviousLevel: true,
            defaultSwitchOnLevel: 50,
        });
    });

    it("dimmer Brightness has only the level field", () => {
        mount("ioBroker.homematic.Dimmer.Brightness", { levelState: "hm.LEVEL" });
        expect(screen.queryByLabelText("Default level on switch on")).toBeNull();
    });

    it("window covering writes [level] and [level, working]", () => {
        const onChange = mount("ioBroker.homematic.WindowCovering.TargetPosition", ["a.LEVEL", "a.WORKING"]);
        fireEvent.change(screen.getByLabelText("Working Datapoint"), { target: { value: "" } });
        expect(last(onChange)).toEqual(["a.LEVEL"]);
    });

    it("single state editors (State, Defered, OnlyACK) share one text editor", () => {
        for (const fn of ["ioBroker.State", "ioBroker.State.Defered", "ioBroker.State.OnlyACK"]) {
            const onChange = mount(fn, "a.b");
            fireEvent.change(screen.getByLabelText("State"), { target: { value: "c.d" } });
            expect(last(onChange)).toBe("c.d");
            cleanup();
        }
    });

    it("multi state adds, edits and removes rows", () => {
        const onChange = mount("ioBroker.MultiState", [{ readState: "a" }]);
        fireEvent.change(screen.getByLabelText("Write"), { target: { value: "w" } });
        expect(last(onChange)).toEqual([{ readState: "a", writeState: "w" }]);
        fireEvent.click(screen.getByText("Add new state"));
        expect(last(onChange)).toEqual([{ readState: "a" }, { readState: undefined, writeState: undefined }]);
        fireEvent.click(screen.getByLabelText("Delete"));
        expect(last(onChange)).toEqual([]);
    });

    it("map editor: edit one row, the untouched row stays exactly as loaded", () => {
        const stored = {
            mappings: [
                { left: true, right: 0 },
                { left: false, right: 1 },
            ],
        };
        const onChange = mount("map", stored);
        fireEvent.change(screen.getAllByLabelText("HomeKit Value")[1], { target: { value: "5" } });
        expect(last(onChange)).toEqual({
            mappings: [
                { left: true, right: 0 },
                { left: "false", right: 5 },
            ],
        });
        fireEvent.click(screen.getByText("Add new mapping"));
        expect((last(onChange) as { mappings: unknown[] }).mappings).toHaveLength(3);
    });
});

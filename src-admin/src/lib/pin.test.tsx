// The PIN field key by key: a dash appears only when a digit follows it, deleting is the exact reverse of typing and
// the caret stays with the digit it was at. Text and caret are written as one string with `|` for the caret and
// `[...]` for a selection.
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { formatPinInput } from "./pin";
import { makeAdmin } from "../../test/adminHost";
import { selectEntry } from "../../test/harness";
import { fixture } from "../../test/helpers";

afterEach(cleanup);

interface IState {
    value: string;
    start: number;
    end: number;
}

const parse = (text: string): IState => {
    if (text.includes("[")) {
        return { value: text.replace(/[[\]]/g, ""), start: text.indexOf("["), end: text.indexOf("]") - 1 };
    }
    const caret = text.indexOf("|");
    return { value: text.replace("|", ""), start: caret, end: caret };
};
const show = ({ value, caret }: { value: string; caret: number }): string =>
    `${value.slice(0, caret)}|${value.slice(caret)}`;

/** What the browser does with a key: the raw text, the caret and whether it was the Delete key. */
function edit(state: IState, key: string): { next: string; caret: number; forward: boolean } {
    let { start, end } = state;
    let insert = "";
    if (key === "Backspace") {
        start = start === end ? Math.max(0, start - 1) : start;
    } else if (key === "Delete") {
        end = start === end ? Math.min(state.value.length, end + 1) : end;
    } else {
        insert = key;
    }
    return {
        next: state.value.slice(0, start) + insert + state.value.slice(end),
        caret: start + insert.length,
        forward: key === "Delete",
    };
}

/** `before` plus one key (or a pasted text): the field afterwards. */
const press = (before: string, key: string): string => {
    const state = parse(before);
    const { next, caret, forward } = edit(state, key);
    return show(formatPinInput(next, state.value, caret, forward));
};
const sequence = (start: string, keys: string[]): string[] =>
    keys.reduce<string[]>((all, key) => [...all, press(all[all.length - 1] ?? start, key)], []);

const TYPED = ["1|", "12|", "123|", "123-4|", "123-45|", "123-45-6|", "123-45-67|", "123-45-678|"];

describe("dashes only when a digit follows", () => {
    it("typing 8 digits, then deleting them one by one is the exact reverse", () => {
        expect(sequence("|", [..."12345678"])).toEqual(TYPED);
        expect(sequence(TYPED[7], Array<string>(8).fill("Backspace"))).toEqual([...TYPED.slice(0, 7).reverse(), "|"]);
    });

    it.each([
        // around a dash: the neighbouring digit goes, not only the dash
        ["123-|45-6", "Backspace", "12|4-56"],
        ["123|-45-6", "Delete", "123|-56"],
        // editing in the middle
        ["12|3-45", "9", "129|-34-5"],
        ["1|23-45", "Backspace", "|234-5"],
        ["[123-45-678]", "9", "9|"],
        // a dash typed by hand
        ["123|", "-", "123|"],
        // pasting
        ["|", "12345678", "123-45-678|"],
        ["|", "123-45-678", "123-45-678|"],
        // no digit
        ["12|", "a", "12|"],
        // full
        ["123-45-678|", "9", "123-45-678|"],
    ])("%s + %j → %s", (before, key, after) => {
        expect(press(before, key)).toBe(after);
    });
});

const field = (): HTMLInputElement => screen.getByTestId<HTMLInputElement>(/^yahka-(bridge-)?pincode$/);

/** One key in the real field. */
function keyInField(key: string): void {
    const input = field();
    const { next, caret } = edit({ value: input.value, start: input.selectionStart!, end: input.selectionEnd! }, key);
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, next);
    input.setSelectionRange(caret, caret);
    fireEvent.input(input, {
        inputType:
            key === "Backspace" ? "deleteContentBackward" : key === "Delete" ? "deleteContentForward" : "insertText",
    });
}
const shown = (): string => show({ value: field().value, caret: field().selectionStart! });

const typical = (): Record<string, any> => fixture("b-typical-bridge.v1.expected") as Record<string, any>;
const camera = (): Record<string, any> => fixture("c-camera.v1.expected") as Record<string, any>;

describe.each([
    [
        "bridge",
        () => makeAdmin("BridgePincode", "bridge.pincode", typical()),
        undefined,
        (n: Record<string, any>) => n.bridge.pincode,
    ],
    [
        "own device",
        () => makeAdmin("DeviceTree", "bridge.devices", typical()),
        "Garagentor",
        (n: Record<string, any>) => n.bridge.devices[4].pincode,
    ],
    [
        "camera",
        () => makeAdmin("CameraList", "cameras", camera()),
        "Haustür Kamera",
        (n: Record<string, any>) => n.cameras[0].pincode,
    ],
])("the PIN field of the %s", (_label, make, entry, stored) => {
    it("type, delete everything, edit in the middle", () => {
        const made = make();
        render(<made.Admin />);
        if (entry) {
            selectEntry(entry);
        }
        expect(made.admin.onChange).not.toHaveBeenCalled();
        act(() => field().focus());
        field().setSelectionRange(0, field().value.length);
        const typed: string[] = [];
        for (const key of "12345678") {
            keyInField(key);
            typed.push(shown());
        }
        expect(typed).toEqual(TYPED);
        for (const expected of [...TYPED.slice(0, 7).reverse(), "|"]) {
            keyInField("Backspace");
            expect(shown()).toBe(expected);
        }
        for (const key of "123456") {
            keyInField(key);
        }
        field().setSelectionRange(4, 4);
        keyInField("Backspace");
        expect(shown()).toBe("12|4-56");
        keyInField("-");
        expect(shown()).toBe("12|4-56");
        keyInField("3");
        expect(shown()).toBe("123|-45-6");
        expect(stored(made.admin.current())).toBe("123-45-6");
    });
});

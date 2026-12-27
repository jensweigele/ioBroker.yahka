import type React from "react";
import { useState } from "react";
import { act, fireEvent, screen, within } from "@testing-library/react";
import { expect, vi } from "vitest";
import type { CustomItemProps } from "../src/types";

export interface IHostHandle {
    onChange: ReturnType<typeof vi.fn>;
    onError: ReturnType<typeof vi.fn>;

    /** the data the host currently holds (what the next render gets as `data`) */
    current: () => Record<string, any>;

    /** the native as stored in the database before the session */
    stored: Record<string, any>;

    /** what a click on Save would store */
    save: () => Record<string, any>;
}

/**
 * A stateful host like the page: it owns `data`, hands it down and REPLACES it with every onChange payload verbatim
 * (no merge).
 * One host can render several components (`Component` may render a fragment of tabs) on the same data.
 */
export function makeHost(
    Component: (props: CustomItemProps) => React.JSX.Element | null,
    attr: string,
    initial: Record<string, any>,
    options: { extra?: Partial<CustomItemProps> } = {},
): { Host: () => React.JSX.Element; handle: IHostHandle } {
    const onChange = vi.fn();
    const onError = vi.fn();
    let latest = initial;
    const stored = JSON.parse(JSON.stringify(initial)) as Record<string, any>;
    const handle: IHostHandle = {
        onChange,
        onError,
        current: () => latest,
        stored,
        save: () => structuredClone(latest),
    };
    function Host(): React.JSX.Element {
        const [data, setData] = useState(initial);
        latest = data;
        return (
            <Component
                data={data}
                attr={attr}
                onChange={payload => {
                    // the payload replaces the data: it must be the full native, never a dotted patch
                    expect(payload.bridge !== null && typeof payload.bridge === "object").toBe(true);
                    expect(Array.isArray(payload.cameras)).toBe(true);
                    expect(payload).toHaveProperty("configVersion");
                    expect(Object.keys(payload).filter(key => key.includes("."))).toEqual([]);
                    onChange(payload);
                    latest = payload;
                    setData(latest);
                }}
                onError={onError}
                {...options.extra}
            />
        );
    }
    return { Host, handle };
}

export const entry = (name: string): HTMLElement => {
    const found = screen.getAllByTestId("yahka-entry").find(el => el.textContent?.includes(name));
    if (!found) {
        throw new Error(`no tree entry ${name}`);
    }
    return found;
};

/** The toolbar "New device"/"New camera" button, then Create in the modal (the empty path, default name and folder). */
export function addViaDialog(scope: HTMLElement | Document = document.body): void {
    fireEvent.click(within(scope as HTMLElement).getByTestId("yahka-add"));
    fireEvent.click(screen.getByTestId("yahka-newdevice-create"));
}

export const selectEntry = (name: string): void => {
    fireEvent.click(within(entry(name)).getAllByRole("button")[0]);
};

/** Opens a MUI select (combobox) and clicks an option. */
export function choose(combobox: HTMLElement, optionName: string | RegExp): void {
    fireEvent.mouseDown(combobox);
    const listbox = screen.getByRole("listbox");
    fireEvent.click(within(listbox).getByRole("option", { name: optionName }));
}

export const flush = async (): Promise<void> => {
    await act(async () => {
        await Promise.resolve();
    });
};

/** The combobox of a MUI select by its label text; works inside collapsed (hidden) accordions. */
export function comboByLabel(root: HTMLElement | Document, text: string): HTMLElement {
    for (const combo of Array.from(root.querySelectorAll<HTMLElement>('[role="combobox"]'))) {
        const ids = (combo.getAttribute("aria-labelledby") ?? "").split(" ").filter(Boolean);
        if (ids.some(id => document.getElementById(id)?.textContent?.trim() === text)) {
            return combo;
        }
    }
    throw new Error(`no combobox labelled "${text}"`);
}

/** The trigger (combobox with aria-haspopup="menu") of a function menu (FunctionMenu) by its label; works in collapsed accordions. */
export function functionMenuByLabel(root: HTMLElement | Document, text: string): HTMLElement {
    for (const button of Array.from(root.querySelectorAll<HTMLElement>('[role="combobox"][aria-haspopup="menu"]'))) {
        const first = (button.getAttribute("aria-labelledby") ?? "").split(" ")[0];
        if (document.getElementById(first)?.textContent?.trim() === text) {
            return button;
        }
    }
    throw new Error(`no function menu labelled "${text}"`);
}

/** Opens a function menu like a user (mouse down on the field). */
export function openFunctionMenu(button: HTMLElement): HTMLElement {
    fireEvent.mouseDown(button);
    return screen.getByRole("menu");
}

/** Every selectable entry of the open function menu, level 1 and all group submenus. */
export function allFunctionEntries(): HTMLElement[] {
    const all = new Set<HTMLElement>(screen.queryAllByRole("menuitemradio"));
    for (const group of Array.from(document.querySelectorAll<HTMLElement>('[role="menuitem"][aria-haspopup="menu"]'))) {
        fireEvent.click(group);
        screen.queryAllByRole("menuitemradio").forEach(e => all.add(e));
    }
    return [...all];
}

/** Finds a menu entry on level 1 or inside one of the group submenus (opening them by click). */
export function findFunctionEntry(optionName: string | RegExp): HTMLElement {
    const find = (): HTMLElement | undefined => screen.queryAllByRole("menuitemradio", { name: optionName })[0];
    const direct = find();
    if (direct) {
        return direct;
    }
    for (const group of Array.from(document.querySelectorAll<HTMLElement>('[role="menuitem"][aria-haspopup="menu"]'))) {
        fireEvent.click(group);
        const inGroup = find();
        if (inGroup) {
            return inGroup;
        }
    }
    throw new Error(`no function menu entry ${String(optionName)}`);
}

/** Opens a function menu and clicks an entry (opening its group submenu first when needed). */
export function chooseFunction(button: HTMLElement, optionName: string | RegExp): void {
    fireEvent.mouseDown(button);
    screen.getByRole("menu");
    fireEvent.click(findFunctionEntry(optionName));
}

/** Picks an entry of the custom characteristic picker (an autocomplete) by typing and clicking the option. */
export function chooseCustomCharacteristic(root: HTMLElement, optionName: string | RegExp): void {
    const input = within(root).getByLabelText("Custom Characteristic");
    fireEvent.mouseDown(input);
    fireEvent.click(within(screen.getByRole("listbox")).getByRole("option", { name: optionName }));
}

/**
 * Draws the content of every service panel and characteristic row, which only happens once a card is opened: opens
 * each closed card and closes it again, so that the cards are closed with their content in place.
 */
export function mountCards(): void {
    for (const selector of ['[data-testid="yahka-service"]', '.MuiAccordion-root[data-testid^="yahka-char-"]']) {
        for (const card of Array.from(document.querySelectorAll<HTMLElement>(selector))) {
            const header = card.querySelector<HTMLElement>("[aria-expanded]")!;
            if (header.getAttribute("aria-expanded") === "false") {
                fireEvent.click(header);
                fireEvent.click(header);
            }
        }
    }
}

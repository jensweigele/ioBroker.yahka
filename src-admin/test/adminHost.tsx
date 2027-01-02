// A host like the settings page for one part of it: it owns `data`, keeps the loaded config as `originalData` and
// hands out stable callbacks. A test can also change the host from outside.
import type React from "react";
import { useState } from "react";
import { act, fireEvent } from "@testing-library/react";
import { vi } from "vitest";
import { I18n } from "@iobroker/gui-components";
import { BridgePincode } from "../src/components/BridgeFields";
import CameraList from "../src/components/CameraList";
import DeviceTree from "../src/components/DeviceTree";
import MigrationGate from "../src/components/MigrationGate";
import type { CustomItemProps } from "../src/types";

// as on the page: a new language draws the part again
const COMPONENTS = {
    BridgePincode,
    CameraList,
    DeviceTree,
    MigrationGate,
};

type Node = Record<string, any>;

export interface IHost {
    onChange: ReturnType<typeof vi.fn>;
    onError: ReturnType<typeof vi.fn>;

    /** the data the host holds */
    current: () => Node;

    /** a change from outside (import, save, ...): new values of the host state */
    set: (next: { data?: Node; original?: Node; extra?: Record<string, unknown> }) => void;
}

export function makeAdmin(
    name: keyof typeof COMPONENTS,
    attr: string,
    initial: Node,
    options: {
        extra?: Record<string, unknown>;
    } = {},
): { Admin: () => React.JSX.Element; admin: IHost } {
    const Component = COMPONENTS[name] as unknown as (props: CustomItemProps) => React.JSX.Element;
    let latest = initial;
    let setState: React.Dispatch<React.SetStateAction<IState>>;
    interface IState {
        data: Node;
        original: Node;
        extra: Record<string, unknown>;
    }
    const onChange = vi.fn();
    const onError = vi.fn();
    const write = (payload: Node): void => {
        onChange(payload);
        latest = payload;
        const data = latest;
        setState(previous => ({ ...previous, data }));
    };
    const report = (errorAttr: string, error?: string): void => {
        onError(errorAttr, error);
    };
    const admin: IHost = {
        onChange,
        onError,
        current: () => latest,
        set: next =>
            act(() =>
                setState(previous => ({
                    data: next.data ?? previous.data,
                    original: next.original ?? previous.original,
                    extra: { ...previous.extra, ...next.extra },
                })),
            ),
    };
    function Admin(): React.JSX.Element {
        const [state, set] = useState<IState>(() => ({
            data: initial,
            original: structuredClone(initial),
            extra: options.extra ?? {},
        }));
        setState = set;
        latest = state.data;
        return (
            <Component
                key={I18n.getLanguage()}
                data={state.data}
                originalData={state.original}
                attr={attr}
                instance={0}
                onChange={write}
                onError={report}
                {...state.extra}
            />
        );
    }
    return { Admin, admin };
}

const setNativeValue = (element: HTMLInputElement | HTMLTextAreaElement, value: string): void => {
    // past React's value tracker, like a real keystroke
    const prototype = element instanceof HTMLTextAreaElement ? HTMLTextAreaElement : HTMLInputElement;
    Object.getOwnPropertyDescriptor(prototype.prototype, "value")!.set!.call(element, value);
};

/** One keystroke at `position`: the text and the caret change, then the input event. */
export function typeAt(element: HTMLInputElement | HTMLTextAreaElement, position: number, text: string): void {
    // the focus renders the label and underline: done before the keystroke, as in a browser
    act(() => element.focus());
    const value = element.value;
    setNativeValue(element, value.slice(0, position) + text + value.slice(position));
    element.setSelectionRange(position + text.length, position + text.length);
    fireEvent.input(element);
}

/** Every value that is assigned to the input from now on (what React writes into the DOM). */
export function recordWrites(element: HTMLInputElement | HTMLTextAreaElement): string[] {
    const writes: string[] = [];
    const prototype = element instanceof HTMLTextAreaElement ? HTMLTextAreaElement : HTMLInputElement;
    const native = Object.getOwnPropertyDescriptor(prototype.prototype, "value")!;
    const tracked = Object.getOwnPropertyDescriptor(element, "value") ?? native;
    Object.defineProperty(element, "value", {
        configurable: true,
        get: () => tracked.get!.call(element) as string,
        set: (next: string) => {
            writes.push(String(next));
            tracked.set!.call(element, next);
        },
    });
    return writes;
}

import type React from "react";
import { useLayoutEffect, useRef } from "react";
import { formatPinInput } from "../lib/pin";
import { toInputString } from "../lib/value";
import { TextInput, type TextInputProps } from "./TextInput";

type PinFieldProps = Pick<
    TextInputProps,
    "label" | "value" | "error" | "helperText" | "disabled" | "testId" | "field" | "tip"
> & { onChange: (value: string) => void };

/** Input for a PIN that adds the dashes while the user types. A stored PIN is shown unchanged until it is edited. */
export function PinField(props: PinFieldProps): React.JSX.Element {
    const input = useRef<HTMLInputElement | null>(null);
    // the caret to restore once the input shows `value`
    const pending = useRef<{ value: string; caret: number } | undefined>(undefined);
    const text = toInputString(props.value);

    // put the caret where the edit happened (the controlled value would otherwise jump it to the end)
    useLayoutEffect(() => {
        const wanted = pending.current;
        if (!wanted || !input.current || input.current.value !== wanted.value) {
            return;
        }
        pending.current = undefined;
        if (document.activeElement === input.current) {
            input.current.setSelectionRange(wanted.caret, wanted.caret);
        }
    });

    return (
        <TextInput
            {...props}
            onChange={(typed, event) => {
                const result = formatPinInput(
                    typed,
                    text,
                    event.target.selectionStart ?? typed.length,
                    (event.nativeEvent as InputEvent).inputType === "deleteContentForward",
                );
                pending.current = { value: result.value, caret: result.caret };
                props.onChange(result.value);
            }}
            inputRef={input}
            inputProps={{ inputMode: "numeric", autoComplete: "off" }}
        />
    );
}

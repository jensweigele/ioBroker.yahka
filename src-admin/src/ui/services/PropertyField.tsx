// The text field of one property: keeps what is typed, writes it at once (JSON values when the field is left).
import type React from "react";
import { useEffect, useRef, useState } from "react";
import { InputAdornment, TextField } from "@mui/material";
import { toInputString } from "../../lib/value";

export function PropertyField(props: {
    label: string;
    defaultValue: unknown;
    initialValue: unknown;
    isObject: boolean;
    onCommit: (text: string) => boolean;

    /** unit shown behind the number (min/max/step) */
    unit?: string;
}): React.JSX.Element {
    const { label, defaultValue, initialValue, isObject, onCommit, unit } = props;
    const incoming = toInputString(initialValue);
    const [text, setText] = useState(incoming);
    const focused = useRef(false);
    const lastIncoming = useRef(incoming);

    useEffect(() => {
        if (lastIncoming.current !== incoming) {
            lastIncoming.current = incoming;
            if (!focused.current) {
                setText(incoming);
            }
        }
    }, [incoming]);

    return (
        <TextField
            label={label}
            value={text}
            placeholder={toInputString(defaultValue)}
            onFocus={() => {
                focused.current = true;
            }}
            onBlur={() => {
                focused.current = false;
                if (isObject && text !== incoming && !onCommit(text)) {
                    setText(incoming);
                }
            }}
            onChange={event => {
                setText(event.target.value);
                if (!isObject) {
                    onCommit(event.target.value);
                }
            }}
            fullWidth
            variant="standard"
            slotProps={
                unit
                    ? {
                          // an empty field would show its label over the unit
                          inputLabel: { shrink: true },
                          input: { endAdornment: <InputAdornment position="end">{unit}</InputAdornment> },
                      }
                    : undefined
            }
        />
    );
}

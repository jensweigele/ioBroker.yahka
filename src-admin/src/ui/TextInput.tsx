import type React from "react";
import { TextField, type StandardTextFieldProps } from "@mui/material";
import { toInputString } from "../lib/value";
import { WithTip, type FieldTipId } from "./help/FieldTip";
import { fieldAttr } from "./show";

export interface TextInputProps extends Omit<
    StandardTextFieldProps,
    "label" | "value" | "onChange" | "variant" | "slotProps"
> {
    label: string;
    value: unknown;

    /** not needed for a `readOnly` field */
    onChange?: (value: string, event: React.ChangeEvent<HTMLInputElement>) => void;

    /** the info tip next to the field (hints live here, `helperText` is for errors and the entered value) */
    tip?: FieldTipId;

    /** shown and selectable, but not editable (unlike `disabled`, the text can be copied) */
    readOnly?: boolean;

    /** a button at the end of the input */
    endAdornment?: React.ReactNode;
    testId?: string;

    /** anchor id for validation "Show" (`data-yahka-field`) */
    field?: string;
    inputProps?: React.InputHTMLAttributes<HTMLInputElement>;
}

/** The standard text field of the page. Set `tip` to show an info icon next to it. */
export function TextInput(props: TextInputProps): React.JSX.Element {
    const { value, onChange, tip, readOnly, endAdornment, testId, field, inputProps, ...rest } = props;
    return (
        <WithTip
            tip={tip}
            label={props.label}
        >
            <TextField
                {...rest}
                variant="standard"
                fullWidth
                value={toInputString(value)}
                onChange={
                    onChange
                        ? event => onChange(event.target.value, event as React.ChangeEvent<HTMLInputElement>)
                        : undefined
                }
                slotProps={{
                    htmlInput: { ...inputProps, "data-testid": testId, ...(field ? fieldAttr(field) : {}) },
                    input: { readOnly, endAdornment },
                    // a placeholder is only visible while the label is out of its way
                    inputLabel: props.placeholder ? { shrink: true } : undefined,
                }}
            />
        </WithTip>
    );
}

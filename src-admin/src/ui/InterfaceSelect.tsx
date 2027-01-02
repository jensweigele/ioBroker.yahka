import type React from "react";
import { MenuItem, TextField } from "@mui/material";
import { t } from "../i18n";
import { WithTip } from "./help/FieldTip";
import { useUi } from "./UiContext";

/** Lets the user choose a network interface of the host. Empty means all. */
export function InterfaceSelect(props: {
    value: unknown;
    onChange: (value: string) => void;
    disabled?: boolean;
}): React.JSX.Element {
    const { ipAddresses } = useUi();
    const current = typeof props.value === "string" ? props.value : "";
    const options = ipAddresses.map(entry => ({ value: entry.address, label: entry.name || entry.address }));
    if (current !== "" && !options.some(option => option.value === current)) {
        options.push({ value: current, label: current });
    }
    return (
        <WithTip
            tip="interface"
            label={t("Interface")}
        >
            <TextField
                select
                variant="standard"
                label={t("Interface")}
                value={current}
                disabled={props.disabled}
                onChange={event => props.onChange(event.target.value)}
                fullWidth
                slotProps={{ select: { displayEmpty: true }, inputLabel: { shrink: true } }}
            >
                <MenuItem value="">
                    <em>{t("all interfaces")}</em>
                </MenuItem>
                {options.map(option => (
                    <MenuItem
                        key={option.value}
                        value={option.value}
                    >
                        {option.label}
                    </MenuItem>
                ))}
            </TextField>
        </WithTip>
    );
}

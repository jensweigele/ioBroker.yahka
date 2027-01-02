// The plain fields of the Bridge tab. Everything but the read-only ones is disabled until the config is migrated.
import type React from "react";
import { Box, Checkbox, FormControlLabel, FormHelperText, IconButton, InputAdornment, TextField } from "@mui/material";
import { I18n } from "@iobroker/gui-components";
import { CURRENT_CONFIG_VERSION, getConfigVersion } from "@yahka/shared-config";
import { writeAttr } from "../lib/native";
import type { CustomItemProps } from "../types";
import { ClearIcon } from "../ui/icons";
import { ItemBox } from "../ui/ItemBox";

interface FieldProps {
    item: CustomItemProps;
    name: string;
    label: string;
    help?: string;
    tooltip?: string;
    placeholder?: string;
    readOnly?: boolean;
    error?: string;
    number?: boolean;
}

/** Reads and writes one setting of the bridge. `off` locks the field until the config is migrated. */
export function useField(
    item: CustomItemProps,
    name: string,
): { value: unknown; write: (v: unknown) => void; off: boolean } {
    return {
        value: item.data?.bridge?.[name],
        write: value => item.onChange(writeAttr(item.data, `bridge.${name}`, value)),
        off: getConfigVersion(item.data) !== CURRENT_CONFIG_VERSION,
    };
}

export function TextItem(props: FieldProps): React.JSX.Element {
    const { item, name, label, help, tooltip, placeholder, readOnly, error, number } = props;
    const { value, write, off } = useField(item, name);
    const text = typeof value === "string" || typeof value === "number" ? String(value) : "";
    const clear =
        text !== "" && !readOnly && !off && !number ? (
            <InputAdornment position="end">
                <IconButton
                    size="small"
                    tabIndex={-1}
                    onClick={() => write("")}
                >
                    <ClearIcon />
                </IconButton>
            </InputAdornment>
        ) : undefined;
    return (
        <ItemBox>
            <TextField
                variant="standard"
                fullWidth
                title={tooltip && I18n.t(tooltip)}
                label={I18n.t(label)}
                value={text}
                type={number ? "number" : "text"}
                placeholder={placeholder && I18n.t(placeholder)}
                error={error !== undefined}
                helperText={error ?? (help && I18n.t(help))}
                disabled={off && !readOnly}
                onChange={event => {
                    const next = event.target.value;
                    write(number && next !== "" ? Number(next) : next);
                }}
                slotProps={{
                    htmlInput: { readOnly, "data-testid": `yahka-bridge-${name}` },
                    input: { endAdornment: clear },
                }}
            />
        </ItemBox>
    );
}

export function CheckItem(props: FieldProps): React.JSX.Element {
    const { value, write, off } = useField(props.item, props.name);
    return (
        <ItemBox>
            <FormControlLabel
                title={props.tooltip && I18n.t(props.tooltip)}
                control={<Checkbox />}
                checked={!!value}
                disabled={off}
                onChange={(_event, checked) => write(checked)}
                label={I18n.t(props.label)}
            />
            {props.help ? <FormHelperText>{I18n.t(props.help)}</FormHelperText> : null}
        </ItemBox>
    );
}

export function Header(props: { text: string }): React.JSX.Element {
    return (
        <Box
            component="h4"
            sx={{
                width: "100%",
                m: 0,
                mt: 2,
                mb: 1,
                p: 0.5,
                borderRadius: "3px",
                bgcolor: "primary.main",
                color: "primary.contrastText",
            }}
        >
            {I18n.t(props.text)}
        </Box>
    );
}

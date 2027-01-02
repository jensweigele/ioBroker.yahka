// Dedicated editors for characteristic properties. They store EXACTLY the shapes the generic
// text field stored before: `format` a string, `perms` an array of strings, `validValues` an array (of numbers),
// everything else the parsed text. Stored values the editor does not know (unknown permissions, non-numeric valid
// values) are shown and preserved; an empty selection removes the property (the HAP default applies again).
import type React from "react";
import { useState } from "react";
import {
    Box,
    Button,
    Checkbox,
    Chip,
    FormControl,
    FormHelperText,
    FormLabel,
    MenuItem,
    TextField,
} from "@mui/material";
import { t } from "../../i18n";
import { toInputString } from "../../lib/value";
import { formatDescription, HAP_FORMATS, HAP_PERMS, permissionDescription, validValueLabel } from "../help/HapInfo";

const isStringArray = (value: unknown): value is string[] =>
    Array.isArray(value) && value.every(entry => typeof entry === "string");

/** True when the special editor can show the stored value; otherwise a plain text field is used. */
export function dedicatedEditorFits(property: string, stored: unknown, defaultValue: unknown): boolean {
    const effective = stored === undefined ? defaultValue : stored;
    switch (property) {
        case "format":
            return typeof effective === "string" || effective === undefined;
        case "perms":
            return isStringArray(effective) || effective === undefined;
        case "validValues":
            return Array.isArray(effective) || effective === undefined;
        default:
            return false;
    }
}

export interface PropertyEditorProps {
    label: string;
    stored: unknown;
    defaultValue: unknown;

    /** `undefined` removes the property */
    onCommit: (value: unknown) => void;
    testKey: string;

    /** names of numeric values (valid values editor) */
    valueNames?: Record<string, string>;
}

export function FormatEditor(props: PropertyEditorProps): React.JSX.Element {
    const { label, stored, defaultValue, onCommit, testKey } = props;
    const effective = typeof stored === "string" ? stored : typeof defaultValue === "string" ? defaultValue : "";
    const known = (HAP_FORMATS as readonly string[]).includes(effective);
    return (
        <TextField
            select
            variant="standard"
            fullWidth
            label={label}
            value={effective}
            helperText={stored === undefined ? t("yahka.help.defaultShown") : undefined}
            onChange={event => onCommit(event.target.value === "" ? undefined : event.target.value)}
            slotProps={{ htmlInput: { "data-testid": `yahka-prop-format-${testKey}` } }}
        >
            <MenuItem value="">
                <em>&nbsp;</em>
            </MenuItem>
            {(known || effective === "" ? HAP_FORMATS : [...HAP_FORMATS, effective]).map(format => (
                <MenuItem
                    key={format}
                    value={format}
                >
                    <Box sx={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis" }}>
                        <Box
                            component="span"
                            sx={{ fontFamily: "monospace" }}
                        >
                            {format}
                        </Box>
                        <Box
                            component="span"
                            sx={{ ml: 1, color: "text.secondary", fontSize: "0.85em" }}
                        >
                            {formatDescription(format)}
                        </Box>
                    </Box>
                </MenuItem>
            ))}
        </TextField>
    );
}

/** Explains all permissions in one dialog. */
export function PermissionsInfo(): React.JSX.Element {
    return (
        <Box
            component="dl"
            sx={{ m: 0 }}
        >
            {HAP_PERMS.map(perm => (
                <Box
                    key={perm}
                    sx={{ mb: 1 }}
                >
                    <Box
                        component="dt"
                        sx={{ fontFamily: "monospace", fontWeight: 600 }}
                    >
                        {perm}
                    </Box>
                    <Box
                        component="dd"
                        sx={{ m: 0 }}
                    >
                        {permissionDescription(perm)}
                    </Box>
                </Box>
            ))}
        </Box>
    );
}

/** Lets the user choose what HomeKit may do with a characteristic. Choosing nothing goes back to the default. */
export function PermissionsEditor(props: PropertyEditorProps): React.JSX.Element {
    const { label, stored, defaultValue, onCommit, testKey } = props;
    const effective: string[] = isStringArray(stored) ? stored : isStringArray(defaultValue) ? defaultValue : [];
    const shown = [...HAP_PERMS, ...effective.filter(perm => !(HAP_PERMS as readonly string[]).includes(perm))];
    return (
        <TextField
            select
            variant="standard"
            fullWidth
            label={label}
            value={effective}
            helperText={stored === undefined ? t("yahka.help.defaultShown") : undefined}
            onChange={event => {
                const value = event.target.value as unknown as string | string[];
                const next = typeof value === "string" ? value.split(",") : value;
                onCommit(next.length === 0 ? undefined : next);
            }}
            slotProps={{
                select: {
                    multiple: true,
                    renderValue: selected => (
                        <Box sx={{ display: "flex", flexWrap: "nowrap", gap: 0.5, overflow: "hidden" }}>
                            {(selected as string[]).map(perm => (
                                <Chip
                                    key={perm}
                                    size="small"
                                    label={perm}
                                    sx={{ fontFamily: "monospace" }}
                                />
                            ))}
                        </Box>
                    ),
                },
                htmlInput: { "data-testid": `yahka-perms-${testKey}` },
            }}
        >
            {shown.map(perm => (
                <MenuItem
                    key={perm}
                    value={perm}
                    title={permissionDescription(perm)}
                    data-testid={`yahka-perm-${testKey}-${perm}`}
                >
                    <Checkbox
                        size="small"
                        checked={effective.includes(perm)}
                        tabIndex={-1}
                        disableRipple
                        sx={{ py: 0 }}
                    />
                    <Box
                        component="span"
                        sx={{ fontFamily: "monospace" }}
                    >
                        {perm}
                    </Box>
                </MenuItem>
            ))}
        </TextField>
    );
}

export function ValidValuesEditor(props: PropertyEditorProps): React.JSX.Element {
    const { label, stored, defaultValue, onCommit, testKey, valueNames } = props;
    const effective: unknown[] = Array.isArray(stored) ? stored : Array.isArray(defaultValue) ? defaultValue : [];
    const [text, setText] = useState("");
    const [invalid, setInvalid] = useState(false);

    const add = (): void => {
        const trimmed = text.trim();
        const value = Number(trimmed);
        if (trimmed === "" || !Number.isFinite(value)) {
            setInvalid(true);
            return;
        }
        setInvalid(false);
        setText("");
        if (!effective.includes(value)) {
            onCommit([...effective, value]);
        }
    };

    return (
        <FormControl
            component="fieldset"
            size="small"
            fullWidth
        >
            <FormLabel
                component="legend"
                sx={{ fontSize: "0.75rem" }}
            >
                {label}
            </FormLabel>
            <Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.5, my: 0.5 }}>
                {effective.map((value, index) => (
                    <Chip
                        key={`${index}:${toInputString(value)}`}
                        size="small"
                        label={validValueLabel(value, valueNames)}
                        data-testid={`yahka-valid-${testKey}-${toInputString(value)}`}
                        onDelete={() => {
                            const next = effective.filter((_, i) => i !== index);
                            onCommit(next.length === 0 ? undefined : next);
                        }}
                    />
                ))}
            </Box>
            <Box sx={{ display: "flex", gap: 1, alignItems: "flex-start" }}>
                <TextField
                    variant="standard"
                    value={text}
                    error={invalid}
                    helperText={invalid ? t("yahka.help.notANumber") : undefined}
                    placeholder={t("yahka.help.addValue")}
                    onChange={event => {
                        setText(event.target.value);
                        setInvalid(false);
                    }}
                    onKeyDown={event => {
                        if (event.key === "Enter") {
                            event.preventDefault();
                            add();
                        }
                    }}
                    slotProps={{
                        htmlInput: {
                            "aria-label": t("yahka.help.addValue"),
                            "data-testid": `yahka-valid-input-${testKey}`,
                        },
                    }}
                />
                <Button
                    size="small"
                    variant="outlined"
                    onClick={add}
                    sx={{ whiteSpace: "nowrap", mt: 0.25 }}
                >
                    {t("yahka.help.addValue")}
                </Button>
            </Box>
            {stored === undefined && effective.length > 0 ? (
                <FormHelperText>{t("yahka.help.defaultShown")}</FormHelperText>
            ) : null}
        </FormControl>
    );
}

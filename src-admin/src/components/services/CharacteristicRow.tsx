import React, { useEffect, useRef, useState } from "react";
import {
    Accordion,
    AccordionDetails,
    AccordionSummary,
    Box,
    Checkbox,
    FormControlLabel,
    IconButton,
    MenuItem,
    TextField,
    Typography,
} from "@mui/material";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import DeleteIcon from "@mui/icons-material/Delete";
import { I18n } from "@iobroker/gui-components";
import type {
    ICharacteristicConfig,
    IHAPCharacteristicDefinition,
    IServiceConfig,
} from "../../types/config";
import { parseInputValue } from "../../utils/value";
import { removeCharacteristic, updateCharacteristic } from "./helpers";
import {
    CONVERSION_FUNCTIONS,
    IN_OUT_FUNCTIONS,
    ParameterEditor,
} from "../parameterEditors/ParameterEditor";
import enJson from "../../i18n/en.json";

const translations: Record<string, string> = enJson;

function hasTranslation(key: string): boolean {
    return Object.prototype.hasOwnProperty.call(translations, key);
}

function toTitleCase(value: string): string {
    const spaced = value
        .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
        .replace(/[_-]+/g, " ")
        .trim();
    return spaced.replace(/\b\w/g, char => char.toUpperCase());
}

function propertyLabel(propertyName: string): string {
    const key = `CHAR_PROP_${propertyName.toUpperCase()}`;
    return hasTranslation(key) ? I18n.t(key) : toTitleCase(propertyName);
}

function isObjectValue(value: unknown): boolean {
    return typeof value === "object" && value !== null;
}

function valueToInput(value: unknown): string {
    if (value === undefined || value === null) {
        return "";
    }
    if (isObjectValue(value)) {
        return JSON.stringify(value);
    }
    return String(value);
}

function functionOptions(options: string[], current: string): string[] {
    if (current !== "" && !options.includes(current)) {
        return [...options, current];
    }
    return options;
}

interface PropertyFieldProps {
    label: string;
    defaultValue: unknown;
    initialValue: unknown;
    isObject: boolean;
    onCommit: (text: string) => boolean;
}

function PropertyField(props: PropertyFieldProps): React.JSX.Element {
    const { label, defaultValue, initialValue, isObject, onCommit } = props;
    const incoming = valueToInput(initialValue);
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

    const commit = (next: string): boolean => {
        const success = onCommit(next);
        if (!success) {
            setText(incoming);
        }
        return success;
    };

    return (
        <TextField
            label={label}
            value={text}
            placeholder={valueToInput(defaultValue)}
            onFocus={() => {
                focused.current = true;
            }}
            onBlur={() => {
                focused.current = false;
                if (isObject) {
                    commit(text);
                }
            }}
            onChange={event => {
                const next = event.target.value;
                setText(next);
                if (!isObject) {
                    onCommit(next);
                }
            }}
            fullWidth
            size="small"
        />
    );
}

export interface CharacteristicRowProps {
    service: IServiceConfig;
    name: string;
    charDef?: IHAPCharacteristicDefinition;
    charConfig?: ICharacteristicConfig;
    required: boolean;
    expanded: boolean;
    onExpandedChange: (expanded: boolean) => void;
    onChange: (service: IServiceConfig) => void;
}

export function CharacteristicRow(props: CharacteristicRowProps): React.JSX.Element {
    const { service, name, charDef, charConfig, required, expanded, onExpandedChange, onChange } = props;
    const enabled = Boolean(charConfig?.enabled);

    const update = (updater: (config: ICharacteristicConfig) => void): void => {
        onChange(updateCharacteristic(service, name, updater));
    };

    const commitProperty = (propertyName: string, isObject: boolean, text: string): boolean => {
        const parsed = parseInputValue(text);
        let value: unknown;
        if (parsed === undefined) {
            value = undefined;
        } else if (isObject) {
            try {
                value = JSON.parse(text);
            } catch {
                return false;
            }
        } else {
            value = parsed;
        }
        update(config => {
            if (value === undefined) {
                if (config.properties) {
                    delete config.properties[propertyName];
                }
                return;
            }
            config.properties = config.properties ?? {};
            config.properties[propertyName] = value;
        });
        return true;
    };

    const properties = charDef?.properties ? Object.entries(charDef.properties) : [];

    const renderFunctionEditor = (
        field: "inOutFunction" | "conversionFunction",
        parameterField: "inOutParameters" | "conversionParameters",
        options: string[],
        label: string,
    ): React.JSX.Element => {
        const current = charConfig?.[field] ?? "";
        return (
            <Box sx={{ mt: 2 }}>
                <TextField
                    select
                    fullWidth
                    size="small"
                    label={label}
                    value={current}
                    onChange={event => {
                        const value = event.target.value;
                        update(config => {
                            config[field] = value;
                        });
                    }}
                >
                    {functionOptions(options, current).map(option => (
                        <MenuItem
                            key={option || "__empty"}
                            value={option}
                        >
                            {option || <em>&nbsp;</em>}
                        </MenuItem>
                    ))}
                </TextField>
                {current !== "" ? (
                    <Box sx={{ mt: 1 }}>
                        <ParameterEditor
                            functionName={current}
                            value={charConfig?.[parameterField]}
                            onChange={value =>
                                update(config => {
                                    config[parameterField] = value;
                                })
                            }
                        />
                    </Box>
                ) : null}
            </Box>
        );
    };

    return (
        <Accordion
            expanded={expanded}
            onChange={(_, nextExpanded) => onExpandedChange(nextExpanded)}
            disableGutters
            square
            sx={{ mb: 1 }}
        >
            <AccordionSummary expandIcon={<ExpandMoreIcon />}>
                <Box
                    sx={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: 1,
                        width: "100%",
                    }}
                >
                    <Typography
                        sx={{
                            color: enabled ? "text.primary" : "text.disabled",
                            fontWeight: enabled ? 600 : 400,
                            wordBreak: "break-word",
                        }}
                    >
                        {required ? `${name} (${I18n.t("Required")})` : name}
                    </Typography>
                    <IconButton
                        size="small"
                        color="error"
                        aria-label={I18n.t("Delete")}
                        onClick={event => {
                            event.stopPropagation();
                            onChange(removeCharacteristic(service, name));
                        }}
                    >
                        <DeleteIcon fontSize="small" />
                    </IconButton>
                </Box>
            </AccordionSummary>
            <AccordionDetails>
                <FormControlLabel
                    control={
                        <Checkbox
                            checked={enabled}
                            onChange={event =>
                                update(config => {
                                    config.enabled = event.target.checked;
                                })
                            }
                        />
                    }
                    label={I18n.t("Enabled")}
                />

                {properties.length > 0 ? (
                    <Box sx={{ mt: 2 }}>
                        <Typography
                            variant="subtitle2"
                            sx={{ mb: 1, fontWeight: 600 }}
                        >
                            {I18n.t("Characteristic Properties")}
                        </Typography>
                        <Box
                            sx={{
                                display: "grid",
                                gridTemplateColumns: {
                                    xs: "1fr",
                                    sm: "repeat(2, minmax(0, 1fr))",
                                    lg: "repeat(3, minmax(0, 1fr))",
                                },
                                gap: 2,
                            }}
                        >
                            {properties.map(([propertyName, defaultValue]) => {
                                const isObject = isObjectValue(defaultValue);
                                return (
                                    <PropertyField
                                        key={propertyName}
                                        label={propertyLabel(propertyName)}
                                        defaultValue={defaultValue}
                                        initialValue={charConfig?.properties?.[propertyName]}
                                        isObject={isObject}
                                        onCommit={text => commitProperty(propertyName, isObject, text)}
                                    />
                                );
                            })}
                        </Box>
                    </Box>
                ) : null}

                {renderFunctionEditor(
                    "inOutFunction",
                    "inOutParameters",
                    IN_OUT_FUNCTIONS,
                    "In-Out Data",
                )}
                {renderFunctionEditor(
                    "conversionFunction",
                    "conversionParameters",
                    CONVERSION_FUNCTIONS,
                    I18n.t("Conversion"),
                )}
            </AccordionDetails>
        </Accordion>
    );
}

// The properties of a characteristic (limits, format, valid values, ...), each with its editor.
import type React from "react";
import { Box, Typography } from "@mui/material";
import { t } from "../../i18n";
import { setCharacteristicProperty, type IHapCharacteristic } from "../../lib/hap";
import { parseInputValue } from "../../lib/value";
import { InfoTip } from "../help/InfoTip";
import { PropertyField } from "./PropertyField";
import {
    dedicatedEditorFits,
    FormatEditor,
    PermissionsEditor,
    PermissionsInfo,
    ValidValuesEditor,
} from "./PropertyEditors";
import { propertyLabel, propertyTip } from "./propertyTexts";

type Node = Record<string, any>;

const NUMBER_PROPERTIES = new Set(["minValue", "maxValue", "minStep"]);

const isObjectValue = (value: unknown): boolean => typeof value === "object" && value !== null;

export function CharacteristicProperties(props: {
    name: string;
    charDef?: IHapCharacteristic;
    charConfig?: Node;

    /** `updater` returns the new config of the characteristic, or undefined to write nothing */
    onUpdate: (updater: (config: Node) => Node | undefined) => void;
}): React.JSX.Element | null {
    const { name, charDef, charConfig, onUpdate: update } = props;
    const properties = charDef?.properties ? Object.entries(charDef.properties) : [];
    if (properties.length === 0) {
        return null;
    }

    const commitProperty = (propertyName: string, isObject: boolean, text: string): boolean => {
        const parsed = parseInputValue(text);
        let value: unknown = parsed;
        if (parsed !== undefined && isObject) {
            try {
                value = JSON.parse(text);
            } catch {
                return false;
            }
        }
        update(config => setCharacteristicProperty(config, propertyName, value));
        return true;
    };

    const unitText = (): string | undefined => {
        const unit = charConfig?.properties?.unit ?? charDef?.properties?.unit;
        return typeof unit === "string" && unit !== "" ? unit : undefined;
    };
    const commitValue = (propertyName: string, value: unknown): void => {
        // removing a property that is not stored is no change: write nothing (not even a config entry)
        update(config =>
            value === undefined && config.properties?.[propertyName] === undefined
                ? undefined
                : setCharacteristicProperty(config, propertyName, value),
        );
    };

    const propertyEditor = (propertyName: string, defaultValue: unknown): React.JSX.Element => {
        const stored = charConfig?.properties?.[propertyName];
        const common = {
            label: propertyLabel(propertyName),
            stored,
            defaultValue,
            onCommit: (value: unknown) => commitValue(propertyName, value),
            testKey: name,
            valueNames: charDef?.validValueNames,
        };
        if (dedicatedEditorFits(propertyName, stored, defaultValue)) {
            if (propertyName === "format") {
                return <FormatEditor {...common} />;
            }
            if (propertyName === "perms") {
                return <PermissionsEditor {...common} />;
            }
            return <ValidValuesEditor {...common} />;
        }
        const isObject = isObjectValue(defaultValue);
        return (
            <PropertyField
                label={propertyLabel(propertyName)}
                defaultValue={defaultValue}
                initialValue={stored}
                isObject={isObject}
                unit={NUMBER_PROPERTIES.has(propertyName) ? unitText() : undefined}
                onCommit={text => commitProperty(propertyName, isObject, text)}
            />
        );
    };

    return (
        <Box sx={{ mt: 2 }}>
            <Typography
                variant="subtitle2"
                sx={{ mb: 2.5, fontWeight: 600 }}
            >
                {t("Characteristic Properties")}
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
                {properties.map(([propertyName, defaultValue]) => (
                    <Box
                        key={propertyName}
                        sx={{
                            display: "flex",
                            alignItems: "flex-start",
                            gap: 0.5,
                            gridColumn: ["perms", "validValues"].includes(propertyName) ? "1 / -1" : undefined,
                        }}
                    >
                        <Box sx={{ flex: 1, minWidth: 0 }}>{propertyEditor(propertyName, defaultValue)}</Box>
                        <Box sx={{ mt: propertyName === "validValues" ? 0 : 2, flexShrink: 0 }}>
                            <InfoTip
                                text={propertyTip(propertyName)}
                                title={propertyLabel(propertyName)}
                                details={propertyName === "perms" ? <PermissionsInfo /> : undefined}
                            />
                        </Box>
                    </Box>
                ))}
            </Box>
        </Box>
    );
}

import React from "react";
import { Box, TextField } from "@mui/material";
import { I18n } from "@iobroker/gui-components";
import { parseInputValue, toInputString, type StoredInputValue } from "../../utils/value";
import { isPlainObject } from "./editorUtils";

type ScaleKey = "homekit.min" | "homekit.max" | "iobroker.min" | "iobroker.max";

function parseScaleValue(value: any): Record<string, any> {
    if (typeof value === "string") {
        try {
            const parsed = JSON.parse(value);
            return isPlainObject(parsed) ? parsed : {};
        } catch {
            return {};
        }
    }
    return isPlainObject(value) ? value : {};
}

export interface ScaleConversionEditorProps {
    value: any;
    onChange: (value: any) => void;
}

export function ScaleConversionEditor(props: ScaleConversionEditorProps): React.JSX.Element {
    const { value, onChange } = props;
    const current = parseScaleValue(value);

    const update = (key: ScaleKey, text: string): void => {
        const texts: Record<ScaleKey, string> = {
            "homekit.min": toInputString(current["homekit.min"]),
            "homekit.max": toInputString(current["homekit.max"]),
            "iobroker.min": toInputString(current["iobroker.min"]),
            "iobroker.max": toInputString(current["iobroker.max"]),
        };
        texts[key] = text;

        const result: Record<ScaleKey, StoredInputValue> = {
            "homekit.min": parseInputValue(texts["homekit.min"]),
            "homekit.max": parseInputValue(texts["homekit.max"]),
            "iobroker.min": parseInputValue(texts["iobroker.min"]),
            "iobroker.max": parseInputValue(texts["iobroker.max"]),
        };
        onChange(result);
    };

    return (
        <Box
            sx={{
                display: "grid",
                gridTemplateColumns: { xs: "1fr", sm: "repeat(2, minmax(0, 1fr))" },
                gap: 2,
            }}
        >
            <TextField
                label={I18n.t("HomeKit Minimum")}
                type="number"
                value={toInputString(current["homekit.min"])}
                onChange={event => update("homekit.min", event.target.value)}
                fullWidth
                size="small"
            />
            <TextField
                label={I18n.t("HomeKit Maximum")}
                type="number"
                value={toInputString(current["homekit.max"])}
                onChange={event => update("homekit.max", event.target.value)}
                fullWidth
                size="small"
            />
            <TextField
                label={I18n.t("ioBroker Minimum")}
                type="number"
                value={toInputString(current["iobroker.min"])}
                onChange={event => update("iobroker.min", event.target.value)}
                fullWidth
                size="small"
            />
            <TextField
                label={I18n.t("ioBroker Maximum")}
                type="number"
                value={toInputString(current["iobroker.max"])}
                onChange={event => update("iobroker.max", event.target.value)}
                fullWidth
                size="small"
            />
        </Box>
    );
}

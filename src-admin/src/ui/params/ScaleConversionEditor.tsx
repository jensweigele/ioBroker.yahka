import type React from "react";
import { Box } from "@mui/material";
import { t } from "../../i18n";
import { buildScale, parseScale, SCALE_KEYS, SCALE_LABELS, type ScaleKey } from "../../lib/params";
import type { FieldTipId } from "../help/FieldTip";
import { TextInput } from "../TextInput";
import type { EditorProps } from "./ConstEditor";

const SCALE_TIPS: Record<ScaleKey, FieldTipId> = {
    "homekit.min": "scaleHkMin",
    "homekit.max": "scaleHkMax",
    "iobroker.min": "scaleIoMin",
    "iobroker.max": "scaleIoMax",
};

export const FIELDS: Array<[ScaleKey, string]> = SCALE_KEYS.map(key => [key, SCALE_LABELS[key]]);

export function ScaleConversionEditor({ value, onChange }: EditorProps): React.JSX.Element {
    const current = parseScale(value);
    return (
        <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "repeat(2, minmax(0, 1fr))" }, gap: 2 }}>
            {FIELDS.map(([key, label]) => (
                <TextInput
                    key={key}
                    label={t(label)}
                    tip={SCALE_TIPS[key]}
                    type="number"
                    value={current[key]}
                    onChange={text => onChange(buildScale(current, key, text))}
                />
            ))}
        </Box>
    );
}

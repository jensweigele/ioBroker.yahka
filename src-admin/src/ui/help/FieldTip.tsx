import type React from "react";
import { Box, Typography } from "@mui/material";
import { t } from "../../i18n";
import { InfoTip } from "./InfoTip";

/**
 * All fields with an info icon. A new one needs the text `yahka.fields.tip.<id>` in all languages; a test checks that.
 */
export const FIELD_TIP_IDS = [
    "enabled",
    "name",
    "group",
    "manufacturer",
    "model",
    "serial",
    "firmware",
    "category",
    "availableState",
    "availableStateConversion",
    "publishAsOwn",
    "hapId",
    "username",
    "pincode",
    "port",
    "interface",
    "advertiser",
    "source",
    "codec",
    "numberOfStreams",
    "maxWidth",
    "maxHeight",
    "maxFPS",
    "enableAudio",
    "verboseLogging",
    "ffmpegSnapshot",
    "ffmpegStream",
    "ffmpegStreamAudio",
    "constValue",
    "inverseMax",
    "state",
    "multiRead",
    "multiWrite",
    "scaleHkMin",
    "scaleHkMax",
    "scaleIoMin",
    "scaleIoMax",
    "mapSimple",
    "mapIo",
    "mapHk",
    "levelState",
    "restoreLevel",
    "defaultLevel",
    "coveringLevel",
    "coveringWorking",
] as const;

export type FieldTipId = (typeof FIELD_TIP_IDS)[number];

/** The tips that open a dialog with a longer explanation. */
export const FIELD_DETAIL_IDS: readonly FieldTipId[] = ["name", "username", "pincode", "publishAsOwn", "hapId"];

/** The info icon that explains a field. */
export function FieldTip(props: { id: FieldTipId; label: string }): React.JSX.Element {
    const { id, label } = props;
    return (
        <InfoTip
            text={t(`yahka.fields.tip.${id}`)}
            title={label}
            details={
                FIELD_DETAIL_IDS.includes(id) ? <Typography>{t(`yahka.fields.detail.${id}`)}</Typography> : undefined
            }
            testId={`yahka-tip-${id}`}
        />
    );
}

/** Shows a field with its info icon next to it. For text fields, use the `tip` of `TextInput`. */
export function WithTip(props: {
    tip?: FieldTipId;
    label: string;
    children: React.ReactNode;

    /** distance from the top of the field to the tip, in theme spacing units (standard variant: 2) */
    offset?: number;
}): React.JSX.Element {
    if (!props.tip) {
        return <>{props.children}</>;
    }
    return (
        <Box sx={{ display: "flex", alignItems: "flex-start", gap: 0.5 }}>
            <Box sx={{ flex: 1, minWidth: 0 }}>{props.children}</Box>
            <Box sx={{ mt: props.offset ?? 2, flexShrink: 0 }}>
                <FieldTip
                    id={props.tip}
                    label={props.label}
                />
            </Box>
        </Box>
    );
}

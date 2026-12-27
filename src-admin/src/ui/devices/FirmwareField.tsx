import type React from "react";
import { FIRMWARE_PATTERN } from "@yahka/shared-config";
import { t } from "../../i18n";
import { TextInput } from "../TextInput";

/** The firmware version. An unusual format only shows a hint. */
export function FirmwareField(props: {
    value: unknown;
    onChange: (value: string) => void;
    disabled: boolean;
}): React.JSX.Element {
    const { value } = props;
    const unusual = typeof value === "string" && value !== "" && !FIRMWARE_PATTERN.test(value);
    return (
        <TextInput
            label={t("Firmware")}
            value={value}
            onChange={props.onChange}
            disabled={props.disabled}
            helperText={unusual ? t("yahka.fields.firmwareFormat") : undefined}
            tip="firmware"
            testId="yahka-firmware"
        />
    );
}

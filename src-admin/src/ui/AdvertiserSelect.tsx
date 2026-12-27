import type React from "react";
import { FormControl, InputLabel, MenuItem, Select } from "@mui/material";
import { advertiserPatch, currentAdvertiser, type AdvertiserKind } from "../lib/advertiser";
import { t } from "../i18n";
import { WithTip } from "./help/FieldTip";

export const LABELS: Record<AdvertiserKind, string> = {
    ciao: "CIAO (recommended)",
    bonjour: "Bonjour-HAP (legacy)",
    avahi: "Avahi",
    resolved: "resolved (systemd-resolved)",
};

/** Lets the user choose how a device is announced in the network. */
export function AdvertiserSelect(props: {
    node: object;
    onPatch: (patch: Record<string, unknown>) => void;
    disabled?: boolean;
    idPrefix?: string;
}): React.JSX.Element {
    const kind = currentAdvertiser(props.node);
    const id = `${props.idPrefix ?? "adv"}-advertiser`;
    return (
        <WithTip
            tip="advertiser"
            label={t("mDNS Advertiser")}
        >
            <FormControl
                fullWidth
                variant="standard"
                disabled={props.disabled}
            >
                <InputLabel id={`${id}-label`}>{t("mDNS Advertiser")}</InputLabel>
                <Select
                    labelId={`${id}-label`}
                    id={id}
                    value={kind}
                    onChange={event => props.onPatch(advertiserPatch(event.target.value))}
                >
                    {(Object.keys(LABELS) as AdvertiserKind[]).map(k => (
                        <MenuItem
                            key={k}
                            value={k}
                        >
                            {t(LABELS[k])}
                        </MenuItem>
                    ))}
                </Select>
            </FormControl>
        </WithTip>
    );
}

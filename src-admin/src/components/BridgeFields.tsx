import type React from "react";
import { useState } from "react";
import { Button } from "@mui/material";
import { CURRENT_CONFIG_VERSION, generateIdent, getConfigVersion, PIN_PATTERN } from "@yahka/shared-config";
import { t } from "../i18n";
import type { CustomItemProps } from "../types";
import { ConfirmDialog } from "../ui/ConfirmDialog";
import { AdvertiserSelect } from "../ui/AdvertiserSelect";
import { InterfaceSelect } from "../ui/InterfaceSelect";
import { ItemBox } from "../ui/ItemBox";
import { PinField } from "../ui/PinField";
import { UiProvider } from "../ui/UiContext";
import { useField } from "./BridgeItems";

/**
 * Lets the user choose how the bridge is announced in the network. Also writes the old switches, so that a downgrade to
 * 1.1.6 keeps the choice.
 */
export function BridgeAdvertiser(props: CustomItemProps): React.JSX.Element {
    const bridge = (props.data?.bridge ?? {}) as Record<string, unknown>;
    return (
        <ItemBox>
            <AdvertiserSelect
                node={bridge}
                idPrefix="bridge"
                disabled={getConfigVersion(props.data) !== CURRENT_CONFIG_VERSION}
                onPatch={patch => props.onChange({ ...props.data, bridge: { ...bridge, ...patch } })}
            />
        </ItemBox>
    );
}

/** Lets the user choose the network interface of the bridge. */
export function BridgeInterface(props: CustomItemProps): React.JSX.Element {
    const { value, write, off } = useField(props, "interface");
    return (
        <UiProvider item={props}>
            <ItemBox>
                <InterfaceSelect
                    value={value}
                    disabled={off}
                    onChange={write}
                />
            </ItemBox>
        </UiProvider>
    );
}

/** The PIN of the bridge. An incomplete one blocks saving. */
export function BridgePincode(props: CustomItemProps): React.JSX.Element {
    const { value, write, off } = useField(props, "pincode");
    const pincode = typeof value === "string" ? value : "";
    const invalid = pincode !== "" && !PIN_PATTERN.test(pincode);
    return (
        <ItemBox>
            <PinField
                label={t("Pincode")}
                value={value}
                disabled={off}
                error={invalid}
                helperText={invalid ? t("Format: 123-45-678") : undefined}
                tip="pincode"
                onChange={write}
                testId="yahka-bridge-pincode"
            />
        </ItemBox>
    );
}

/**
 * Offers to create the bridge identifier when it is missing. Never offered otherwise, because a new one resets all
 * devices in the Home app.
 */
export function BridgeIdentAction(props: CustomItemProps): React.JSX.Element {
    const [confirming, setConfirming] = useState(false);
    const { value, write, off } = useField(props, "ident");
    // only a truly missing ident (an empty one is valid: the backend accepts it), after the first start (the backend
    // fills it before that) and with a known instance number (never guess 0)
    const missing = typeof value !== "string";
    const { instance } = props;
    if (!missing || off || props.data?.firstTimeInitialized !== true || instance === undefined) {
        return <></>;
    }
    return (
        <ItemBox>
            <Button
                variant="outlined"
                color="warning"
                data-testid="yahka-ident-generate"
                onClick={() => setConfirming(true)}
            >
                {t("yahka.bridge.generateIdent")}
            </Button>
            <ConfirmDialog
                open={confirming}
                title={t("yahka.bridge.generateIdentTitle")}
                text={t("yahka.bridge.generateIdentText", { ident: generateIdent(instance) })}
                confirmLabel={t("yahka.bridge.generateIdentConfirm")}
                color="primary"
                onCancel={() => setConfirming(false)}
                onConfirm={() => {
                    setConfirming(false);
                    write(generateIdent(instance));
                }}
            />
        </ItemBox>
    );
}

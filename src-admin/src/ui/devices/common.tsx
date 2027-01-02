import type React from "react";
import { useState } from "react";
import { Alert, Box, Typography } from "@mui/material";
import { PIN_PATTERN, USERNAME_PATTERN } from "@yahka/shared-config";
import { t } from "../../i18n";
import { alertSx } from "../contrast";
import { AdvertiserSelect } from "../AdvertiserSelect";
import { FieldGrid, SectionTitle } from "../Fields";
import { InterfaceSelect } from "../InterfaceSelect";
import { PinField } from "../PinField";
import { TextInput } from "../TextInput";

/** Remembers the value from when the editor was opened, to warn when a change affects the identity. */
export function useInitial<T>(value: T): T {
    return useState(value)[0];
}

/** Shows which name the Home app will get when folder names are switched on. */
export function HomeKitName(props: { text: string }): React.JSX.Element {
    return (
        <Typography
            variant="body2"
            color="text.secondary"
            sx={{ mt: 0.5, wordBreak: "break-word" }}
            data-testid="yahka-homekit-name"
        >
            {props.text}
        </Typography>
    );
}

/** Warns that the Home app will treat the device as a new one after this change. */
export function IdentityWarning(props: { show: boolean; text: string; testId: string }): React.JSX.Element | null {
    return props.show ? (
        <Alert
            severity="warning"
            sx={{ mt: 1, ...alertSx("warning") }}
            data-testid={props.testId}
        >
            {props.text}
        </Alert>
    ) : null;
}

type Node = Record<string, any>;

/** The settings own devices and cameras need to be paired: address, PIN, port and network. */
export function PublishFields(props: {
    node: Node;
    onPatch: (patch: Record<string, unknown>) => void;
    disabled?: boolean;
    idPrefix: string;
}): React.JSX.Element {
    const { node, onPatch, disabled } = props;
    const initialUsername = useInitial(node.username);
    const username = typeof node.username === "string" ? node.username : "";
    const pincode = typeof node.pincode === "string" ? node.pincode : "";
    const usernameChanged = username !== (typeof initialUsername === "string" ? initialUsername : "");
    return (
        <>
            <SectionTitle topSpacing>{t("yahka.tree.sectionPairing")}</SectionTitle>
            <FieldGrid>
                <Box>
                    <TextInput
                        label={t("Username")}
                        value={node.username}
                        onChange={value => onPatch({ username: value })}
                        disabled={disabled}
                        error={username !== "" && !USERNAME_PATTERN.test(username)}
                        helperText={
                            username !== "" && !USERNAME_PATTERN.test(username)
                                ? t("yahka.fields.macFormat")
                                : undefined
                        }
                        tip="username"
                        testId="yahka-username"
                        field="username"
                    />
                    <IdentityWarning
                        show={usernameChanged}
                        text={t(
                            "Changing the username changes the HomeKit identity: the accessory must be paired again.",
                        )}
                        testId="yahka-username-warning"
                    />
                </Box>
                <PinField
                    label={t("Pincode")}
                    value={node.pincode}
                    onChange={value => onPatch({ pincode: value })}
                    disabled={disabled}
                    error={pincode !== "" && !PIN_PATTERN.test(pincode)}
                    helperText={pincode !== "" && !PIN_PATTERN.test(pincode) ? t("Format: 123-45-678") : undefined}
                    tip="pincode"
                    testId="yahka-pincode"
                    field="pincode"
                />
            </FieldGrid>
            <SectionTitle topSpacing>{t("yahka.tree.sectionNetwork")}</SectionTitle>
            <FieldGrid>
                <TextInput
                    label={t("Port")}
                    value={node.port}
                    onChange={value => {
                        const n = Number(value);
                        onPatch({ port: value === "" || !Number.isFinite(n) ? 0 : n });
                    }}
                    type="number"
                    disabled={disabled}
                    inputProps={{ min: 0, max: 65535 }}
                    tip="port"
                    testId="yahka-port"
                />
                <InterfaceSelect
                    value={node.interface}
                    onChange={value => onPatch({ interface: value })}
                    disabled={disabled}
                />
                <AdvertiserSelect
                    node={node}
                    onPatch={onPatch}
                    disabled={disabled}
                    idPrefix={props.idPrefix}
                />
            </FieldGrid>
        </>
    );
}

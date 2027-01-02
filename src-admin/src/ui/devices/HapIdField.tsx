// The "HomeKit-ID" of a bridged device (`hapUuidSeed`), so that one device can take over another one's identity after a
// hardware swap. Locked until unlocked on purpose; what is typed goes to the draft like every other field.
import type React from "react";
import { useEffect, useRef, useState } from "react";
import { Alert, Box, IconButton, InputAdornment, Link, Tooltip } from "@mui/material";
import { t } from "../../i18n";
import { ConfirmDialog } from "../ConfirmDialog";
import { alertSx } from "../contrast";
import { EditIcon } from "../icons";
import { fieldAttr } from "../show";
import { TextInput } from "../TextInput";

export interface HapIdFieldProps {
    device: Record<string, any>;
    onPatch: (patch: Record<string, unknown>) => void;
    editable: boolean;

    /** a new duplicate ID, with the way to the other device */
    error?: { message: string; onShow: () => void };
}

function ErrorText(props: NonNullable<HapIdFieldProps["error"]>): React.JSX.Element {
    return (
        <span data-testid="yahka-hapid-error">
            {props.message}{" "}
            <Link
                component="button"
                type="button"
                color="inherit"
                sx={{ verticalAlign: "baseline", font: "inherit", fontWeight: 600 }}
                onClick={props.onShow}
            >
                {t("yahka.validation.show")}
            </Link>
        </span>
    );
}

/**
 * The HomeKit-ID of a device. A new device can take over the ID of an old one, with its room and automations. Locked at
 * first, because a wrong change resets them.
 */
export function HapIdField(props: HapIdFieldProps): React.JSX.Element {
    const { device, onPatch, editable, error } = props;
    const [unlocked, setUnlocked] = useState(false);
    const [confirming, setConfirming] = useState(false);

    /** what is in the input while it has the focus: it may be empty or have spaces, the stored ID never does */
    const [text, setText] = useState<string | undefined>(undefined);

    /** the ID when the input got the focus, restored when it is left empty */
    const previous = useRef<unknown>(undefined);
    const input = useRef<HTMLInputElement>(null);
    const stored = typeof device.hapUuidSeed === "string" ? device.hapUuidSeed : "";
    const open = unlocked && editable;

    // locking again is not only hiding: a config that becomes editable again starts locked
    if (unlocked && !editable) {
        setUnlocked(false);
    }
    useEffect(() => {
        if (unlocked) {
            input.current?.focus();
        }
    }, [unlocked]);

    if (device.publishAsOwnDevice === true) {
        return (
            <Box
                sx={{ gridColumn: "1 / -1" }}
                data-testid="yahka-hapid-own"
                {...fieldAttr("hapId")}
            >
                <Alert
                    severity={error ? "error" : "info"}
                    sx={alertSx("info")}
                >
                    {t("yahka.fields.hapId.own")}
                    {error ? (
                        <Box sx={{ mt: 0.5 }}>
                            <ErrorText {...error} />
                        </Box>
                    ) : null}
                </Alert>
            </Box>
        );
    }

    const change = (value: string): void => {
        setText(value);
        const id = value.trim();
        if (id !== "" && id !== stored) {
            onPatch({ hapUuidSeed: id });
        }
    };
    const leave = (): void => {
        if (text?.trim() === "" && device.hapUuidSeed !== previous.current) {
            onPatch({ hapUuidSeed: previous.current });
        }
        setText(undefined);
    };

    return (
        // a row of its own: a generated ID is 45 characters long, and it is there to be read and copied
        <Box sx={{ gridColumn: "1 / -1", maxWidth: 520 }}>
            <TextInput
                label={t("yahka.fields.hapId.label")}
                tip="hapId"
                value={text ?? stored}
                placeholder={stored === "" ? t("yahka.fields.hapId.fromName") : undefined}
                onChange={open ? change : undefined}
                onFocus={() => {
                    previous.current = device.hapUuidSeed;
                }}
                onBlur={leave}
                readOnly={!open}
                inputRef={input}
                error={Boolean(error)}
                helperText={error ? <ErrorText {...error} /> : open ? t("yahka.fields.hapId.oneSave") : undefined}
                testId="yahka-hapid"
                field="hapId"
                endAdornment={
                    open ? undefined : (
                        <InputAdornment position="end">
                            <Tooltip title={t("yahka.fields.hapId.unlock")}>
                                <span>
                                    <IconButton
                                        size="small"
                                        aria-label={t("yahka.fields.hapId.unlock")}
                                        disabled={!editable}
                                        onClick={() => setConfirming(true)}
                                    >
                                        <EditIcon fontSize="small" />
                                    </IconButton>
                                </span>
                            </Tooltip>
                        </InputAdornment>
                    )
                }
            />
            <ConfirmDialog
                open={confirming && editable}
                title={t("yahka.fields.hapId.warnTitle")}
                text={t("yahka.fields.hapId.warnText")}
                confirmLabel={t("yahka.fields.hapId.confirm")}
                color="primary"
                onCancel={() => setConfirming(false)}
                onConfirm={() => {
                    setConfirming(false);
                    setUnlocked(true);
                }}
            />
        </Box>
    );
}

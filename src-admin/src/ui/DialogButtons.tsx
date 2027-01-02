// The buttons of a dialog, in the order and look of ioBroker's own dialogs.
import type React from "react";
import { Button, DialogActions } from "@mui/material";
import { t } from "../i18n";
import { CheckIcon, ClearIcon } from "./icons";

export function DialogButtons(props: {
    label: string;
    onConfirm: () => void;
    onCancel: () => void;
    disabled?: boolean;
    color?: "error" | "primary";
    icon?: React.ReactNode;
    testId?: string;
}): React.JSX.Element {
    return (
        <DialogActions>
            <Button
                variant="contained"
                color={props.color ?? "primary"}
                disabled={props.disabled}
                startIcon={props.icon ?? <CheckIcon />}
                onClick={props.onConfirm}
                data-testid={props.testId}
            >
                {props.label}
            </Button>
            <Button
                variant="contained"
                color="grey"
                startIcon={<ClearIcon />}
                onClick={props.onCancel}
            >
                {t("Cancel")}
            </Button>
        </DialogActions>
    );
}

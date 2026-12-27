import type React from "react";
import { Dialog, DialogContent, DialogContentText, DialogTitle } from "@mui/material";
import { DialogButtons } from "./DialogButtons";

export function ConfirmDialog(props: {
    open: boolean;
    title: string;
    text: string;
    confirmLabel: string;
    onConfirm: () => void;
    onCancel: () => void;

    /** colour of the confirm button, `error` for destructive actions (default) */
    color?: "error" | "primary";
}): React.JSX.Element | null {
    if (!props.open) {
        return null;
    }
    return (
        <Dialog
            open
            onClose={props.onCancel}
            data-testid="yahka-confirm"
        >
            <DialogTitle>{props.title}</DialogTitle>
            <DialogContent>
                <DialogContentText>{props.text}</DialogContentText>
            </DialogContent>
            <DialogButtons
                label={props.confirmLabel}
                color={props.color ?? "error"}
                onConfirm={props.onConfirm}
                onCancel={props.onCancel}
            />
        </Dialog>
    );
}

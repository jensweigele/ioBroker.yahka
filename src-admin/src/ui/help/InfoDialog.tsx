import type React from "react";
import { Button, Dialog, DialogActions, DialogContent, DialogTitle } from "@mui/material";
import { t } from "../../i18n";
import { ClearIcon } from "../icons";

export interface InfoDialogProps {
    open: boolean;
    title: string;
    onClose: () => void;
    children: React.ReactNode;
}

/** Shows a longer explanation than fits into a tooltip. */
export function InfoDialog(props: InfoDialogProps): React.JSX.Element {
    const { open, title, onClose, children } = props;
    return (
        <Dialog
            open={open}
            onClose={onClose}
            maxWidth="sm"
            fullWidth
            // the dialog is rendered inside accordion headers: clicks must not toggle them
            onClick={event => event.stopPropagation()}
            onMouseDown={event => event.stopPropagation()}
            onTouchStart={event => event.stopPropagation()}
        >
            <DialogTitle sx={{ wordBreak: "break-word" }}>{title}</DialogTitle>
            <DialogContent dividers>{children}</DialogContent>
            <DialogActions>
                <Button
                    variant="contained"
                    startIcon={<ClearIcon />}
                    onClick={onClose}
                >
                    {t("yahka.help.close")}
                </Button>
            </DialogActions>
        </Dialog>
    );
}

// DialogSelectID uses socket and theme from the page's props (UiContext). It never loads all objects
// (`socket.getObjects(true)`): the dialog's own object browser loads what it shows.
import type React from "react";
import { useState } from "react";
import { Box, Button, TextField, Tooltip } from "@mui/material";
import { DialogSelectID } from "@iobroker/gui-components";
import { t } from "../i18n";
import { FieldTip, type FieldTipId } from "./help/FieldTip";
import { useUi } from "./UiContext";

export interface ObjectIdFieldProps {
    label: string;
    value?: string;
    onChange: (value: string | undefined) => void;
    helperText?: React.ReactNode;
    types?: Array<"state" | "channel" | "device">;
    disabled?: boolean;
    error?: boolean;

    /** the info tip behind the select button */
    tip?: FieldTipId;
}

/** Lets the user type an ioBroker object id or pick it from the object browser. */
export function ObjectIdField(props: ObjectIdFieldProps): React.JSX.Element {
    const { label, value, onChange, helperText, types = ["state"], disabled, error, tip } = props;
    const { socket, theme, themeType, adapterName, imagePrefix } = useUi();
    const [dialogOpen, setDialogOpen] = useState(false);

    return (
        <Box sx={{ display: "flex", alignItems: "flex-start", gap: 0.5 }}>
            <TextField
                variant="standard"
                label={label}
                value={value ?? ""}
                onChange={event => onChange(event.target.value === "" ? undefined : event.target.value)}
                helperText={helperText}
                error={error}
                disabled={disabled}
                fullWidth
            />
            <Tooltip title={t("Select ID")}>
                <span>
                    <Button
                        variant="outlined"
                        color="grey"
                        size="small"
                        sx={{ height: 48, minWidth: 48 }}
                        onClick={() => setDialogOpen(true)}
                        disabled={disabled || !socket}
                        aria-label={t("Select ID")}
                    >
                        ...
                    </Button>
                </span>
            </Tooltip>
            {tip ? (
                <Box sx={{ mt: 2 }}>
                    <FieldTip
                        id={tip}
                        label={label}
                    />
                </Box>
            ) : null}
            {dialogOpen && socket && theme ? (
                <DialogSelectID
                    dialogName={`admin.${adapterName}`}
                    title={t("Select ID")}
                    imagePrefix={imagePrefix}
                    theme={theme}
                    themeType={themeType}
                    socket={socket}
                    types={types}
                    selected={value ?? ""}
                    onClose={() => setDialogOpen(false)}
                    onOk={selected => {
                        setDialogOpen(false);
                        const result = Array.isArray(selected) ? selected[0] : selected;
                        onChange(result || undefined);
                    }}
                />
            ) : null}
        </Box>
    );
}

import React, { useState } from "react";
import { Box, IconButton, TextField, Tooltip } from "@mui/material";
import MoreHorizIcon from "@mui/icons-material/MoreHoriz";
import { DialogSelectID, I18n } from "@iobroker/gui-components";
import { useSettings } from "../../context/SettingsContext";

export interface ObjectIdFieldProps {
    label: string;
    value?: string;
    onChange: (value: string | undefined) => void;
    helperText?: React.ReactNode;
    types?: string[];
    disabled?: boolean;
    fullWidth?: boolean;
    size?: "small" | "medium";
}

export function ObjectIdField(props: ObjectIdFieldProps): React.JSX.Element {
    const { label, value, onChange, helperText, types = ["state"], disabled, fullWidth = true, size = "small" } = props;
    const { socket, theme, themeType, adapterName, imagePrefix } = useSettings();
    const [dialogOpen, setDialogOpen] = useState(false);

    return (
        <Box sx={{ display: "flex", alignItems: "flex-start", gap: 1 }}>
            <TextField
                label={label}
                value={value ?? ""}
                onChange={event => onChange(event.target.value === "" ? undefined : event.target.value)}
                helperText={helperText}
                disabled={disabled}
                fullWidth={fullWidth}
                size={size}
            />
            <Tooltip title={I18n.t("Select ID")}>
                <span>
                    <IconButton
                        onClick={() => setDialogOpen(true)}
                        disabled={disabled}
                        aria-label={I18n.t("Select ID")}
                    >
                        <MoreHorizIcon />
                    </IconButton>
                </span>
            </Tooltip>
            {dialogOpen ? (
                <DialogSelectID
                    dialogName={adapterName}
                    title={I18n.t("Select ID")}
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

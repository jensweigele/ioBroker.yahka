import React from "react";
import { Box, IconButton } from "@mui/material";
import ArrowUpwardIcon from "@mui/icons-material/ArrowUpward";
import ArrowDownwardIcon from "@mui/icons-material/ArrowDownward";
import DeleteIcon from "@mui/icons-material/Delete";
import { I18n } from "@iobroker/gui-components";

export interface RowActionsProps {
    index: number;
    count: number;
    onMoveUp: () => void;
    onMoveDown: () => void;
    onDelete: () => void;
}

export function RowActions(props: RowActionsProps): React.JSX.Element {
    const { index, count, onMoveUp, onMoveDown, onDelete } = props;

    return (
        <Box sx={{ display: "flex", justifyContent: "flex-end", gap: 0.5, flexWrap: "wrap" }}>
            <IconButton
                size="small"
                onClick={onMoveUp}
                disabled={index <= 0}
                aria-label="Move up"
            >
                <ArrowUpwardIcon fontSize="small" />
            </IconButton>
            <IconButton
                size="small"
                onClick={onMoveDown}
                disabled={index >= count - 1}
                aria-label="Move down"
            >
                <ArrowDownwardIcon fontSize="small" />
            </IconButton>
            <IconButton
                size="small"
                color="error"
                onClick={onDelete}
                aria-label={I18n.t("Delete")}
            >
                <DeleteIcon fontSize="small" />
            </IconButton>
        </Box>
    );
}

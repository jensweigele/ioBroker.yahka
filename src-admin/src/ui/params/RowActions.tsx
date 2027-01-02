import type React from "react";
import { Box, IconButton } from "@mui/material";
import { t } from "../../i18n";
import { ArrowDownIcon, ArrowUpIcon, DeleteIcon } from "../icons";

/** Buttons to move or delete a row. */
export function RowActions(props: {
    index: number;
    count: number;
    onMoveUp: () => void;
    onMoveDown: () => void;
    onDelete: () => void;
}): React.JSX.Element {
    const { index, count, onMoveUp, onMoveDown, onDelete } = props;
    return (
        <Box sx={{ display: "flex", justifyContent: "flex-end", gap: 0.5, flexWrap: "wrap" }}>
            <IconButton
                size="small"
                onClick={onMoveUp}
                disabled={index <= 0}
                aria-label={t("Move up")}
            >
                <ArrowUpIcon />
            </IconButton>
            <IconButton
                size="small"
                onClick={onMoveDown}
                disabled={index >= count - 1}
                aria-label={t("Move down")}
            >
                <ArrowDownIcon />
            </IconButton>
            <IconButton
                size="small"
                onClick={onDelete}
                aria-label={t("Delete")}
            >
                <DeleteIcon />
            </IconButton>
        </Box>
    );
}

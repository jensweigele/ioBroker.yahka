// The only place a drag starts: a handle at the far right of every row, folders included.
import type React from "react";
import { Box } from "@mui/material";
import { t } from "../../i18n";
import { DragIndicatorIcon } from "../icons";

export function DragHandle(props: {
    /** how the row is named */
    label: string;
    draggable: boolean;
    onDragStart: (event: React.DragEvent<HTMLElement>) => void;
    onDragEnd: (event: React.DragEvent<HTMLElement>) => void;
}): React.JSX.Element {
    const { draggable } = props;
    return (
        <Box
            component="span"
            role="img"
            aria-label={t("yahka.tree.dragHandle", { name: props.label })}
            data-testid="yahka-drag-handle"
            className="yahka-drag-handle"
            draggable={draggable}
            onDragStart={props.onDragStart}
            onDragEnd={props.onDragEnd}
            sx={{
                display: "flex",
                alignItems: "center",
                alignSelf: "stretch",
                flexShrink: 0,
                px: 0.25,
                cursor: draggable ? "grab" : "default",
                opacity: draggable ? 0.6 : 0.3,
                touchAction: "none",
                "&:active": draggable ? { cursor: "grabbing" } : undefined,
            }}
        >
            <DragIndicatorIcon fontSize="small" />
        </Box>
    );
}

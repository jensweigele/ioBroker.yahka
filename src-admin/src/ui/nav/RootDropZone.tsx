// The drop area of the top level at the bottom of the tree, shown while something is dragged.
import type React from "react";
import { Box, Typography } from "@mui/material";
import { alpha } from "@mui/material/styles";
import { t } from "../../i18n";
import { accentColor, SELECTED_ALPHA } from "../contrast";
import type { INavDrop } from "./useNavDrop";

/** Place to drop an entry that should be in no folder. */
export function RootDropZone({
    ref,
    hinted,
    onDragEnter,
    onDragOver,
    onDrop,
}: INavDrop["rootArea"] & { ref: React.Ref<HTMLDivElement>; hinted: boolean }): React.JSX.Element {
    return (
        <Box
            ref={ref}
            data-testid="yahka-drop-root"
            onDragEnter={onDragEnter}
            onDragOver={onDragOver}
            onDrop={onDrop}
            sx={theme => ({
                m: 1,
                mt: "auto",
                p: 1,
                border: 1,
                borderStyle: "dashed",
                borderColor: hinted ? accentColor(theme) : "divider",
                bgcolor: hinted ? alpha(theme.palette.primary.main, SELECTED_ALPHA) : undefined,
                borderRadius: 1,
                textAlign: "center",
            })}
        >
            <Typography
                variant="caption"
                color="text.secondary"
            >
                {t("yahka.tree.dropTopLevel")}
            </Typography>
        </Box>
    );
}

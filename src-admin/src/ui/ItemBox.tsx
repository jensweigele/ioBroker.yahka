import type React from "react";
import { Box } from "@mui/material";

/** Width of a field in the bridge tab, depending on the size of the window. */
const BRIDGE_ITEM_GRID = { xs: 12, sm: 12, md: 6, lg: 4, xl: 4 } as const;

const COLUMN_GAP = 16;

function width(size: number): string {
    const columns = 12 / size;
    return columns === 1 ? "100%" : `calc((100% - ${(columns - 1) * COLUMN_GAP}px) / ${columns})`;
}

export function ItemBox(props: { children: React.ReactNode }): React.JSX.Element {
    return (
        <Box
            sx={{
                width: {
                    xs: width(BRIDGE_ITEM_GRID.xs),
                    sm: width(BRIDGE_ITEM_GRID.sm),
                    md: width(BRIDGE_ITEM_GRID.md),
                    lg: width(BRIDGE_ITEM_GRID.lg),
                    xl: width(BRIDGE_ITEM_GRID.xl),
                },
                mb: 2,
            }}
        >
            {props.children}
        </Box>
    );
}

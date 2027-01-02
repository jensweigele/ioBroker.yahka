import type { SxProps, Theme } from "@mui/material";

/** Header look of the panels, like in ioBroker's own settings. */
export const summarySx: SxProps<Theme> = theme => ({
    backgroundColor: theme.palette.mode === "dark" ? "rgba(255, 255, 255, 0.08)" : "rgba(0, 0, 0, 0.08)",
});

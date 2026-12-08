import React from "react";
import { Paper } from "@mui/material";

export function EditorCard(props: { children: React.ReactNode }): React.JSX.Element {
    return (
        <Paper
            variant="outlined"
            sx={{ m: 2, p: { xs: 2, sm: 3 } }}
        >
            {props.children}
        </Paper>
    );
}

import React from "react";
import { Box, Checkbox, FormControlLabel, Typography } from "@mui/material";

export function SectionTitle(props: { children: React.ReactNode; topSpacing?: boolean }): React.JSX.Element {
    return (
        <Typography
            variant="h6"
            component="h2"
            sx={{ mt: props.topSpacing ? 3 : 0, mb: 2, fontWeight: 600 }}
        >
            {props.children}
        </Typography>
    );
}

export function Hint(props: { children: React.ReactNode }): React.JSX.Element {
    return (
        <Typography
            variant="caption"
            component="div"
            color="text.secondary"
            sx={{ mt: 0.5, display: "block" }}
        >
            {props.children}
        </Typography>
    );
}

export interface LabeledCheckboxProps {
    label: React.ReactNode;
    checked: boolean;
    onChange: (checked: boolean) => void;
    hint?: React.ReactNode;
}

export function LabeledCheckbox(props: LabeledCheckboxProps): React.JSX.Element {
    const { label, checked, onChange, hint } = props;
    return (
        <Box sx={{ display: "flex", flexDirection: "column", mb: 1 }}>
            <FormControlLabel
                control={
                    <Checkbox
                        checked={checked}
                        onChange={event => onChange(event.target.checked)}
                    />
                }
                label={label}
            />
            {hint ? <Hint>{hint}</Hint> : null}
        </Box>
    );
}

export function FieldGrid(props: { children: React.ReactNode }): React.JSX.Element {
    return (
        <Box
            sx={{
                display: "grid",
                gridTemplateColumns: { xs: "1fr", sm: "repeat(2, minmax(0, 1fr))", lg: "repeat(3, minmax(0, 1fr))" },
                gap: 2,
                alignItems: "start",
            }}
        >
            {props.children}
        </Box>
    );
}

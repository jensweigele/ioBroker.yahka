import type React from "react";
import { Box, ButtonBase, Checkbox, FormControlLabel, Typography } from "@mui/material";
import { FieldTip, type FieldTipId } from "./help/FieldTip";
import { ChevronRightIcon, ExpandMoreIcon } from "./icons";

/** Heading of a section in the editors, collapsible if needed. */
export function SectionTitle(props: {
    children: React.ReactNode;

    /** space above the heading; the first section of the editor does without */
    topSpacing?: boolean;

    /** a collapsible section: the heading contains a real button */
    open?: boolean;
    onToggle?: () => void;
}): React.JSX.Element {
    const toggle = props.onToggle;
    return (
        <Typography
            variant="subtitle1"
            component="h2"
            sx={{
                mt: props.topSpacing ? 4 : 0,
                mb: 2,
                fontWeight: 600,
                color: "text.primary",
                borderBottom: 1,
                borderColor: "divider",
                display: "flex",
                alignItems: "center",
            }}
        >
            {toggle ? (
                // `role="button"` on the heading itself would replace the heading role: the button sits inside it
                <ButtonBase
                    onClick={toggle}
                    aria-expanded={Boolean(props.open)}
                    sx={{
                        flex: 1,
                        justifyContent: "flex-start",
                        gap: 0.5,
                        py: 0.75,
                        font: "inherit",
                        color: "inherit",
                        textAlign: "left",
                        userSelect: "none",
                        "&.Mui-focusVisible": { outline: "2px solid currentColor", outlineOffset: -2 },
                    }}
                >
                    {props.open ? <ExpandMoreIcon fontSize="small" /> : <ChevronRightIcon fontSize="small" />}
                    {props.children}
                </ButtonBase>
            ) : (
                <Box sx={{ py: 0.75 }}>{props.children}</Box>
            )}
        </Typography>
    );
}

/** Smaller heading inside a section. */
export function SubTitle(props: { children: React.ReactNode }): React.JSX.Element {
    return (
        <Typography
            variant="subtitle2"
            component="h3"
            sx={{ mb: 1, fontWeight: 600 }}
        >
            {props.children}
        </Typography>
    );
}

export interface LabeledCheckboxProps {
    label: React.ReactNode;
    checked: boolean;
    onChange: (checked: boolean) => void;

    /** the info tip next to the checkbox */
    tip?: FieldTipId;
    disabled?: boolean;
}

export function LabeledCheckbox(props: LabeledCheckboxProps): React.JSX.Element {
    const { label, checked, onChange, tip, disabled } = props;
    return (
        <Box sx={{ display: "flex", alignItems: "center", mb: 1 }}>
            <FormControlLabel
                control={
                    <Checkbox
                        checked={checked}
                        disabled={disabled}
                        onChange={event => onChange(event.target.checked)}
                    />
                }
                label={label}
            />
            {tip ? (
                <FieldTip
                    id={tip}
                    label={typeof label === "string" ? label : tip}
                />
            ) : null}
        </Box>
    );
}

/** Arranges fields in one to three columns, depending on the space next to the tree. */
export function FieldGrid(props: { children: React.ReactNode }): React.JSX.Element {
    return (
        <Box
            sx={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fill, minmax(max(220px, calc((100% - 32px) / 3)), 1fr))",
                columnGap: 2,
                rowGap: 2.5,
                alignItems: "start",
            }}
        >
            {props.children}
        </Box>
    );
}

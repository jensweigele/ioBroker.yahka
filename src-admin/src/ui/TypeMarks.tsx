// Behind the name of a HomeKit type: its stored id (not repeated when both are the same) and the community chip.
import type React from "react";
import { Box, Chip } from "@mui/material";
import { t } from "../i18n";

/** Shows the technical HomeKit name next to a label, and marks types that Apple does not define. */
export function TypeMarks(props: {
    label: string;
    id: string | undefined;
    community: boolean | undefined;
    testId?: string;
}): React.JSX.Element {
    return (
        <>
            {props.id && props.id !== props.label ? (
                <Box
                    component="span"
                    data-testid={props.testId}
                    sx={{ ml: 1, fontFamily: "monospace", fontSize: "0.75em", color: "text.secondary" }}
                >
                    {props.id}
                </Box>
            ) : null}
            {props.community ? (
                <Chip
                    size="small"
                    label={t("community")}
                    sx={{ ml: 1 }}
                />
            ) : null}
        </>
    );
}

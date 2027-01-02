// One state (or constant) of the preview.
import type React from "react";
import { Box } from "@mui/material";
import type { IStateLine } from "./stateLines";

/** Longest part of an id that is never broken into two lines. */
const MAX_UNBROKEN = 24;

/** Shows an object id that breaks after its dots, so that it stays readable and can be copied. */
function ObjectId(props: { id: string }): React.JSX.Element {
    const segments = props.id.split(/(?<=\.)/);
    return (
        <>
            {segments.map((segment, index) => (
                <Box
                    key={index}
                    component="span"
                    data-segment=""
                    data-break={index < segments.length - 1 ? "" : undefined}
                    sx={{
                        ...(segment.length <= MAX_UNBROKEN ? { whiteSpace: "nowrap" } : { overflowWrap: "anywhere" }),
                        // the break point after a dot: a zero-width space that is neither selected nor copied
                        "&[data-break]::after": { content: '"\\200B"', whiteSpace: "normal" },
                    }}
                >
                    {segment}
                </Box>
            ))}
        </>
    );
}

export function StateLine(props: { line: IStateLine; suffix?: string }): React.JSX.Element {
    const { label, value, constant } = props.line;
    return (
        <Box
            component="span"
            data-testid="yahka-state-line"
            sx={{ display: "block", overflowWrap: constant ? "anywhere" : undefined }}
        >
            {label ? (
                <>
                    <Box
                        component="span"
                        sx={{ whiteSpace: "nowrap" }}
                    >
                        {label}:
                    </Box>{" "}
                </>
            ) : null}
            {constant ? value : <ObjectId id={value} />}
            {props.suffix}
        </Box>
    );
}

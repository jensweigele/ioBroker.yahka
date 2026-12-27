// The rows of a parameter that is a list: each in a card with move and delete, and the button for a new one.
import type React from "react";
import { Box, Button, Paper, Stack } from "@mui/material";
import { moveInArray } from "../../lib/array";
import { AddIcon } from "../icons";
import { RowActions } from "./RowActions";

/** A list whose rows can be added, moved and deleted. */
export function RowList<T>(props: {
    rows: readonly T[];
    onChange: (rows: T[]) => void;
    addLabel: string;
    newRow: T;
    children: (row: T, index: number) => React.ReactNode;
}): React.JSX.Element {
    const { rows, onChange } = props;
    return (
        <Stack spacing={2}>
            {rows.map((row, index) => (
                <Paper
                    key={index}
                    variant="outlined"
                    sx={{ p: 1.5 }}
                >
                    <Stack spacing={1.5}>
                        {props.children(row, index)}
                        <RowActions
                            index={index}
                            count={rows.length}
                            onMoveUp={() => onChange(moveInArray(rows, index, index - 1))}
                            onMoveDown={() => onChange(moveInArray(rows, index, index + 1))}
                            onDelete={() => onChange(rows.filter((_row, i) => i !== index))}
                        />
                    </Stack>
                </Paper>
            ))}
            <Box>
                <Button
                    variant="outlined"
                    startIcon={<AddIcon />}
                    onClick={() => onChange([...rows, props.newRow])}
                >
                    {props.addLabel}
                </Button>
            </Box>
        </Stack>
    );
}

import React, { useEffect, useRef, useState } from "react";
import { Box, Button, Checkbox, FormControlLabel, Paper, Stack, TextField } from "@mui/material";
import { I18n } from "@iobroker/gui-components";
import { moveItem, parseInputValue, toInputString } from "../../utils/value";
import { isPlainObject, sameValue } from "./editorUtils";
import { RowActions } from "./RowActions";

interface MapRow {
    leftText: string;
    rightText: string;
    isSimpleValue: boolean;
}

interface MapEntry {
    left: any;
    right: any;
}

interface MapParameters {
    mappings: MapEntry[];
}

function parseMapRows(value: any): MapRow[] {
    const mappings =
        isPlainObject(value) && Array.isArray(value.mappings) ? (value.mappings as any[]) : [];

    return mappings.map((entry: any): MapRow => {
        const leftIsObject = entry !== null && entry.left !== null && typeof entry.left === "object";
        return {
            leftText: leftIsObject ? JSON.stringify(entry.left) : toInputString(entry?.left),
            rightText: toInputString(entry?.right),
            isSimpleValue: !leftIsObject,
        };
    });
}

function safeJsonParse(text: string): any {
    try {
        return JSON.parse(text);
    } catch {
        return text;
    }
}

function buildMapValue(rows: MapRow[]): MapParameters {
    return {
        mappings: rows.map(
            (row): MapEntry => ({
                left: row.isSimpleValue
                    ? row.leftText === ""
                        ? undefined
                        : row.leftText
                    : safeJsonParse(row.leftText),
                right: parseInputValue(row.rightText),
            }),
        ),
    };
}

export interface MapEditorProps {
    value: any;
    onChange: (value: any) => void;
}

export function MapEditor(props: MapEditorProps): React.JSX.Element {
    const { value, onChange } = props;
    const [rows, setRows] = useState<MapRow[]>(() => parseMapRows(value));
    const lastEmitted = useRef<MapParameters | null>(null);

    useEffect(() => {
        if (lastEmitted.current !== null && sameValue(value, lastEmitted.current)) {
            return;
        }
        lastEmitted.current = null;
        setRows(parseMapRows(value));
    }, [value]);

    const emit = (nextRows: MapRow[]): void => {
        const nextValue = buildMapValue(nextRows);
        setRows(nextRows);
        lastEmitted.current = nextValue;
        onChange(nextValue);
    };

    const updateRow = (index: number, patch: Partial<MapRow>): void => {
        emit(rows.map((row, rowIndex) => (rowIndex === index ? { ...row, ...patch } : row)));
    };

    const addRow = (): void => {
        emit([...rows, { leftText: "", rightText: "", isSimpleValue: true }]);
    };

    const deleteRow = (index: number): void => {
        emit(rows.filter((_row, rowIndex) => rowIndex !== index));
    };

    const moveRow = (index: number, offset: number): void => {
        emit(moveItem(rows, index, index + offset));
    };

    return (
        <Stack spacing={2}>
            {rows.map((row, index) => (
                <Paper key={index} variant="outlined" sx={{ p: 1.5 }}>
                    <Stack spacing={1.5}>
                        <FormControlLabel
                            control={
                                <Checkbox
                                    checked={row.isSimpleValue}
                                    onChange={event =>
                                        updateRow(index, { isSimpleValue: event.target.checked })
                                    }
                                />
                            }
                            label={I18n.t("is simple value")}
                        />
                        <TextField
                            label={I18n.t("ioBroker Value")}
                            value={row.leftText}
                            onChange={event => updateRow(index, { leftText: event.target.value })}
                            fullWidth
                            size="small"
                        />
                        <TextField
                            label={I18n.t("HomeKit Value")}
                            value={row.rightText}
                            onChange={event => updateRow(index, { rightText: event.target.value })}
                            fullWidth
                            size="small"
                        />
                        <RowActions
                            index={index}
                            count={rows.length}
                            onMoveUp={() => moveRow(index, -1)}
                            onMoveDown={() => moveRow(index, 1)}
                            onDelete={() => deleteRow(index)}
                        />
                    </Stack>
                </Paper>
            ))}
            <Box>
                <Button variant="outlined" onClick={addRow}>
                    {I18n.t("add new mapping")}
                </Button>
            </Box>
        </Stack>
    );
}

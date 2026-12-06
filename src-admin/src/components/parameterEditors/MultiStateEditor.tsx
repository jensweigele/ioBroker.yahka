import React, { useEffect, useRef, useState } from "react";
import { Box, Button, Paper, Stack } from "@mui/material";
import { I18n } from "@iobroker/gui-components";
import { ObjectIdField } from "../common/ObjectIdField";
import { moveItem } from "../../utils/value";
import { RowActions } from "./RowActions";
import { sameValue } from "./editorUtils";

interface MultiStateParameter {
    readState?: string;
    writeState?: string;
    onlyAcknowledged?: boolean;
}

function isMultiStateParameter(value: any): value is MultiStateParameter {
    return value !== null && typeof value === "object" && "readState" in value;
}

function parseMultiState(value: any): MultiStateParameter[] {
    if (Array.isArray(value)) {
        return value.filter(isMultiStateParameter);
    }
    if (typeof value === "string") {
        return [{ readState: value }];
    }
    return [];
}

export interface MultiStateEditorProps {
    value: any;
    onChange: (value: any) => void;
}

export function MultiStateEditor(props: MultiStateEditorProps): React.JSX.Element {
    const { value, onChange } = props;
    const [rows, setRows] = useState<MultiStateParameter[]>(() => parseMultiState(value));
    const lastEmitted = useRef<MultiStateParameter[] | null>(null);

    useEffect(() => {
        if (lastEmitted.current !== null && sameValue(value, lastEmitted.current)) {
            return;
        }
        lastEmitted.current = null;
        setRows(parseMultiState(value));
    }, [value]);

    const emit = (nextRows: MultiStateParameter[]): void => {
        setRows(nextRows);
        lastEmitted.current = nextRows;
        onChange(nextRows);
    };

    const updateRow = (index: number, patch: Partial<MultiStateParameter>): void => {
        emit(rows.map((row, rowIndex) => (rowIndex === index ? { ...row, ...patch } : row)));
    };

    const addRow = (): void => {
        emit([...rows, { readState: undefined, writeState: undefined }]);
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
                        <ObjectIdField
                            label={I18n.t("Read")}
                            value={row.readState}
                            onChange={readState => updateRow(index, { readState })}
                        />
                        <ObjectIdField
                            label={I18n.t("Write")}
                            value={row.writeState}
                            helperText={I18n.t("leave empty to use read-state")}
                            onChange={writeState => updateRow(index, { writeState })}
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
                    {I18n.t("Add new state")}
                </Button>
            </Box>
        </Stack>
    );
}

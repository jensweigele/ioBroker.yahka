import type React from "react";
import { useEffect, useRef, useState } from "react";
import { Box, Checkbox, FormControlLabel } from "@mui/material";
import { t } from "../../i18n";
import { buildMap, editMapRow, parseMapRows, type IMapRow } from "../../lib/params";
import { sameValue } from "../../lib/value";
import { FieldTip } from "../help/FieldTip";
import { TextInput } from "../TextInput";
import { RowList } from "./RowList";
import type { EditorProps } from "./ConstEditor";

/** Edits the value table of a map conversion. Rows the user does not touch are stored exactly as before. */
export function MapEditor({ value, onChange }: EditorProps): React.JSX.Element {
    const [rows, setRows] = useState<IMapRow[]>(() => parseMapRows(value));
    const lastEmitted = useRef<unknown>(undefined);

    useEffect(() => {
        if (lastEmitted.current !== undefined && sameValue(value, lastEmitted.current)) {
            return;
        }
        lastEmitted.current = undefined;
        setRows(parseMapRows(value));
    }, [value]);

    const emit = (next: IMapRow[]): void => {
        const built = buildMap(next);
        setRows(next);
        lastEmitted.current = built;
        onChange(built);
    };
    const update = (index: number, patch: Partial<IMapRow>): void =>
        emit(rows.map((row, i) => (i === index ? editMapRow(row, patch) : row)));

    return (
        <RowList
            rows={rows}
            onChange={emit}
            addLabel={t("add new mapping")}
            newRow={{ leftText: "", rightText: "", isSimpleValue: true }}
        >
            {(row, index) => (
                <>
                    <Box sx={{ display: "flex", alignItems: "center" }}>
                        <FormControlLabel
                            control={
                                <Checkbox
                                    checked={row.isSimpleValue}
                                    onChange={event => update(index, { isSimpleValue: event.target.checked })}
                                />
                            }
                            label={t("is simple value")}
                        />
                        <FieldTip
                            id="mapSimple"
                            label={t("is simple value")}
                        />
                    </Box>
                    <TextInput
                        label={t("ioBroker Value")}
                        tip="mapIo"
                        value={row.leftText}
                        onChange={leftText => update(index, { leftText })}
                    />
                    <TextInput
                        label={t("HomeKit Value")}
                        tip="mapHk"
                        value={row.rightText}
                        onChange={rightText => update(index, { rightText })}
                    />
                </>
            )}
        </RowList>
    );
}

import type React from "react";
import { t } from "../../i18n";
import { buildMultiState, parseMultiState, type IMultiStateRow } from "../../lib/params";
import { ObjectIdField } from "../ObjectIdField";
import { RowList } from "./RowList";
import type { EditorProps } from "./ConstEditor";

/** Edits the states of a function that uses several. Stored settings without a field are kept. */
export function MultiStateEditor({ value, onChange }: EditorProps): React.JSX.Element {
    const rows = parseMultiState(value);
    const emit = (next: IMultiStateRow[]): void => onChange(buildMultiState(next));
    const update = (index: number, patch: Partial<IMultiStateRow>): void =>
        emit(rows.map((row, i) => (i === index ? { ...row, ...patch } : row)));

    return (
        <RowList
            rows={rows}
            onChange={emit}
            addLabel={t("Add new state")}
            newRow={{ readState: undefined, writeState: undefined }}
        >
            {(row, index) => (
                <>
                    <ObjectIdField
                        label={t("Read")}
                        tip="multiRead"
                        value={row.readState}
                        error={!row.readState}
                        helperText={
                            !row.readState ? t("Read state required; this row is ignored by the adapter") : undefined
                        }
                        onChange={readState => update(index, { readState })}
                    />
                    <ObjectIdField
                        label={t("Write")}
                        tip="multiWrite"
                        value={row.writeState}
                        onChange={writeState => update(index, { writeState })}
                    />
                </>
            )}
        </RowList>
    );
}

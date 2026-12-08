import React from "react";
import { Checkbox, FormControlLabel, Stack, TextField } from "@mui/material";
import { I18n } from "@iobroker/gui-components";
import { toInputString } from "../../utils/value";
import { isPlainObject, parseNumberInput } from "./editorUtils";
import { ObjectIdField } from "../common/ObjectIdField";

interface DimmerParameter {
    levelState?: string;
    restoreToPreviousLevel?: boolean;
    defaultSwitchOnLevel?: number;
}

function parseDimmerValue(value: any): DimmerParameter | undefined {
    return isPlainObject(value) && "levelState" in value ? (value as DimmerParameter) : undefined;
}

export interface HomematicDimmerEditorProps {
    value: any;
    onChange: (value: any) => void;
    showExtended: boolean;
}

export function HomematicDimmerEditor(props: HomematicDimmerEditorProps): React.JSX.Element {
    const { value, onChange, showExtended } = props;
    const current = parseDimmerValue(value);

    const build = (patch: Partial<DimmerParameter>): DimmerParameter => {
        const result: DimmerParameter = { levelState: current?.levelState };
        if (showExtended) {
            result.restoreToPreviousLevel = current?.restoreToPreviousLevel ?? false;
            result.defaultSwitchOnLevel = current?.defaultSwitchOnLevel;
        }
        return { ...result, ...patch };
    };

    return (
        <Stack spacing={2}>
            <ObjectIdField
                label={I18n.t("Level Datapoint")}
                value={current?.levelState}
                onChange={levelState => onChange(build({ levelState }))}
            />
            {showExtended ? (
                <>
                    <FormControlLabel
                        control={
                            <Checkbox
                                checked={Boolean(current?.restoreToPreviousLevel)}
                                onChange={event =>
                                    onChange(
                                        build({ restoreToPreviousLevel: event.target.checked }),
                                    )
                                }
                            />
                        }
                        label={I18n.t("Restore level on switch on")}
                    />
                    <TextField
                        label={I18n.t("Default level on switch on")}
                        type="number"
                        value={toInputString(current?.defaultSwitchOnLevel)}
                        onChange={event =>
                            onChange(build({ defaultSwitchOnLevel: parseNumberInput(event.target.value) }))
                        }
                        fullWidth
                        size="small"
                    />
                </>
            ) : null}
        </Stack>
    );
}

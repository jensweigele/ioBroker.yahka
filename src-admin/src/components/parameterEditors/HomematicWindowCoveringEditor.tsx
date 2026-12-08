import React from "react";
import { Stack } from "@mui/material";
import { I18n } from "@iobroker/gui-components";
import { toInputString } from "../../utils/value";
import { ObjectIdField } from "../common/ObjectIdField";

interface CoveringValue {
    level?: string;
    working?: string;
}

function parseCoveringValue(value: any): CoveringValue {
    if (typeof value === "string") {
        return { level: value };
    }
    if (Array.isArray(value)) {
        return {
            level: value.length >= 1 && value[0] !== undefined && value[0] !== null
                ? toInputString(value[0])
                : undefined,
            working: value.length >= 2 && value[1] !== undefined && value[1] !== null
                ? toInputString(value[1])
                : undefined,
        };
    }
    return {};
}

export interface HomematicWindowCoveringEditorProps {
    value: any;
    onChange: (value: any) => void;
}

export function HomematicWindowCoveringEditor(
    props: HomematicWindowCoveringEditorProps,
): React.JSX.Element {
    const { value, onChange } = props;
    const current = parseCoveringValue(value);

    const updateLevel = (level: string | undefined): void => {
        const result: string[] = [level ?? ""];
        if (current.working) {
            result.push(current.working);
        }
        onChange(result);
    };

    const updateWorking = (working: string | undefined): void => {
        const result: string[] = [current.level ?? ""];
        if (working) {
            result.push(working);
        }
        onChange(result);
    };

    return (
        <Stack spacing={2}>
            <ObjectIdField
                label={I18n.t("Level Datapoint")}
                value={current.level}
                onChange={updateLevel}
            />
            <ObjectIdField
                label={I18n.t("Working Datapoint")}
                value={current.working}
                onChange={updateWorking}
            />
        </Stack>
    );
}

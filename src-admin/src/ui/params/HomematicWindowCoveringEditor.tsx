import type React from "react";
import { Stack } from "@mui/material";
import { t } from "../../i18n";
import { buildCovering, parseCovering } from "../../lib/params";
import { ObjectIdField } from "../ObjectIdField";
import type { EditorProps } from "./ConstEditor";

export function HomematicWindowCoveringEditor({ value, onChange }: EditorProps): React.JSX.Element {
    const current = parseCovering(value);
    return (
        <Stack spacing={2}>
            <ObjectIdField
                label={t("Level Datapoint")}
                tip="coveringLevel"
                value={current.level}
                onChange={level => onChange(buildCovering(level, current.working))}
            />
            <ObjectIdField
                label={t("Working Datapoint")}
                tip="coveringWorking"
                value={current.working}
                onChange={working => onChange(buildCovering(current.level, working))}
            />
        </Stack>
    );
}

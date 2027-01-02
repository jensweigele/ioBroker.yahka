import type React from "react";
import { Box, Checkbox, FormControlLabel, Stack } from "@mui/material";
import { t } from "../../i18n";
import { buildDimmer, parseDimmer } from "../../lib/params";
import { parseInputValue } from "../../lib/value";
import { FieldTip } from "../help/FieldTip";
import { TextInput } from "../TextInput";
import { ObjectIdField } from "../ObjectIdField";
import type { EditorProps } from "./ConstEditor";

export function HomematicDimmerEditor({
    value,
    onChange,
    showExtended,
}: EditorProps & { showExtended: boolean }): React.JSX.Element {
    const current = parseDimmer(value);
    return (
        <Stack spacing={2}>
            <ObjectIdField
                label={t("Level Datapoint")}
                tip="levelState"
                value={current?.levelState}
                onChange={levelState => onChange(buildDimmer(current, { levelState }, showExtended))}
            />
            {showExtended ? (
                <>
                    <Box sx={{ display: "flex", alignItems: "center" }}>
                        <FormControlLabel
                            control={
                                <Checkbox
                                    checked={Boolean(current?.restoreToPreviousLevel)}
                                    onChange={event =>
                                        onChange(
                                            buildDimmer(
                                                current,
                                                { restoreToPreviousLevel: event.target.checked },
                                                showExtended,
                                            ),
                                        )
                                    }
                                />
                            }
                            label={t("Restore level on switch on")}
                        />
                        <FieldTip
                            id="restoreLevel"
                            label={t("Restore level on switch on")}
                        />
                    </Box>
                    <TextInput
                        label={t("Default level on switch on")}
                        tip="defaultLevel"
                        type="number"
                        value={current?.defaultSwitchOnLevel}
                        onChange={text => {
                            const parsed = parseInputValue(text);
                            onChange(
                                buildDimmer(
                                    current,
                                    { defaultSwitchOnLevel: typeof parsed === "number" ? parsed : undefined },
                                    showExtended,
                                ),
                            );
                        }}
                    />
                </>
            ) : null}
        </Stack>
    );
}

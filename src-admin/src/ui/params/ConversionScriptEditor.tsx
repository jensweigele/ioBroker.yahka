import type React from "react";
import { useState } from "react";
import { Box, Stack, Typography } from "@mui/material";
import { InfoTip } from "../help/InfoTip";
import { t } from "../../i18n";
import { buildScript, parseScale, type ScriptKey } from "../../lib/params";
import { parseInputValue, sameValue, toInputString } from "../../lib/value";
import { CodeFrame } from "./CodeFrame";
import type { EditorProps } from "./ConstEditor";

export function ConversionScriptEditor({
    value,
    onChange,
    availability,
}: EditorProps & {
    /** the availability conversion: only the "to HomeKit" script has an effect, with its own explanation */
    availability?: boolean;
}): React.JSX.Element {
    // same tolerance as the scale editor: an object, or a JSON string of an object
    const current = parseScale(value);
    // The stored value is numeric for numeric text ("1 " is stored as 1, "" as undefined). The draft keeps what was
    // typed so that whitespace and empty text do not snap back while typing; the stored value is unchanged.
    // `over` is the value the text was typed over: until the write arrives the typed text stays in the field.
    const [drafts, setDrafts] = useState<Partial<Record<ScriptKey, { text: string; over?: { value: unknown } }>>>({});
    const [seen, setSeen] = useState(value);
    if (seen !== value) {
        setSeen(value);
        setDrafts(previous =>
            Object.fromEntries(Object.entries(previous).map(([key, draft]) => [key, { text: draft.text }])),
        );
    }
    const shown = (key: ScriptKey): string => {
        const draft = drafts[key];
        return draft !== undefined && (draft.over || sameValue(parseInputValue(draft.text), current[key]))
            ? draft.text
            : toInputString(current[key]);
    };
    const field = (key: ScriptKey, label: string, tip: string): React.JSX.Element => (
        <Box>
            <Stack
                direction="row"
                sx={{ alignItems: "center", mb: 0.5 }}
            >
                <Typography
                    variant="subtitle2"
                    component="div"
                >
                    {label}
                </Typography>
                <InfoTip
                    text={tip}
                    title={label}
                    testId={`yahka-tip-script-${key}`}
                />
            </Stack>
            <CodeFrame
                label={label}
                value={shown(key)}
                onChange={text => {
                    setDrafts(d => ({ ...d, [key]: { text, over: { value } } }));
                    onChange(buildScript(current, key, text));
                }}
            />
        </Box>
    );
    return (
        <Stack spacing={2}>
            <Typography
                variant="caption"
                component="div"
                color="text.secondary"
            >
                {availability
                    ? t("yahka.script.availabilityHint")
                    : t('Explanation: use the variable "value" to access the source value. Example: return value * 2;')}
            </Typography>
            {field(
                "toHomeKit",
                t("yahka.script.toHomeKit"),
                availability ? t("yahka.script.tipAvailability") : t("yahka.script.tipToHomeKit"),
            )}
            {availability ? null : field("toIOBroker", t("yahka.script.toIOBroker"), t("yahka.script.tipToIOBroker"))}
        </Stack>
    );
}

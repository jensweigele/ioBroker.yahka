import React from "react";
import { Box, Stack, TextField, Typography } from "@mui/material";
import { I18n } from "@iobroker/gui-components";
import { parseInputValue, toInputString } from "../../utils/value";
import { isPlainObject } from "./editorUtils";

type ScriptKey = "toHomeKit" | "toIOBroker";

function parseScriptValue(value: any): Record<string, any> {
    return isPlainObject(value) ? value : {};
}

const codeEditorSlotProps = { htmlInput: { className: "code-editor" } };

export interface ConversionScriptEditorProps {
    value: any;
    onChange: (value: any) => void;
}

export function ConversionScriptEditor(props: ConversionScriptEditorProps): React.JSX.Element {
    const { value, onChange } = props;
    const current = parseScriptValue(value);

    const update = (key: ScriptKey, text: string): void => {
        const texts: Record<ScriptKey, string> = {
            toHomeKit: toInputString(current.toHomeKit),
            toIOBroker: toInputString(current.toIOBroker),
        };
        texts[key] = text;

        onChange({
            toHomeKit: parseInputValue(texts.toHomeKit),
            toIOBroker: parseInputValue(texts.toIOBroker),
        });
    };

    return (
        <Stack spacing={2}>
            <Typography
                variant="caption"
                component="div"
                color="text.secondary"
                dangerouslySetInnerHTML={{ __html: I18n.t("EXPLANATION_SCRIPT_CONVERT") }}
            />
            <Box>
                <Typography variant="body2" component="div" sx={{ fontFamily: "monospace" }}>
                    function(value) {"{"}
                </Typography>
                <TextField
                    label={I18n.t("To HomeKit")}
                    value={toInputString(current.toHomeKit)}
                    onChange={event => update("toHomeKit", event.target.value)}
                    multiline
                    minRows={4}
                    fullWidth
                    size="small"
                    slotProps={codeEditorSlotProps}
                />
                <Typography variant="body2" component="div" sx={{ fontFamily: "monospace" }}>
                    {"}"}
                </Typography>
            </Box>
            <Box>
                <Typography variant="body2" component="div" sx={{ fontFamily: "monospace" }}>
                    function(value) {"{"}
                </Typography>
                <TextField
                    label={I18n.t("To IOBroker")}
                    value={toInputString(current.toIOBroker)}
                    onChange={event => update("toIOBroker", event.target.value)}
                    multiline
                    minRows={4}
                    fullWidth
                    size="small"
                    slotProps={codeEditorSlotProps}
                />
                <Typography variant="body2" component="div" sx={{ fontFamily: "monospace" }}>
                    {"}"}
                </Typography>
            </Box>
        </Stack>
    );
}

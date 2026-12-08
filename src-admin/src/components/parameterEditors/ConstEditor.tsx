import React from "react";
import { Box, TextField } from "@mui/material";
import { I18n } from "@iobroker/gui-components";
import { parseInputValue, toInputString } from "../../utils/value";

export interface ConstEditorProps {
    value: any;
    onChange: (value: any) => void;
}

export function ConstEditor(props: ConstEditorProps): React.JSX.Element {
    const { value, onChange } = props;

    return (
        <Box>
            <TextField
                label={I18n.t("Value")}
                value={toInputString(value)}
                onChange={event => onChange(parseInputValue(event.target.value))}
                fullWidth
                size="small"
            />
        </Box>
    );
}

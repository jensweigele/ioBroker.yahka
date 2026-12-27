import type React from "react";
import { MenuItem, TextField } from "@mui/material";
import { t } from "../../i18n";

export interface IFolderChoice {
    path: string[];
    depth: number;
    label: string;
}

/** Turns a folder into a value for the select. */
export const pathKey = (path: readonly string[]): string => JSON.stringify(path);

/** Turns the value of the select back into a folder. */
export function parsePathKey(key: string): string[] {
    try {
        const parsed: unknown = JSON.parse(key);
        return Array.isArray(parsed) ? parsed.map(String) : [];
    } catch {
        return [];
    }
}

/** Lets the user choose a folder, or none. */
export function FolderSelect(props: {
    label: string;
    value: string;
    choices: readonly IFolderChoice[];
    onChange: (key: string) => void;
    testId: string;
}): React.JSX.Element {
    return (
        <TextField
            select
            fullWidth
            variant="standard"
            label={props.label}
            value={props.value}
            onChange={event => props.onChange(event.target.value)}
            slotProps={{ htmlInput: { "data-testid": props.testId } }}
        >
            <MenuItem value={pathKey([])}>{t("yahka.tree.topLevel")}</MenuItem>
            {props.choices.map(choice => (
                <MenuItem
                    key={pathKey(choice.path)}
                    value={pathKey(choice.path)}
                    sx={{ pl: 2 + choice.depth * 2 }}
                >
                    {choice.label}
                </MenuItem>
            ))}
        </TextField>
    );
}

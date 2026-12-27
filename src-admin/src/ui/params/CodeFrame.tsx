import type React from "react";
import { useId } from "react";
import { Box, Typography } from "@mui/material";
import { t } from "../../i18n";
import { CodeBody } from "./CodeBody";
import { CODE_TEXT } from "./codeText";
import { syntaxHint } from "./syntaxHint";

export interface CodeFrameProps {
    /** accessible name of the editable body */
    label: string;
    value: string;
    onChange: (value: string) => void;
}

/** Shows that the user writes the inside of a function: `function (value) {` above and `}` below the editor. */
export function CodeFrame({ label, value, onChange }: CodeFrameProps): React.JSX.Element {
    const hintId = useId();
    const tabHintId = useId();
    const hint = syntaxHint(value);
    const lines = value.split("\n").length;

    const gutter = {
        px: 1,
        color: "text.secondary", // text.disabled is below 4.5:1 on the gutter background
        textAlign: "right",
        userSelect: "none",
        bgcolor: "action.hover",
    } as const;
    const fixed = { px: 1, color: "text.secondary", userSelect: "none" } as const;
    const numbers = Array.from({ length: lines }, (_, i) => i + 2).join("\n");
    return (
        <Box
            sx={{ border: 1, borderColor: "divider", borderRadius: 1, overflow: "hidden", bgcolor: "background.paper" }}
        >
            <Box sx={{ display: "grid", gridTemplateColumns: "auto minmax(0,1fr)", ...CODE_TEXT }}>
                <Box
                    aria-hidden
                    sx={gutter}
                >
                    1
                </Box>
                <Box sx={fixed}>function (value) {"{"}</Box>
                <Box
                    aria-hidden
                    data-testid="yahka-code-gutter"
                    sx={{ ...gutter, borderTop: 1, borderBottom: 1, borderColor: "divider" }}
                >
                    {numbers}
                </Box>
                <CodeBody
                    label={label}
                    value={value}
                    onChange={onChange}
                    describedBy={hint ? `${tabHintId} ${hintId}` : tabHintId}
                />
                <Box
                    aria-hidden
                    sx={gutter}
                >
                    {lines + 2}
                </Box>
                <Box sx={fixed}>{"}"}</Box>
            </Box>
            <Box
                id={tabHintId}
                sx={{
                    position: "absolute",
                    width: 1,
                    height: 1,
                    overflow: "hidden",
                    clip: "rect(0 0 0 0)",
                    whiteSpace: "nowrap",
                }}
            >
                {t("yahka.script.tabHint")}
            </Box>
            {hint ? (
                <Typography
                    variant="caption"
                    component="div"
                    id={hintId}
                    color="text.secondary"
                    sx={{ px: 1, py: 0.5, borderLeft: 3, borderColor: "warning.main" }}
                >
                    {t("yahka.script.syntaxError", { message: hint })}
                </Typography>
            ) : null}
        </Box>
    );
}

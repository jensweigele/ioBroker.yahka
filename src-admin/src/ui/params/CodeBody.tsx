// The editable body of the code frame: a textarea over its highlighted copy.
import type React from "react";
import { useRef } from "react";
import { Box, useTheme } from "@mui/material";
import { CODE_TEXT, LINE_HEIGHT } from "./codeText";
import { CODE_COLORS, tokenize } from "./highlight";
import { useTabKey } from "./useTabKey";

/** A small code editor with colours, for conversion scripts. */
export function CodeBody({
    label,
    value,
    onChange,
    describedBy,
}: {
    /** accessible name of the textarea */
    label: string;
    value: string;
    onChange: (value: string) => void;
    describedBy: string;
}): React.JSX.Element {
    const theme = useTheme();
    const area = useRef<HTMLTextAreaElement>(null);
    const { onKeyDown, onFocus } = useTabKey(area, value, onChange);
    const p = theme.palette;
    const code = CODE_COLORS[p.mode === "dark" ? "dark" : "light"];
    return (
        <Box sx={{ overflowX: "auto", borderTop: 1, borderBottom: 1, borderColor: "divider", display: "grid" }}>
            <Box
                component="pre"
                aria-hidden
                data-testid="yahka-code-highlight"
                sx={{
                    ...CODE_TEXT,
                    gridArea: "1 / 1",
                    px: 1,
                    pr: 3,
                    minHeight: `${4 * LINE_HEIGHT}em`,
                    pointerEvents: "none",
                    color: "text.primary",
                    "& .tok-comment": { color: p.text.secondary, fontStyle: "italic" },
                    "& .tok-string": { color: code.string },
                    "& .tok-regex": { color: code.regex },
                    "& .tok-number": { color: code.number },
                    "& .tok-keyword": { color: code.keyword },
                    "& .tok-param": { color: code.param },
                }}
            >
                {tokenize(value).map((token, i) =>
                    token.type === "plain" ? (
                        token.text
                    ) : (
                        <span
                            key={i}
                            className={`tok-${token.type}`}
                        >
                            {token.text}
                        </span>
                    ),
                )}
                {"\n"}
            </Box>
            <Box
                component="textarea"
                ref={area}
                value={value}
                onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => onChange(e.target.value)}
                onKeyDown={onKeyDown}
                aria-label={label}
                aria-describedby={describedBy}
                onFocus={onFocus}
                spellCheck={false}
                wrap="off"
                autoCapitalize="off"
                autoCorrect="off"
                sx={{
                    ...CODE_TEXT,
                    gridArea: "1 / 1",
                    px: 1,
                    pr: 3,
                    width: "100%",
                    height: "100%",
                    boxSizing: "border-box",
                    border: 0,
                    outline: 0,
                    resize: "none",
                    overflow: "hidden",
                    background: "transparent",
                    color: "transparent",
                    caretColor: p.text.primary,
                    "&::selection": { backgroundColor: p.action.selected, color: "transparent" },
                    "&:focus-visible": { boxShadow: `inset 0 0 0 1px ${p.primary.main}` },
                }}
            />
        </Box>
    );
}

// The metrics of the code editor: the highlighting and the textarea above it must match exactly.
const FONT = '"Roboto Mono", Menlo, Consolas, "DejaVu Sans Mono", monospace';
export const LINE_HEIGHT = 1.5;

export const CODE_TEXT = {
    fontFamily: FONT,
    fontSize: 13,
    lineHeight: LINE_HEIGHT,
    margin: 0,
    padding: 0,
    whiteSpace: "pre",
    letterSpacing: 0,
    wordSpacing: 0,
    fontWeight: 400,
    textIndent: 0,
    textTransform: "none",
    fontVariantLigatures: "none",
    tabSize: 2,
} as const;

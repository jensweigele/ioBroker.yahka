// A small JavaScript tokenizer for the conversion script body. Own code, no third-party licence.
// It only classifies text for colouring; it never evaluates anything. The tokens always concatenate to the input
// (nothing is dropped or changed), so the highlighted overlay has exactly the width of the text under it.

export type TokenType = "comment" | "string" | "regex" | "number" | "keyword" | "param" | "plain";

/** Colours of the code editor. Fixed, because the colours of the themes are too pale for text. */
export const CODE_COLORS = {
    light: { keyword: "#0b5cad", string: "#1b6b24", regex: "#7b2d8e", number: "#a64100", param: "#006080" },
    dark: { keyword: "#6cb8f7", string: "#81c784", regex: "#c3a6f0", number: "#ffb74d", param: "#4fc3f7" },
} as const;

export interface IToken {
    type: TokenType;
    text: string;
}

const KEYWORDS = new Set(
    (
        "async await break case catch class const continue debugger default delete do else export extends finally " +
        "for function if import in instanceof let new of return static super switch this throw try typeof var void " +
        "while with yield true false null undefined NaN Infinity"
    ).split(" "),
);

const NUMBER = /^(?:0[xX][\da-fA-F]+|0[bB][01]+|0[oO][0-7]+|(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)n?/;
const IDENT = /^[\p{L}_$][\p{L}\p{N}_$]*/u;

/** end index (exclusive) of a quoted string or template starting at `start`; an unterminated one runs to the end */
function endOfQuoted(src: string, start: number): number {
    const quote = src[start];
    let i = start + 1;
    while (i < src.length) {
        const c = src[i];
        if (c === "\\") {
            i += 2;
        } else if (c === quote) {
            return i + 1;
        } else if (c === "\n" && quote !== "`") {
            return i; // a plain string ends at the line end
        } else {
            i++;
        }
    }
    return src.length;
}

/** end index of a regex literal starting at `start`, or -1 when the line has no closing slash */
function endOfRegex(src: string, start: number): number {
    let i = start + 1;
    let inClass = false;
    // bounded look-ahead keeps pathological input (many unterminated "/[") linear
    const stop = Math.min(src.length, start + 128);
    while (i < stop && src[i] !== "\n") {
        const c = src[i];
        if (c === "\\") {
            i++;
            if (src[i] === "\n") {
                return -1; // an escape never continues past the line end
            }
        } else if (c === "[") {
            inClass = true;
        } else if (c === "]") {
            inClass = false;
        } else if (c === "/" && !inClass) {
            i++;
            while (i < src.length && /[a-z]/i.test(src[i])) {
                i++;
            }
            return i;
        }
        i++;
    }
    return -1;
}

/** Splits a script into parts to colour them in the editor. Never runs it. */
export function tokenize(src: string): IToken[] {
    const tokens: IToken[] = [];
    let plainStart = 0;
    // can a "/" here be a division? Yes after a value (identifier, number, closing bracket)
    let afterValue = false;
    let i = 0;
    const push = (type: TokenType, end: number): void => {
        if (plainStart < i) {
            tokens.push({ type: "plain", text: src.slice(plainStart, i) });
        }
        tokens.push({ type, text: src.slice(i, end) });
        i = end;
        plainStart = end;
    };
    while (i < src.length) {
        const c = src[i];
        const next = src[i + 1];
        if (c === "/" && next === "/") {
            const nl = src.indexOf("\n", i);
            push("comment", nl < 0 ? src.length : nl);
            continue;
        }
        if (c === "/" && next === "*") {
            const close = src.indexOf("*/", i + 2);
            push("comment", close < 0 ? src.length : close + 2);
            afterValue = false;
            continue;
        }
        if (c === '"' || c === "'" || c === "`") {
            push("string", endOfQuoted(src, i));
            afterValue = true;
            continue;
        }
        if (c === "/" && !afterValue) {
            const end = endOfRegex(src, i);
            if (end > 0) {
                push("regex", end);
                afterValue = true;
                continue;
            }
        }
        const rest = /[\d.]/.test(c) ? NUMBER.exec(src.slice(i, i + 40)) : null;
        if (rest && !(i > 0 && /[\p{L}\p{N}_$]/u.test(src[i - 1]))) {
            push("number", i + rest[0].length);
            afterValue = true;
            continue;
        }
        const ident = IDENT.exec(src.slice(i, i + 80));
        if (ident) {
            const word = ident[0];
            // a property name after "." is never a keyword
            const isProp = src[i - 1] === ".";
            if (!isProp && KEYWORDS.has(word)) {
                push("keyword", i + word.length);
                afterValue = word === "true" || word === "false" || word === "null" || word === "this";
            } else if (!isProp && word === "value") {
                push("param", i + word.length);
                afterValue = true;
            } else {
                i += word.length;
                afterValue = true;
            }
            continue;
        }
        if (!/\s/.test(c)) {
            afterValue = c === ")" || c === "]" || c === "}";
        }
        i++;
    }
    if (plainStart < src.length) {
        tokens.push({ type: "plain", text: src.slice(plainStart) });
    }
    return tokens;
}

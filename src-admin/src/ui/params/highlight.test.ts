// @vitest-environment node
import { describe, expect, it } from "vitest";
import { tokenize } from "./highlight";

const typed = (src: string): string[] =>
    tokenize(src)
        .filter(t => t.type !== "plain")
        .map(t => `${t.type}:${t.text}`);

describe("script tokenizer", () => {
    it("never loses or changes text", () => {
        for (const src of [
            "",
            "return value * 2;",
            "a /* x",
            "'unterminated\nnext",
            "`a${b}",
            "x = /re[/]/g; y = a / b / c",
            "€ ü 0x1F 1e5",
        ]) {
            expect(
                tokenize(src)
                    .map(t => t.text)
                    .join(""),
            ).toBe(src);
        }
    });
    it("keywords, value, numbers", () => {
        expect(typed("return value * 2.5;")).toEqual(["keyword:return", "param:value", "number:2.5"]);
    });
    it("keywords inside strings stay strings", () => {
        expect(typed(`return "if value return" + 'a // b';`)).toEqual([
            "keyword:return",
            'string:"if value return"',
            "string:'a // b'",
        ]);
        expect(typed('"a\\"b return"')).toEqual(['string:"a\\"b return"']);
    });
    it("comments", () => {
        expect(typed('a; // return "x"\nreturn 1;')).toEqual(['comment:// return "x"', "keyword:return", "number:1"]);
        expect(typed("/* open if")).toEqual(["comment:/* open if"]);
    });
    it("a division is not a regex", () => {
        expect(typed("x = a / b / c")).toEqual([]);
        expect(typed("(a) / 2 / 1")).toEqual(["number:2", "number:1"]);
    });
    it("an unterminated string ends at the line end", () => {
        expect(typed("'abc\nreturn")).toEqual(["string:'abc", "keyword:return"]);
    });
});

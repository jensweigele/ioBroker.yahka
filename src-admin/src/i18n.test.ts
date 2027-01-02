import { I18n } from "@iobroker/gui-components";
import { afterEach, describe, expect, it, vi } from "vitest";
import { t, translations } from "./i18n";

function lang(code: string | undefined): void {
    vi.spyOn(I18n, "getLanguage").mockReturnValue(code);
}

afterEach(() => {
    vi.restoreAllMocks();
});

describe("t()", () => {
    const key = Object.keys(translations.en).find(k => translations.de[k] !== translations.en[k])!;

    it("uses the current language", () => {
        lang("de");
        expect(t(key)).toBe(translations.de[key]);
    });

    it("fills %s positionally", () => {
        expect(t("%s/%s", "a", 1)).toBe("a/1");
    });
});

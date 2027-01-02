import { Theme as AdminTheme } from "@iobroker/gui-components";
import { styles as objectBrowser } from "@iobroker/gui-components/build/Components/ObjectBrowser/styles";
import { alpha, decomposeColor, type Theme } from "@mui/material/styles";
import { describe, expect, it } from "vitest";
import { DIMMED, accentColor, statusTextColor } from "./contrast";
import { rowColors } from "./nav/navRowSx";

// WCAG 2.x contrast of the hard-coded and derived colours of the UI against the admin themes.

type Rgb = [number, number, number];

function parts(color: string): [number, number, number, number] {
    const v = decomposeColor(color).values as number[];
    return [v[0], v[1], v[2], v[3] ?? 1];
}

/** a colour drawn over an opaque base */
function flatten(color: string, base: Rgb): Rgb {
    const [r, g, b, a] = parts(color);
    return [r * a + base[0] * (1 - a), g * a + base[1] * (1 - a), b * a + base[2] * (1 - a)];
}
function luminance(rgb: Rgb): number {
    const [r, g, b] = rgb.map(v => {
        const c = v / 255;
        return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** contrast of `fg` on `bg`; translucent colours are composed over `base` (the page paper) */
function ratio(fg: string | Rgb, bg: string | Rgb, base: Rgb = [255, 255, 255]): number {
    const bgRgb = typeof bg === "string" ? flatten(bg, base) : bg;
    const fgRgb = typeof fg === "string" ? flatten(fg, bgRgb) : fg;
    const [hi, lo] = [luminance(fgRgb), luminance(bgRgb)].sort((a, b) => b - a);
    return (hi + 0.05) / (lo + 0.05);
}
const rgbOf = (color: string): Rgb => flatten(color, [255, 255, 255]).map(Math.round) as Rgb;

const THEMES = ["light", "dark", "colored", "blue", "modernLight", "modernDark"] as const;
const themes = THEMES.map(name => [name, AdminTheme(name) as Theme] as const);

const TEXT = 4.5;
const GRAPHIC = 3;

describe.each(themes)('contrast on the admin theme "%s"', (_name, theme) => {
    const p = theme.palette;
    const paper = rgbOf(p.background.paper);
    const base = rgbOf(p.background.default);

    // White on the accent colour is below 4.5:1 in some themes. The row must look like admin's own, so it is compared
    // with the object browser and not with the limit.
    it("nav tree: the selected row and the row under the pointer have the colours of the object browser", () => {
        const { selected, hover } = rowColors(theme);
        const admin = objectBrowser.itemSelected(theme) as Record<string, string>;
        const adminHover = (objectBrowser.tableRow(theme) as Record<string, any>)["&:hover"];
        expect(`${selected.bgcolor} !important`).toBe(admin.background);
        expect(`${selected.color} !important`).toBe(admin.color);
        expect(`${hover.bgcolor} !important`).toBe(adminHover.background);
        expect(hover.color).toBe(adminHover.color);
    });

    it("the colours that the page chooses itself are readable", () => {
        expect(ratio(alpha(p.text.primary, DIMMED), base)).toBeGreaterThanOrEqual(TEXT);
        expect(ratio(accentColor(theme), base)).toBeGreaterThanOrEqual(GRAPHIC);
        for (const color of ["success", "warning"] as const) {
            expect(ratio(statusTextColor(theme, color), paper), color).toBeGreaterThanOrEqual(TEXT);
        }
    });
});

// The look of a row of the tree in its states: selected, drop target, dragged. Sizes and colours are those of the
// object browser of admin (`tableRow` and `itemSelected` in ObjectBrowser/styles of gui-components).
import type { SystemStyleObject } from "@mui/system";
import { alpha, type Theme } from "@mui/material/styles";
import { Utils } from "@iobroker/gui-components";
import { accentColor } from "../contrast";
import type { NavRowViewProps } from "./NavRowView";

const ROW_HEIGHT = 32;

/** Colours of the selected row, the same as in ioBroker's object browser. */
export function rowColors(theme: Theme): Record<"selected" | "hover", { bgcolor: string; color: string }> {
    const { primary, mode } = theme.palette;
    const color = Utils.invertColor(primary.main, true);
    return {
        selected: { bgcolor: primary.main, color },
        hover: { bgcolor: mode === "dark" ? primary.dark : primary.light, color },
    };
}

export function navRowSx(
    theme: Theme,
    row: Pick<NavRowViewProps, "selected" | "hinted" | "dragging" | "inHintedFolder">,
): SystemStyleObject<Theme> {
    const { selected, hinted, dragging } = row;
    const colors = rowColors(theme);
    return {
        position: "relative",
        display: "flex",
        alignItems: "center",
        minHeight: ROW_HEIGHT,
        boxSizing: "border-box",
        pr: 0.25,
        fontSize: "1rem",
        cursor: "pointer",
        outline: "none",
        // the row being moved: dimmed, with a dashed accent outline (the card follows the pointer)
        ...(dragging
            ? { outline: `2px dashed ${accentColor(theme)}`, outlineOffset: -2, "& > *": { opacity: 0.55 } }
            : {}),
        color: selected ? colors.selected.color : "text.primary",
        bgcolor: selected
            ? colors.selected.bgcolor
            : hinted === "into"
              ? alpha(theme.palette.primary.main, 0.16)
              : row.inHintedFolder
                ? alpha(theme.palette.primary.main, 0.08)
                : undefined,
        boxShadow:
            [
                hinted === "into" ? `inset 0 0 0 1px ${accentColor(theme)}` : "",
                hinted === "before" ? `inset 0 3px 0 ${accentColor(theme)}` : "",
                hinted === "after" ? `inset 0 -3px 0 ${accentColor(theme)}` : "",
            ]
                .filter(Boolean)
                .join(", ") || undefined,
        "&:hover": selected || dragging ? undefined : colors.hover,
        "&:focus-visible": { outline: "2px solid currentColor", outlineOffset: -2 },
        "& .yahka-row-actions": { color: "inherit", opacity: selected ? 0.8 : 0, transition: "opacity 120ms" },
        "&:hover .yahka-row-actions, &:focus-within .yahka-row-actions": { opacity: 1 },
        "@media (hover: none)": { "& .yahka-row-actions": { opacity: 1 } },
    };
}

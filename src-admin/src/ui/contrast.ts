import type { Theme } from "@mui/material/styles";

// Colours that the MUI defaults leave below WCAG AA (4.5:1 text, 3:1 icons and focus rings) on the light admin
// themes. The dark themes pass with the defaults, so they stay untouched. Pinned by `contrast.test.ts`.

/** Accent colour that is still visible on the light themes, where the standard one is too pale. */
export function accentColor(theme: Theme): string {
    return theme.palette.mode === "light" ? theme.palette.primary.dark : theme.palette.primary.main;
}

/** Text colour for status chips that is still readable on the light themes. */
export function statusTextColor(theme: Theme, color: "success" | "warning"): string {
    return theme.palette.mode === "light" ? theme.darken(theme.palette[color].main, 0.4) : theme.palette[color].main;
}

/** Makes the warning icon readable on the light themes. */
export function alertSx(
    severity: "error" | "warning" | "info" | "success",
): { "& .MuiAlert-icon": { color: (theme: Theme) => string | undefined } } | undefined {
    return severity === "warning"
        ? {
              "& .MuiAlert-icon": {
                  color: (theme: Theme) =>
                      theme.palette.mode === "light" ? theme.darken(theme.palette.warning.main, 0.25) : undefined,
              },
          }
        : undefined;
}

/** How pale secondary texts and disabled entries are in the tree. */
export const DIMMED = 0.7;

/** How strongly the target of a drag lights up. */
export const SELECTED_ALPHA = 0.12;

/**
 * How transparent the dragged entry is, so that the rows below stay visible. Its text is not transparent, to stay
 * readable.
 */
export const DRAG_CARD_ALPHA = 0.85;

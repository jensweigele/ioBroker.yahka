// A vertical splitter between the nav and the editor. Pointer events with pointer capture (no HTML5 drag and drop);
// keyboard accessible as a WAI-ARIA "window splitter".
import type React from "react";
import { useRef, useState } from "react";
import { Box } from "@mui/material";
import { t } from "../../i18n";
import { accentColor } from "../contrast";

export const NAV_MIN = 240;
export const NAV_MAX = 640;
export const NAV_DEFAULT = 340;
const KEY = "yahka.navWidth";
const STEP = 16;
const BIG_STEP = 64;

/** Keeps the tree from getting too narrow or too wide. */
export const clampNavWidth = (value: number): number => Math.min(NAV_MAX, Math.max(NAV_MIN, Math.round(value)));

/** Reads the tree width the user last set in this browser. */
export function readNavWidth(): number {
    try {
        const raw = window.localStorage.getItem(KEY);
        const value = raw === null ? NaN : Number(raw);
        return Number.isFinite(value) ? clampNavWidth(value) : NAV_DEFAULT;
    } catch {
        return NAV_DEFAULT;
    }
}

function writeNavWidth(width: number): void {
    try {
        window.localStorage.setItem(KEY, String(width));
    } catch {
        // storage unavailable (private mode, blocked): the width just is not remembered
    }
}

/** The width of the tree, remembered per browser. */
export function useNavWidth(): [number, (width: number, persist?: boolean) => void] {
    const [width, setWidth] = useState(readNavWidth);
    const set = (next: number, persist = true): void => {
        const value = clampNavWidth(next);
        setWidth(value);
        if (persist) {
            writeNavWidth(value);
        }
    };
    return [width, set];
}

/** The line between tree and editor that changes the width of the tree. */
export function Splitter(props: {
    width: number;
    onChange: (width: number, persist?: boolean) => void;
}): React.JSX.Element {
    const { width, onChange } = props;
    const drag = useRef<{ x: number; width: number } | undefined>(undefined);
    const [active, setActive] = useState(false);
    return (
        <Box
            role="separator"
            aria-orientation="vertical"
            aria-label={t("yahka.tree.resizeNav")}
            aria-valuenow={width}
            aria-valuemin={NAV_MIN}
            aria-valuemax={NAV_MAX}
            tabIndex={0}
            data-testid="yahka-splitter"
            onPointerDown={event => {
                if (event.button !== 0) {
                    return;
                }
                event.currentTarget.setPointerCapture?.(event.pointerId);
                drag.current = { x: event.clientX, width };
                setActive(true);
                event.preventDefault();
            }}
            onPointerMove={event => {
                if (drag.current) {
                    onChange(drag.current.width + event.clientX - drag.current.x, false);
                }
            }}
            onPointerUp={event => {
                if (drag.current) {
                    onChange(drag.current.width + event.clientX - drag.current.x, true);
                    drag.current = undefined;
                    setActive(false);
                    event.currentTarget.releasePointerCapture?.(event.pointerId);
                }
            }}
            onPointerCancel={() => {
                if (drag.current) {
                    onChange(width, true);
                    drag.current = undefined;
                    setActive(false);
                }
            }}
            onKeyDown={event => {
                const step = event.shiftKey ? BIG_STEP : STEP;
                const next =
                    event.key === "ArrowLeft"
                        ? width - step
                        : event.key === "ArrowRight"
                          ? width + step
                          : event.key === "Home"
                            ? NAV_MIN
                            : event.key === "End"
                              ? NAV_MAX
                              : undefined;
                if (next !== undefined) {
                    event.preventDefault();
                    onChange(next, true);
                }
            }}
            sx={theme => ({
                display: { xs: "none", md: "flex" },
                justifyContent: "center",
                alignSelf: "stretch",
                width: 12,
                cursor: "col-resize",
                touchAction: "none",
                userSelect: "none",
                outline: "none",
                "&::before": {
                    content: '""',
                    width: active ? "3px" : "1px",
                    bgcolor: active ? accentColor(theme) : "divider",
                    transition: "background-color 120ms",
                },
                "&:hover::before, &:focus-visible::before": { width: "3px", bgcolor: accentColor(theme) },
            })}
        />
    );
}

import type React from "react";
import { useLayoutEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { Box, Typography } from "@mui/material";
import { alpha } from "@mui/material/styles";
import { t } from "../../i18n";
import { serviceLabel } from "../../lib/hapLabels";
import type { NavRow } from "../../lib/grouping";
import { DRAG_CARD_ALPHA, accentColor } from "../contrast";
import { rowIndent } from "./rowIndent";
import { DragIndicatorIcon } from "../icons";
import { rowFacts } from "./rowFacts";
import { rowIcon } from "./rowIcon";

/** the button of the row menu, which the card leaves out: the room between the marks and the grip (px) */
const MENU_ROOM = 24;

/** thickness of the insert line (px) */
const LINE = 4;
const Z_CARD = 2147483000;

let transparent: HTMLCanvasElement | undefined;

/** Hides the browser's own drag picture, because the page draws a better one. */
export function transparentDragImage(): HTMLElement | undefined {
    if (typeof document === "undefined") {
        return undefined;
    }
    if (!transparent || !transparent.isConnected) {
        transparent = document.createElement("canvas");
        transparent.width = 1;
        transparent.height = 1;
        transparent.setAttribute("aria-hidden", "true");
        transparent.setAttribute("data-testid", "yahka-drag-image");
        Object.assign(transparent.style, {
            position: "fixed",
            top: "0px",
            left: "-10px",
            width: "1px",
            height: "1px",
            opacity: "0",
            pointerEvents: "none",
        });
        document.body.appendChild(transparent);
    }
    return transparent;
}

/** Where the dragged entry would land, to draw a mark there. */
export interface IDropMark {
    position: "before" | "after" | "into";
    rect: Pick<DOMRect, "top" | "left" | "width" | "height">;
}

export interface DragOverlayProps {
    row: NavRow;
    kind: "device" | "camera";

    /** the size of the dragged row, which the card takes over */
    rowWidth: number;
    rowHeight: number;

    /** where the row was grabbed: this point of the card stays under the pointer */
    offsetX: number;
    offsetY: number;

    /** the pointer at dragstart */
    start: { x: number; y: number };

    /** the drag ended (drop / dragend anywhere): remove the card only */
    onHide: () => void;

    /** the current drop target, read live (the tree may scroll) */
    dropMark: () => IDropMark | undefined;
}

/** Draws the mark of the target: a line between two rows, or a frame around a folder. */
function placeMark(element: HTMLElement | null, mark: IDropMark | undefined): void {
    if (!element) {
        return;
    }
    element.style.visibility = mark ? "visible" : "hidden";
    if (!mark) {
        return;
    }
    const { rect, position } = mark;
    const line = position !== "into";
    const top = position === "after" ? rect.top + rect.height - LINE : rect.top;
    Object.assign(element.style, {
        transform: `translate(${Math.round(rect.left)}px, ${Math.round(top)}px)`,
        width: `${Math.round(rect.width)}px`,
        height: `${Math.round(line ? LINE : rect.height)}px`,
    });
}

/** Shows the dragged entry under the pointer. */
export function DragOverlay(props: DragOverlayProps): React.JSX.Element | null {
    const { row, kind } = props;
    const card = useRef<HTMLDivElement | null>(null);
    const mark = useRef<HTMLDivElement | null>(null);
    const latest = useRef(props);
    latest.current = props;

    // the target changes with a redraw, which can come after the last dragover
    useLayoutEffect(() => placeMark(mark.current, latest.current.dropMark()));

    // a layout effect: placed and listening as soon as the card is in the page, or an early dragover is lost
    useLayoutEffect(() => {
        let frame = 0;
        let pending: { x: number; y: number } | undefined;
        const { offsetX, offsetY, start } = latest.current;
        const place = (x: number, y: number): void => {
            if (card.current) {
                card.current.style.transform = `translate(${Math.round(Math.max(0, x - offsetX))}px, ${Math.round(y - offsetY)}px)`;
                card.current.style.visibility = "visible";
            }
            placeMark(mark.current, latest.current.dropMark());
        };
        place(start.x, start.y);
        const onOver = (event: DragEvent): void => {
            pending = { x: event.clientX, y: event.clientY };
            if (!frame) {
                frame = requestAnimationFrame(() => {
                    frame = 0;
                    if (pending) {
                        place(pending.x, pending.y);
                    }
                });
            }
        };
        const onLeave = (event: DragEvent): void => {
            // the pointer left the window: no related target
            if (!event.relatedTarget && card.current) {
                card.current.style.visibility = "hidden";
                placeMark(mark.current, undefined);
            }
        };
        const onEnd = (): void => latest.current.onHide();
        document.addEventListener("dragover", onOver, true);
        document.addEventListener("dragenter", onOver, true);
        document.addEventListener("dragleave", onLeave, true);
        document.addEventListener("dragend", onEnd, true);
        document.addEventListener("drop", onEnd, true);
        window.addEventListener("blur", onEnd);
        return () => {
            cancelAnimationFrame(frame);
            document.removeEventListener("dragover", onOver, true);
            document.removeEventListener("dragenter", onOver, true);
            document.removeEventListener("dragleave", onLeave, true);
            document.removeEventListener("dragend", onEnd, true);
            document.removeEventListener("drop", onEnd, true);
            window.removeEventListener("blur", onEnd);
        };
    }, []);

    const facts = rowFacts(row);
    const { folder, name, serviceType } = facts;
    const typeLabel = kind === "device" && serviceType !== undefined ? serviceLabel(serviceType) : undefined;
    const caption = folder ? String(facts.count) : facts.own ? t("own device") : typeLabel;

    return createPortal(
        <>
            <Box
                ref={card}
                data-testid="yahka-drag-overlay"
                aria-hidden="true"
                sx={theme => ({
                    position: "fixed",
                    top: 0,
                    left: 0,
                    width: props.rowWidth,
                    height: props.rowHeight,
                    boxSizing: "border-box",
                    display: "flex",
                    alignItems: "center",
                    gap: 1,
                    // the same places as in the row, so that the content does not move when the drag starts
                    pl: rowIndent(facts.depth),
                    pr: 0.5,
                    fontFamily: theme.typography.fontFamily,
                    fontSize: "1rem",
                    pointerEvents: "none",
                    zIndex: Z_CARD,
                    visibility: "hidden",
                    willChange: "transform",
                    // only the fill is translucent: never the content, and the frame marks the card's edge clearly
                    bgcolor: alpha(theme.palette.background.paper, DRAG_CARD_ALPHA),
                    color: "text.primary",
                    backgroundImage: "none",
                    // a shadow, not a border: it takes no room from the content. The accent colour is for the target only
                    boxShadow: `0 0 0 1px ${alpha(theme.palette.text.primary, 0.5)}, 0 4px 14px ${alpha("#000", 0.45)}`,
                })}
            >
                <Box sx={{ display: "flex", flexShrink: 0, color: folder ? "secondary.main" : undefined }}>
                    {rowIcon(facts, kind)}
                </Box>
                <Typography
                    variant="inherit"
                    component="span"
                    noWrap
                    sx={{ minWidth: 0, flexShrink: 1 }}
                >
                    {name}
                </Typography>
                <Box sx={{ flex: 1, minWidth: 0 }} />
                {caption !== undefined ? (
                    <Typography
                        variant="caption"
                        component="span"
                        noWrap
                        data-testid={folder ? "yahka-drag-overlay-count" : undefined}
                        sx={{ maxWidth: "40%", flexShrink: 0, pr: 0.5, fontVariantNumeric: "tabular-nums" }}
                    >
                        {caption}
                    </Typography>
                ) : null}
                <Box sx={{ display: "flex", flexShrink: 0, pl: `${MENU_ROOM}px` }}>
                    <DragIndicatorIcon fontSize="small" />
                </Box>
            </Box>
            <Box
                ref={mark}
                data-testid="yahka-drag-mark"
                aria-hidden="true"
                sx={theme => ({
                    position: "fixed",
                    top: 0,
                    left: 0,
                    boxSizing: "border-box",
                    // as a line only the border is left of it
                    border: `2px solid ${accentColor(theme)}`,
                    pointerEvents: "none",
                    zIndex: Z_CARD + 1,
                    visibility: "hidden",
                })}
            />
        </>,
        document.body,
    );
}

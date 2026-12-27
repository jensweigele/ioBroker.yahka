// Which group of the grouped menu is open, and how hover, click and keys open, switch and close it.
import type React from "react";
import { useEffect, useRef, useState } from "react";
import { inTriangle, type Point } from "./inTriangle";

export interface ISubmenu {
    openGroup: string | null;

    /** switches at once */
    setGroup: (group: string | null) => void;

    /** opens the group and moves the focus into it */
    open: (group: string) => void;

    /** closes the submenu and returns the focus to its group */
    back: () => void;

    /** hover over a row of level 1 (null: a direct item) */
    moveTo: (group: string | null, event: React.MouseEvent) => void;

    /** where the pointer leaves the open group from */
    track: (group: string, event: React.MouseEvent) => void;
    cancelTimer: () => void;
    reset: () => void;
    onPaper: (element: HTMLDivElement | null) => void;
}

const focusEntry = (paper: HTMLElement | null): void => {
    const items = paper?.querySelectorAll<HTMLElement>('[role="menuitemradio"]');
    const target = Array.from(items ?? []).find(i => i.getAttribute("aria-checked") === "true") ?? items?.[0];
    target?.focus();
};

/** Opens and closes the submenus, and keeps one open while the pointer moves towards it. */
export function useSubmenu(groupItems: React.RefObject<Record<string, HTMLElement | null>>, graceMs: number): ISubmenu {
    const [openGroup, setOpenGroup] = useState<string | null>(null);
    const subPaper = useRef<HTMLDivElement | null>(null);
    const origin = useRef<Point | null>(null);
    const focusPending = useRef(false);
    const closeTimer = useRef<number | undefined>(undefined);
    const cancelTimer = (): void => window.clearTimeout(closeTimer.current);
    useEffect(() => () => window.clearTimeout(closeTimer.current), []);

    const setGroup = (group: string | null): void => {
        cancelTimer();
        setOpenGroup(group);
    };

    /** True while the pointer moves towards the open submenu, which must stay open then. */
    const towardsSubmenu = (event: React.MouseEvent): boolean => {
        const from = origin.current;
        const rect = subPaper.current?.getBoundingClientRect();
        if (!from || !rect || (rect.width === 0 && rect.height === 0)) {
            return false;
        }
        return inTriangle(
            { x: event.clientX, y: event.clientY },
            from,
            { x: rect.left, y: rect.top },
            { x: rect.left, y: rect.bottom },
        );
    };
    const moveTo = (group: string | null, event: React.MouseEvent): void => {
        if (openGroup === null || openGroup === group) {
            setGroup(group);
        } else if (towardsSubmenu(event)) {
            cancelTimer();
            closeTimer.current = window.setTimeout(() => setGroup(group), graceMs);
        } else {
            setGroup(group);
        }
    };
    const track = (group: string, event: React.MouseEvent): void => {
        if (openGroup === group) {
            origin.current = { x: event.clientX, y: event.clientY };
        }
    };
    const open = (group: string): void => {
        cancelTimer();
        // already open (by hover): focus now; otherwise when the submenu mounts (see onPaper)
        if (openGroup === group) {
            focusEntry(subPaper.current);
        } else {
            focusPending.current = true;
        }
        setOpenGroup(group);
    };
    const back = (): void => {
        cancelTimer();
        const group = openGroup;
        setOpenGroup(null);
        if (group) {
            groupItems.current[group]?.focus();
        }
    };
    const reset = (): void => {
        cancelTimer();
        setOpenGroup(null);
    };
    // a new function on every render, like an inline ref: called again after each one
    const onPaper = (element: HTMLDivElement | null): void => {
        subPaper.current = element;
        if (element && focusPending.current) {
            focusPending.current = false;
            focusEntry(element);
        }
    };

    return { openGroup, setGroup, open, back, moveTo, track, cancelTimer, reset, onPaper };
}

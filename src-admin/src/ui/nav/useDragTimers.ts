// The two timers of a drag over the tree: scrolling it at its edges, and opening a folder the pointer rests on.
import type React from "react";
import { useEffect, useRef } from "react";
import { scrollSpeed } from "./dndRules";

/** the pointer rests this long on a collapsed folder while dragging: it opens */
const EXPAND_DELAY = 700;

export interface IDragTimers {
    /** scrolls the tree while the pointer at `clientY` is near its top or bottom edge */
    scrollAt: (clientY: number) => void;
    stopAutoScroll: () => void;

    /** `open` runs after the pointer rested on the row `id`; the same id again keeps the running wait */
    expandLater: (id: string, open: () => void) => void;

    /** stops the wait unless it is for the row `keep` */
    stopExpandTimer: (keep?: string) => void;
}

/** While dragging: scrolls the tree at its edge and opens a closed folder after a short wait. */
export function useDragTimers(scrollBox: React.RefObject<HTMLDivElement | null>): IDragTimers {
    const autoScroll = useRef<{ speed: number; timer: ReturnType<typeof setInterval> | undefined }>({
        speed: 0,
        timer: undefined,
    });
    const expandTimer = useRef<{ id: string; timer: ReturnType<typeof setTimeout> } | undefined>(undefined);

    const stopAutoScroll = (): void => {
        clearInterval(autoScroll.current.timer);
        autoScroll.current = { speed: 0, timer: undefined };
    };
    const stopExpandTimer = (keep?: string): void => {
        if (expandTimer.current && expandTimer.current.id !== keep) {
            clearTimeout(expandTimer.current.timer);
            expandTimer.current = undefined;
        }
    };
    const expandLater = (id: string, open: () => void): void => {
        if (expandTimer.current?.id !== id) {
            stopExpandTimer();
            expandTimer.current = { id, timer: setTimeout(open, EXPAND_DELAY) };
        }
    };
    const scrollAt = (clientY: number): void => {
        const box = scrollBox.current;
        if (!box) {
            return;
        }
        const speed = scrollSpeed(box.getBoundingClientRect(), box, clientY);
        autoScroll.current.speed = speed;
        if (speed !== 0 && autoScroll.current.timer === undefined) {
            autoScroll.current.timer = setInterval(() => {
                scrollBox.current?.scrollBy({ top: autoScroll.current.speed });
            }, 16);
        } else if (speed === 0) {
            stopAutoScroll();
        }
    };
    useEffect(
        () => () => {
            stopAutoScroll();
            stopExpandTimer();
        },
        [],
    );

    return { scrollAt, stopAutoScroll, expandLater, stopExpandTimer };
}

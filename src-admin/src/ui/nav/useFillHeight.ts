import type React from "react";
import { useLayoutEffect, useState } from "react";

/** the gap the nav keeps to the top and bottom of the area it fills (px) */
export const FILL_MARGIN = 10;
const MIN_FILL_HEIGHT = 320;

/** Makes the tree use the full height of the window, which CSS alone cannot do here. */
export function useFillHeight(ref: React.RefObject<HTMLElement | null>): number | undefined {
    const [height, setHeight] = useState<number | undefined>(undefined);
    useLayoutEffect(() => {
        const element = ref.current;
        if (!element || typeof window === "undefined") {
            return undefined;
        }
        // The scrolling ancestors, innermost first. On the settings page this is the content area below the tabs
        // (Settings.tsx). Should there be several, the outermost is taken for the page and the one inside it is filled.
        const scrollParent = (): HTMLElement | undefined => {
            const scrollers: HTMLElement[] = [];
            for (let el = element.parentElement; el; el = el.parentElement) {
                const overflow = getComputedStyle(el).overflowY;
                if (overflow === "auto" || overflow === "scroll") {
                    scrollers.push(el);
                }
            }
            return scrollers.length > 1 ? scrollers[scrollers.length - 2] : scrollers[0];
        };
        const parent = scrollParent();
        const measure = (): void => {
            const rect = element.getBoundingClientRect();
            const bottom = parent ? parent.getBoundingClientRect().bottom : window.innerHeight;
            // the nav is sticky: when the page is scrolled it sits FILL_MARGIN below the top of the scrolling area
            const top = parent ? Math.max(rect.top, parent.getBoundingClientRect().top + FILL_MARGIN) : rect.top;
            const next = Math.round(Math.min(bottom, window.innerHeight) - top - FILL_MARGIN);
            // jsdom has no layout: keep the natural height
            setHeight(next > 0 ? Math.max(MIN_FILL_HEIGHT, next) : undefined);
        };
        measure();
        const observer = typeof ResizeObserver === "undefined" ? undefined : new ResizeObserver(measure);
        observer?.observe(parent ?? document.documentElement);
        window.addEventListener("resize", measure);
        return () => {
            observer?.disconnect();
            window.removeEventListener("resize", measure);
        };
    }, [ref]);
    return height;
}

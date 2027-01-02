// Tab inserts two blanks in the code body; Esc, then Tab (or Shift+Tab) still leaves the field.
import type React from "react";
import { useLayoutEffect, useRef } from "react";

const TAB = "  ";

/** Lets Tab indent the code. Escape, then Tab leaves the editor, so keyboard users do not get stuck. */
export function useTabKey(
    area: React.RefObject<HTMLTextAreaElement | null>,
    value: string,
    onChange: (value: string) => void,
): { onKeyDown: (event: React.KeyboardEvent<HTMLTextAreaElement>) => void; onFocus: () => void } {
    const caret = useRef<number | null>(null);
    const tabOut = useRef(false);

    useLayoutEffect(() => {
        if (caret.current !== null && area.current) {
            area.current.setSelectionRange(caret.current, caret.current);
            caret.current = null;
        }
    });

    const onKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>): void => {
        if (event.nativeEvent.isComposing) {
            return;
        }
        if (event.key === "Escape") {
            tabOut.current = true; // keyboard users: Esc, then Tab leaves the field
            return;
        }
        if (event.key !== "Tab" || event.shiftKey || event.ctrlKey || event.metaKey || event.altKey) {
            return; // Shift+Tab still leaves the field
        }
        if (tabOut.current) {
            return;
        }
        event.preventDefault();
        const el = event.currentTarget;
        // execCommand keeps the native undo stack and fires "input"; without it (jsdom) set the state directly
        if (document.execCommand?.("insertText", false, TAB) !== true) {
            const { selectionStart: from, selectionEnd: to } = el;
            caret.current = from + TAB.length;
            onChange(value.slice(0, from) + TAB + value.slice(to));
        }
    };

    return {
        onKeyDown,
        onFocus: () => {
            tabOut.current = false;
        },
    };
}

// The roving focus of the tree: the elements of the rows, the one tab stop, and the focus after moves and writes.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { NavRow } from "../../lib/grouping";
import { rowId } from "./rowFacts";

export interface IRowFocus {
    /** the row that owns the roving tab stop */
    tabStopId: string | undefined;

    /** marks the row as the focused one without moving the focus (it opened its menu) */
    setFocusId: (id: string) => void;

    /** focuses the row now, or once it is drawn */
    focusRow: (id: string | undefined) => void;

    /** gives the row the focus back after the next write; undefined: nothing to restore */
    restoreAfterWrite: (id: string | undefined) => void;

    /** where the row is on the screen right now; undefined when it is not drawn */
    rectOf: (id: string) => DOMRect | undefined;

    /** stable: the rows are memoised */
    setRef: (id: string, element: HTMLDivElement | null) => void;
}

/** Keeps the keyboard focus on the right row, also after it was moved. */
export function useRowFocus(rows: readonly NavRow[], selected: string | undefined, items: unknown): IRowFocus {
    const [focusId, setFocusId] = useState<string | undefined>(undefined);
    const refs = useRef(new Map<string, HTMLDivElement>());
    const wantFocus = useRef(false);
    // a browser drops the focus when a node is moved: give it back once the write has arrived
    const restoreFocus = useRef<string | undefined>(undefined);

    const tabStopId = useMemo(() => {
        if (focusId !== undefined && rows.some(r => rowId(r) === focusId)) {
            return focusId;
        }
        const sel = rows.find(r => r.kind === "item" && r.key === selected);
        return sel ? rowId(sel) : rows[0] ? rowId(rows[0]) : undefined;
    }, [focusId, rows, selected]);

    useEffect(() => {
        if (wantFocus.current && focusId !== undefined) {
            wantFocus.current = false;
            refs.current.get(focusId)?.focus();
        }
    });

    useEffect(() => {
        const id = restoreFocus.current;
        if (id === undefined) {
            return;
        }
        const element = refs.current.get(id);
        if (!element) {
            return;
        }
        restoreFocus.current = undefined;
        setFocusId(id);
        if (document.activeElement !== element) {
            element.focus();
        }
    }, [items]);

    const focusRow = (id: string | undefined): void => {
        if (id !== undefined) {
            wantFocus.current = true;
            setFocusId(id);
            refs.current.get(id)?.focus();
        }
    };
    const restoreAfterWrite = (id: string | undefined): void => {
        restoreFocus.current = id;
    };
    const rectOf = (id: string): DOMRect | undefined => refs.current.get(id)?.getBoundingClientRect();
    const setRef = useCallback((id: string, element: HTMLDivElement | null): void => {
        if (element) {
            refs.current.set(id, element);
        } else {
            refs.current.delete(id);
        }
    }, []);

    return { tabStopId, setFocusId, focusRow, restoreAfterWrite, rectOf, setRef };
}

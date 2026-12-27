// Native drag and drop of the tree (a shortcut for the dialog and Alt+Up/Down; off while a search filters the list):
// the drag in progress, from its start to its end. Where it may land is in useNavDrop.
//
// Chrome CANCELS a drag whose dragstart handler changes the DOM synchronously (React flushes a state update of a
// discrete event at the end of the event): the drag shows nothing and no dragenter/dragover/drop/dragend ever
// arrives. So dragstart only sets data and the drag image, and everything that renders is deferred. The dragged
// key therefore lives in a ref (the handlers must not depend on a render), the state only drives the visuals.
import type React from "react";
import { useRef, useState } from "react";
import type { NavRow } from "../../lib/grouping";
import { dragValueOf } from "./dndRules";
import { transparentDragImage, type DragOverlayProps } from "./DragOverlay";
import type { DropHint } from "./rowFacts";
import { useDragTimers, type IDragTimers } from "./useDragTimers";

/** Own type for dragged data. As plain text it could be dropped into a text field, such as the name. */
const DRAG_TYPE = "application/x-yahka-nav";

/** Keeps drag events of the tree away from the rest of admin. */
export const isolate = (event: React.SyntheticEvent): void => event.stopPropagation();

/** the pointer-following card of the dragged row */
export type DragCard = Pick<DragOverlayProps, "row" | "rowWidth" | "rowHeight" | "offsetX" | "offsetY" | "start">;

function dragCard(event: React.DragEvent<HTMLElement>, row: NavRow): DragCard | undefined {
    const rect = event.currentTarget.closest<HTMLElement>('[role="treeitem"]')?.getBoundingClientRect();
    return rect
        ? {
              row,
              rowWidth: rect.width,
              rowHeight: rect.height,
              offsetX: Math.round(Math.min(Math.max(0, event.clientX - rect.left), rect.width)),
              offsetY: Math.round(Math.min(Math.max(0, event.clientY - rect.top), rect.height)),
              start: { x: event.clientX, y: event.clientY },
          }
        : undefined;
}

export interface INavDrag {
    enabled: boolean;

    /** what is being dragged: an item key, or `folder:<id>`; drives the dimmed row only */
    dragKey: string | undefined;

    /** the same, from dragstart on: for the handlers */
    current: () => string | undefined;
    overlay: DragCard | undefined;
    hideOverlay: () => void;
    hint: DropHint;
    setHint: (hint: DropHint) => void;
    timers: IDragTimers;
    start: (event: React.DragEvent<HTMLElement>, row: NavRow) => void;

    /** ends the drag and removes all its visuals */
    clear: (event?: React.DragEvent<HTMLElement>) => void;

    /** the dragged key: from the drag data when the browser hands it out (drop), else from the drag in progress */
    draggedKey: (event: React.DragEvent<HTMLElement>) => string | undefined;
}

/** Follows a drag from start to end: what is dragged and where it would land. */
export function useNavDrag(enabled: boolean, scrollBox: React.RefObject<HTMLDivElement | null>): INavDrag {
    const [dragKey, setDragKey] = useState<string | undefined>(undefined);
    const [overlay, setOverlay] = useState<DragCard | undefined>(undefined);
    const [hint, setHintState] = useState<DropHint>(undefined);
    const dragRef = useRef<string | undefined>(undefined);
    const timers = useDragTimers(scrollBox);

    // an equal hint is the same state: no redraw while the pointer moves within a target
    const setHint = (next: DropHint): void =>
        setHintState(previous =>
            next && previous?.id === next.id && previous.position === next.position ? previous : next,
        );
    const start = (event: React.DragEvent<HTMLElement>, row: NavRow): void => {
        // a drag starts at the handle only (the handle is its own target)
        if (!enabled || event.target !== event.currentTarget) {
            event.preventDefault();
            return;
        }
        isolate(event);
        const value = dragValueOf(row);
        const transfer = event.dataTransfer;
        transfer?.setData(DRAG_TYPE, value);
        if (transfer) {
            transfer.effectAllowed = "move";
            // the native image stays invisible (browsers paint it translucent): our own card follows the pointer
            const image = transparentDragImage();
            if (image) {
                transfer.setDragImage?.(image, 0, 0);
            }
        }
        const card = dragCard(event, row);
        dragRef.current = value;
        // deferred, see above
        setTimeout(() => {
            if (dragRef.current === value) {
                setDragKey(value);
                setOverlay(card);
            }
        }, 0);
    };
    const clear = (event?: React.DragEvent<HTMLElement>): void => {
        if (event) {
            isolate(event);
        }
        dragRef.current = undefined;
        timers.stopAutoScroll();
        timers.stopExpandTimer();
        setDragKey(undefined);
        setOverlay(undefined);
        setHint(undefined);
    };
    const draggedKey = (event: React.DragEvent<HTMLElement>): string | undefined =>
        event.dataTransfer?.getData?.(DRAG_TYPE) || dragRef.current;

    return {
        enabled,
        dragKey,
        current: () => dragRef.current,
        overlay,
        hideOverlay: () => setOverlay(undefined),
        hint,
        setHint,
        timers,
        start,
        clear,
        draggedKey,
    };
}

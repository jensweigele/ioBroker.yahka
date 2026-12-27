// Where a drag of the tree may land: the handlers of the tree and of the drop area below it.
import type React from "react";
import { parseFolderPath } from "@yahka/shared-config";
import { dropTarget, type INavModel, type listFolders, type NavRow } from "../../lib/grouping";
import { belowRows, canDropOnRoot, draggedFolder, hintOver, hitRow, type IRowHit } from "./dndRules";
import { sameFolder } from "./navPaths";
import type { INavActions } from "./useNavActions";
import { isolate, type INavDrag } from "./useNavDrag";
import type { IRowFocus } from "./useRowFocus";

type Node = Record<string, any>;

export interface INavDropContext {
    drag: INavDrag;
    rows: readonly NavRow[];
    root: INavModel["root"];
    folders: ReturnType<typeof listFolders>;
    items: readonly Node[];
    keys: readonly string[];
    actions: INavActions;
    expand: (path: readonly string[]) => void;
    focus: IRowFocus;
    scrollBox: React.RefObject<HTMLDivElement | null>;
}

type DragHandler = (event: React.DragEvent<HTMLElement>) => void;

export interface INavDrop {
    /** the handlers of the scrolling box around the tree */
    tree: {
        onDragOverCapture: DragHandler;
        onDragEnter: DragHandler;
        onDragOver: DragHandler;
        onDrop: DragHandler;
        onDragLeave: DragHandler;
    };

    /** the drop area of the top level */
    rootArea: { onDragEnter: DragHandler; onDragOver: DragHandler; onDrop: DragHandler };
}

const setDropEffect = (event: React.DragEvent<HTMLElement>, effect: "move" | "none"): void => {
    if (event.dataTransfer) {
        event.dataTransfer.dropEffect = effect;
    }
};

/** Moves the dragged entry or folder when it is dropped. */
export function useNavDrop(context: INavDropContext): INavDrop {
    const { drag, rows, folders, actions, focus } = context;
    const { timers } = drag;

    /** moves the dragged folder or item to the top level (a top-level folder: nothing) */
    const dropOnRoot = (key: string): void => {
        const movingFolder = draggedFolder(key, folders);
        if (movingFolder) {
            actions.moveFolder(movingFolder, []);
            return;
        }
        focus.restoreAfterWrite(`i:${key}`);
        actions.move(key, { path: [] });
    };
    const dropOnRow = (key: string, { row, position }: IRowHit): void => {
        const movingFolder = draggedFolder(key, folders);
        if (movingFolder) {
            actions.moveFolder(movingFolder, row.kind === "folder" ? row.path : row.folderPath);
            return;
        }
        const item = context.items[context.keys.indexOf(key)];
        // dropped on the folder it already sits in: nothing to do (not even moving it to the end)
        if (row.kind === "folder" && sameFolder(parseFolderPath(item?.groupString), row.path)) {
            return;
        }
        focus.restoreAfterWrite(`i:${key}`);
        actions.move(key, dropTarget(context.root, row, position));
    };

    /** the pointer is over the top level: the empty space below the rows or the drop area */
    const overRoot = (event: React.DragEvent<HTMLElement>): void => {
        setDropEffect(event, "move");
        drag.setHint({ id: "root", position: "into" });
    };

    const onDragOver = (event: React.DragEvent<HTMLElement>): void => {
        const value = drag.current();
        if (!drag.enabled || value === undefined) {
            return;
        }
        isolate(event);
        const hit = hitRow(rows, focus.rectOf, event.clientY);
        if (!hit && belowRows(rows, focus.rectOf, event.clientY) && canDropOnRoot(value, folders)) {
            // the empty space below the last row is the top level
            event.preventDefault();
            timers.stopExpandTimer();
            overRoot(event);
            return;
        }
        if (!hit) {
            // between or beside the rows: no target (the drop is not accepted either)
            drag.setHint(undefined);
            timers.stopExpandTimer();
            setDropEffect(event, "none");
            return;
        }
        const { row } = hit;
        event.preventDefault();
        setDropEffect(event, "move");
        const moving = draggedFolder(value, folders);
        const hint = hintOver(hit, moving);
        drag.setHint(hint);
        if (moving) {
            if (!hint) {
                setDropEffect(event, "none");
            }
            return;
        }
        // a collapsed folder opens after the pointer rested on it for a moment
        if (row.kind === "folder" && !row.open) {
            timers.expandLater(`f:${row.id}`, () => context.expand(row.path));
        } else {
            timers.stopExpandTimer(hint?.id);
        }
    };
    const onDrop = (event: React.DragEvent<HTMLElement>): void => {
        if (!drag.enabled) {
            return;
        }
        const key = drag.draggedKey(event);
        if (key === undefined) {
            return;
        }
        isolate(event);
        event.preventDefault();
        const hit = hitRow(rows, focus.rectOf, event.clientY);
        const toRoot = !hit && belowRows(rows, focus.rectOf, event.clientY) && canDropOnRoot(key, folders);
        // first: the write renders at once
        drag.clear();
        if (hit) {
            dropOnRow(key, hit);
        } else if (toRoot) {
            dropOnRoot(key);
        }
    };

    return {
        tree: {
            onDragOverCapture: event => {
                if (drag.current() !== undefined) {
                    timers.scrollAt(event.clientY);
                }
            },
            onDragEnter: onDragOver,
            onDragOver,
            onDrop,
            onDragLeave: event => {
                if (!context.scrollBox.current?.contains(event.relatedTarget as globalThis.Node | null)) {
                    timers.stopAutoScroll();
                    timers.stopExpandTimer();
                    drag.setHint(undefined);
                }
            },
        },
        rootArea: {
            onDragEnter: event => {
                isolate(event);
                event.preventDefault();
            },
            onDragOver: event => {
                isolate(event);
                event.preventDefault();
                if (!canDropOnRoot(drag.current(), folders)) {
                    // a top-level folder is already there
                    setDropEffect(event, "none");
                    drag.setHint(undefined);
                    return;
                }
                overRoot(event);
            },
            onDrop: event => {
                isolate(event);
                event.preventDefault();
                const key = drag.draggedKey(event);
                drag.clear();
                if (key !== undefined) {
                    dropOnRoot(key);
                }
            },
        },
    };
}

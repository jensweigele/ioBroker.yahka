// The handlers of the rows. The rows are memoised: they get one set of handlers for good, which take the row's id and
// look the row up in the list of the latest render, never in the one the row was drawn with.
import type React from "react";
import { useLayoutEffect, useRef, useState } from "react";
import type { NavRow } from "../../lib/grouping";
import { navKeyCommand, type NavKeyCommand } from "./navKeys";
import { rowId } from "./rowFacts";
import type { INavActions } from "./useNavActions";
import type { INavFolders } from "./useNavFolders";
import type { IRowFocus } from "./useRowFocus";

export interface IRowHandlers {
    onActivate: (id: string) => void;
    onMenu: (id: string, anchor: HTMLElement) => void;
    onKeyDown: (event: React.KeyboardEvent<HTMLDivElement>, id: string) => void;
    onDragStart: (event: React.DragEvent<HTMLElement>, id: string) => void;
    onDragEnd: (event: React.DragEvent<HTMLElement>) => void;
}

export interface IRowHandlerContext {
    rows: readonly NavRow[];
    searching: boolean;
    editable: boolean;
    focus: IRowFocus;
    folders: INavFolders;
    actions: INavActions;
    onSelect: (key: string) => void;
    onRename: (path: string[]) => void;
    openMenu: (id: string, anchor: HTMLElement) => void;
    startDrag: (event: React.DragEvent<HTMLElement>, row: NavRow) => void;
    endDrag: (event: React.DragEvent<HTMLElement>) => void;
}

/** Reacts to clicks and keys on a row of the tree. */
export function useRowHandlers(context: IRowHandlerContext): IRowHandlers {
    const { rows, searching, editable, focus, folders, actions } = context;
    const rowOf = (id: string): NavRow | undefined => rows.find(row => rowId(row) === id);

    const activate = (row: NavRow): void => {
        focus.focusRow(rowId(row));
        if (row.kind === "item") {
            folders.setActiveFolder(undefined);
            context.onSelect(row.key);
        } else {
            folders.setActiveFolder(row.path);
            if (!searching) {
                folders.toggle(row.id);
            }
        }
    };
    const openMenu = (id: string, anchor: HTMLElement): void => {
        focus.setFocusId(id);
        context.openMenu(id, anchor);
    };
    const run = (command: NavKeyCommand, row: NavRow, element: HTMLElement): void => {
        switch (command.type) {
            case "focus": {
                const target = rows[Math.max(0, Math.min(rows.length - 1, command.index))];
                focus.focusRow(target ? rowId(target) : undefined);
                break;
            }
            case "reorder":
                actions.reorder(row, command.delta);
                break;
            case "toggle":
                folders.toggle(command.id);
                break;
            case "activate":
                activate(row);
                break;
            case "rename":
                if (row.kind === "folder") {
                    context.onRename(row.path);
                }
                break;
            case "menu":
                openMenu(rowId(row), element);
                break;
            default:
        }
    };

    const handlers: IRowHandlers = {
        onActivate: id => {
            const row = rowOf(id);
            if (row) {
                activate(row);
            }
        },
        onMenu: openMenu,
        onKeyDown: (event, id) => {
            const row = rowOf(id);
            if (!row || event.target !== event.currentTarget) {
                return;
            }
            const command = navKeyCommand(event, rows, rows.indexOf(row), { searching, editable });
            if (command) {
                event.preventDefault();
                run(command, row, event.currentTarget);
            }
        },
        onDragStart: (event, id) => {
            const row = rowOf(id);
            if (row) {
                context.startDrag(event, row);
            }
        },
        onDragEnd: event => context.endDrag(event),
    };
    const latest = useRef(handlers);
    useLayoutEffect(() => {
        latest.current = handlers;
    });
    const [stable] = useState<IRowHandlers>(() => ({
        onActivate: id => latest.current.onActivate(id),
        onMenu: (id, anchor) => latest.current.onMenu(id, anchor),
        onKeyDown: (event, id) => latest.current.onKeyDown(event, id),
        onDragStart: (event, id) => latest.current.onDragStart(event, id),
        onDragEnd: event => latest.current.onDragEnd(event),
    }));
    return stable;
}

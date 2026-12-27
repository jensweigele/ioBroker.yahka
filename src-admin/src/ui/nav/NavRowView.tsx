import type React from "react";
import { memo } from "react";
import { Box, IconButton } from "@mui/material";
import { t } from "../../i18n";
import { MoreHorizIcon } from "../icons";
import { DragHandle } from "./DragHandle";
import { NavRowContent } from "./NavRowContent";
import { navRowSx } from "./navRowSx";
import type { IRowFacts } from "./rowFacts";

export interface NavRowViewProps extends IRowFacts {
    /** `rowId` of the row; every handler gets it and looks the row up in the current list */
    id: string;

    /** the item key or folder id of the row */
    target: string;
    kind: "device" | "camera";

    /** the translated kind of the first service, the small secondary text of a device row */
    secondary: string | undefined;
    selected: boolean;

    /** the row that owns the roving tab stop */
    tabStop: boolean;
    hinted: "before" | "after" | "into" | undefined;

    /** below the folder that is the current drop target */
    inHintedFolder: boolean;
    draggable: boolean;
    dragging: boolean;
    setRef: (id: string, element: HTMLDivElement | null) => void;
    onActivate: (id: string) => void;
    onMenu: (id: string, anchor: HTMLElement) => void;
    onKeyDown: (event: React.KeyboardEvent<HTMLDivElement>, id: string) => void;
    onDragStart: (event: React.DragEvent<HTMLElement>, id: string) => void;
    onDragEnd: (event: React.DragEvent<HTMLElement>) => void;
    actionsDisabled: boolean;
}

/** One row of the tree. Only drawn again when something in it changes, to keep big trees fast. */
export const NavRowView = memo(function NavRowView(props: NavRowViewProps): React.JSX.Element {
    const { id, folder, label, selected } = props;

    return (
        <Box
            ref={(element: HTMLDivElement | null) => props.setRef(id, element)}
            role="treeitem"
            aria-level={props.depth + 1}
            aria-keyshortcuts="Shift+F10"
            onContextMenu={event => {
                if (!props.actionsDisabled) {
                    event.preventDefault();
                    props.onMenu(id, event.currentTarget);
                }
            }}
            aria-selected={folder ? undefined : selected}
            aria-expanded={folder ? props.open : undefined}
            tabIndex={props.tabStop ? 0 : -1}
            data-testid={folder ? "yahka-group" : "yahka-entry"}
            data-group={folder ? props.target : undefined}
            data-key={folder ? undefined : props.target}
            onKeyDown={event => props.onKeyDown(event, id)}
            sx={theme => navRowSx(theme, props)}
        >
            <NavRowContent
                {...props}
                onClick={() => props.onActivate(id)}
            />
            <IconButton
                size="small"
                className="yahka-row-actions"
                tabIndex={-1}
                aria-haspopup="menu"
                aria-label={t("yahka.tree.rowActions", { name: label })}
                disabled={props.actionsDisabled}
                onClick={event => {
                    event.stopPropagation();
                    props.onMenu(id, event.currentTarget);
                }}
            >
                <MoreHorizIcon fontSize="small" />
            </IconButton>
            <DragHandle
                label={label}
                draggable={props.draggable}
                onDragStart={event => props.onDragStart(event, id)}
                onDragEnd={event => props.onDragEnd(event)}
            />
        </Box>
    );
});

// The second level of the grouped menu: the entries of the open group, to the right of it.
import type React from "react";
import { MenuList, Paper, Popper } from "@mui/material";
import { EntryItem } from "./EntryItem";
import type { GroupedMenuGroup } from "./GroupedMenu";

export function SubMenu({
    group,
    anchorEl,
    container,
    onPaper,
    onMouseEnter,
    ...props
}: {
    group: GroupedMenuGroup;

    /** the row of the group */
    anchorEl: HTMLElement;
    container: HTMLElement | null;
    onPaper: (element: HTMLDivElement | null) => void;
    testIdPrefix: string;
    shown: string;
    onPick: (id: string) => void;
    onMouseEnter: () => void;

    /** ArrowLeft or Escape: back to the group */
    onBack: () => void;

    /** Tab: leaves the whole menu */
    onTab: () => void;
}): React.JSX.Element {
    return (
        <Popper
            open
            anchorEl={anchorEl}
            // inside the menu's modal root: not clipped, and inside its focus trap
            container={container}
            placement="right-start"
            modifiers={[{ name: "offset", options: { offset: [-4, -2] } }]}
            sx={{ zIndex: 1 }}
        >
            <Paper
                elevation={8}
                ref={onPaper}
                onMouseEnter={onMouseEnter}
                sx={{ maxWidth: 480, minWidth: 260, maxHeight: "70vh", overflowY: "auto" }}
            >
                <MenuList
                    aria-label={group.label}
                    onKeyDown={event => {
                        if (event.key === "ArrowLeft" || event.key === "Escape") {
                            event.preventDefault();
                            event.stopPropagation();
                            props.onBack();
                        } else if (event.key === "Tab") {
                            event.preventDefault();
                            props.onTab();
                        }
                    }}
                >
                    {group.items.map(item => (
                        <EntryItem
                            key={`item:${item.id}`}
                            item={item}
                            testIdPrefix={props.testIdPrefix}
                            checked={item.id === props.shown}
                            onPick={() => props.onPick(item.id)}
                        />
                    ))}
                </MenuList>
            </Paper>
        </Popper>
    );
}

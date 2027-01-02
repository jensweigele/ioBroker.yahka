import type React from "react";
import { useId, useRef, useState } from "react";
import { Box, Menu, MenuItem, TextField } from "@mui/material";
import { ChevronRightIcon } from "../icons";
import { EntryItem, TRAILING_GAP } from "./EntryItem";
import { EntryText } from "./EntryText";
import { SubMenu } from "./SubMenu";
import { useSubmenu } from "./useSubmenu";

/** One selectable entry. `id` is the stored value and never changes. */
export interface GroupedMenuItem {
    id: string;
    label: string;

    /** the stored id as small monospace text behind the label (omitted when empty) */
    idText?: string;

    /** description behind an "i" button (also the item's aria-description) */
    help?: string;

    /** marks a community entry with a chip */
    community?: boolean;
}

export interface GroupedMenuGroup {
    id: string;
    label: string;
    items: GroupedMenuItem[];
}

/** Level 1: direct items and groups (a group opens its items as level 2). */
export type GroupedMenuNode = { kind: "item"; item: GroupedMenuItem } | { kind: "group"; group: GroupedMenuGroup };

export interface GroupedMenuProps {
    label: string;

    /** the shown id (must be one of the nodes' items, otherwise the first item is shown) */
    shown: string;
    nodes: readonly GroupedMenuNode[];

    /** called with the picked id; never with the already shown id */
    onChange: (id: string) => void;

    /** `data-testid` of the select input */
    testId?: string;

    /** prefix of the test ids of groups, info buttons and id texts (default: yahka-function) */
    testIdPrefix?: string;
    disabled?: boolean;
    error?: boolean;
    helperText?: React.ReactNode;
}

/** How long a submenu stays open while the pointer moves towards it (ms). */
export const HOVER_GRACE_MS = 150;

/** A select with nested groups, for lists too long for a normal one. Works with mouse, touch and keyboard. */
export function GroupedMenu(props: GroupedMenuProps): React.JSX.Element {
    const { label, shown, nodes, onChange, testId, disabled, error, helperText } = props;
    const prefix = props.testIdPrefix ?? "yahka-function";
    const [anchor, setAnchor] = useState<HTMLElement | null>(null);
    const menuRoot = useRef<HTMLElement | null>(null);
    const groupItems = useRef<Record<string, HTMLElement | null>>({});
    const baseId = useId();
    const submenu = useSubmenu(groupItems, HOVER_GRACE_MS);
    const { openGroup } = submenu;

    const allItems = nodes.flatMap(n => (n.kind === "item" ? [n.item] : n.group.items));
    const current = allItems.find(i => i.id === shown) ?? allItems[0];

    const closeAll = (): void => {
        submenu.reset();
        setAnchor(null);
    };
    const pick = (id: string): void => {
        closeAll();
        if (id !== shown) {
            onChange(id);
        }
    };

    const activeGroup = nodes.find(
        (n): n is Extract<GroupedMenuNode, { kind: "group" }> => n.kind === "group" && n.group.id === openGroup,
    )?.group;

    const topItems = nodes.map(node => {
        if (node.kind === "item") {
            return (
                <EntryItem
                    key={`item:${node.item.id}`}
                    item={node.item}
                    testIdPrefix={prefix}
                    checked={node.item.id === shown}
                    onPick={() => pick(node.item.id)}
                    onMouseEnter={event => submenu.moveTo(null, event)}
                />
            );
        }
        const { group } = node;
        const groupHasCurrent = group.items.some(e => e.id === shown);
        return (
            <MenuItem
                key={`group:${group.id}`}
                ref={(element: HTMLElement | null) => {
                    groupItems.current[group.id] = element;
                }}
                data-testid={`${prefix}-group-${group.id}`}
                aria-haspopup="menu"
                aria-expanded={openGroup === group.id}
                selected={groupHasCurrent}
                onMouseEnter={event => submenu.moveTo(group.id, event)}
                onMouseMove={event => submenu.track(group.id, event)}
                onClick={() => submenu.setGroup(group.id)}
                onKeyDown={event => {
                    if (event.key === "ArrowRight" || event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        event.stopPropagation();
                        submenu.open(group.id);
                    }
                }}
                sx={{ columnGap: TRAILING_GAP, '&[aria-expanded="true"]': { bgcolor: "action.hover" } }}
            >
                <Box sx={{ flex: 1 }}>{group.label}</Box>
                <ChevronRightIcon fontSize="small" />
            </MenuItem>
        );
    });

    return (
        <>
            <TextField
                select
                variant="standard"
                fullWidth
                id={`${baseId}-field`}
                label={label}
                value={shown}
                disabled={disabled}
                error={error}
                helperText={helperText}
                slotProps={{
                    inputLabel: { shrink: true },
                    htmlInput: { "data-testid": testId },
                    select: {
                        open: false,
                        // '' is a choice of its own ("None"): without this MUI leaves the field blank
                        displayEmpty: true,
                        onOpen: event => {
                            const target = event.currentTarget as HTMLElement | null;
                            setAnchor(target ?? document.getElementById(`${baseId}-field`));
                        },
                        renderValue: () =>
                            current ? (
                                <EntryText
                                    item={current}
                                    testIdPrefix={prefix}
                                />
                            ) : (
                                <>&nbsp;</>
                            ),
                        SelectDisplayProps: { "aria-haspopup": "menu", "aria-expanded": anchor ? "true" : "false" },
                    },
                }}
            >
                <MenuItem
                    value={shown}
                    sx={{ display: "none" }}
                />
            </TextField>
            <Menu
                ref={menuRoot as React.Ref<HTMLDivElement>}
                anchorEl={anchor}
                open={Boolean(anchor)}
                onClose={closeAll}
                // the submenu lives in the modal root, outside the paper that the focus trap watches
                disableEnforceFocus
                slotProps={{
                    list: {
                        "aria-label": label,
                        onKeyDown: (event: React.KeyboardEvent) => {
                            if (event.key === "Escape" && openGroup) {
                                event.stopPropagation();
                                submenu.back();
                            }
                        },
                    },
                    paper: { sx: { maxWidth: 560 } },
                }}
            >
                {topItems}
            </Menu>
            {anchor && activeGroup && groupItems.current[activeGroup.id] ? (
                <SubMenu
                    group={activeGroup}
                    anchorEl={groupItems.current[activeGroup.id]!}
                    // inside the menu's modal root: not clipped, and inside its focus trap
                    container={menuRoot.current}
                    onPaper={submenu.onPaper}
                    testIdPrefix={prefix}
                    shown={shown}
                    onPick={pick}
                    onMouseEnter={submenu.cancelTimer}
                    onBack={submenu.back}
                    onTab={() => {
                        submenu.cancelTimer();
                        closeAll();
                    }}
                />
            ) : null}
        </>
    );
}

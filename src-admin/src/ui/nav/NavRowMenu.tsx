// The menu of a row (⋯ button, context menu, Shift+F10): what can be done with the item or folder.
import type React from "react";
import { ListItemIcon, ListItemText, Menu, MenuItem } from "@mui/material";
import { t } from "../../i18n";
import { reorderTarget, type INavModel, type NavRow } from "../../lib/grouping";
import {
    AddIcon,
    ArrowDownIcon,
    ArrowUpIcon,
    CopyIcon,
    DeleteIcon,
    EditIcon,
    FolderOffIcon,
    MoveIcon,
    NewFolderIcon,
} from "../icons";
import type { NavDialog } from "./NavDialogs";

export interface NavRowMenuProps {
    /** undefined: closed */
    anchor: HTMLElement | undefined;
    row: NavRow | undefined;
    kind: "device" | "camera";
    searching: boolean;
    root: INavModel["root"];
    onClose: () => void;
    onDialog: (dialog: NavDialog) => void;
    onReorder: (row: NavRow, delta: -1 | 1) => void;
    onNew: (folder: string[]) => void;
    onDuplicate: (key: string) => void;
    onRemove: (key: string) => void;
}

interface IEntry {
    key: string;
    Icon: typeof AddIcon;
    label: string;
    action: () => void;
    disabled?: boolean;
}

function entriesOf(props: NavRowMenuProps): IEntry[] {
    const { row, onDialog } = props;
    if (!row) {
        return [];
    }
    if (row.kind === "item") {
        const { key } = row;
        const stays = (delta: -1 | 1): boolean => props.searching || !reorderTarget(props.root, key, delta);
        return [
            { key: "duplicate", Icon: CopyIcon, label: t("Duplicate"), action: () => props.onDuplicate(key) },
            {
                key: "move",
                Icon: MoveIcon,
                label: t("yahka.tree.moveTo"),
                action: () => onDialog({ type: "move", key }),
            },
            {
                key: "up",
                Icon: ArrowUpIcon,
                label: t("yahka.tree.moveUp"),
                action: () => props.onReorder(row, -1),
                disabled: stays(-1),
            },
            {
                key: "down",
                Icon: ArrowDownIcon,
                label: t("yahka.tree.moveDown"),
                action: () => props.onReorder(row, 1),
                disabled: stays(1),
            },
            { key: "remove", Icon: DeleteIcon, label: t("Remove"), action: () => props.onRemove(key) },
        ];
    }
    const { path } = row;
    return [
        {
            key: "new",
            Icon: AddIcon,
            label: props.kind === "camera" ? t("yahka.tree.newCamera") : t("yahka.tree.newDevice"),
            action: () => props.onNew(path),
        },
        {
            key: "sub",
            Icon: NewFolderIcon,
            label: t("yahka.tree.newSubfolderMenu"),
            action: () => onDialog({ type: "newFolder", parent: path }),
        },
        {
            key: "rename",
            Icon: EditIcon,
            label: t("yahka.tree.renameFolder"),
            action: () => onDialog({ type: "rename", path }),
        },
        {
            key: "dissolve",
            Icon: FolderOffIcon,
            label: t("yahka.tree.dissolveFolder"),
            action: () => onDialog({ type: "dissolve", path }),
        },
    ];
}

export function NavRowMenu(props: NavRowMenuProps): React.JSX.Element {
    return (
        <Menu
            open={props.anchor !== undefined}
            anchorEl={props.anchor}
            onClose={props.onClose}
        >
            {entriesOf(props).map(({ key, Icon, label, action, disabled }) => (
                <MenuItem
                    key={key}
                    disabled={disabled}
                    sx={key === "remove" ? { color: "error.main" } : undefined}
                    onClick={() => {
                        props.onClose();
                        action();
                    }}
                >
                    <ListItemIcon sx={{ color: "inherit" }}>
                        <Icon fontSize="small" />
                    </ListItemIcon>
                    <ListItemText>{label}</ListItemText>
                </MenuItem>
            ))}
        </Menu>
    );
}

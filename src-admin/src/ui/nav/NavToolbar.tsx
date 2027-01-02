// The toolbar above the tree: new item, new folder, expand and collapse all, search.
import type React from "react";
import { IconFolder } from "@iobroker/gui-components";
import { IconButton, InputAdornment, Stack, TextField, Tooltip } from "@mui/material";
import { t } from "../../i18n";
import { AddIcon, NewFolderIcon, SearchIcon } from "../icons";

export function NavToolbar(props: {
    kind: "device" | "camera";
    editable: boolean;
    search: string;
    onSearch: (search: string) => void;
    onNew: () => void;
    onNewFolder: () => void;
    onExpandAll: () => void;
    onCollapseAll: () => void;
}): React.JSX.Element {
    const { kind, editable } = props;
    const newLabel = kind === "camera" ? t("yahka.tree.newCamera") : t("yahka.tree.newDevice");
    return (
        <Stack
            direction="row"

            data-testid="yahka-nav-toolbar"
            sx={{
                alignItems: "center",
                borderBottom: 1,
                borderColor: "divider",
                pb: 0.5,
            }}
        >
            <Tooltip title={newLabel}>
                <span>
                    <IconButton
                        aria-label={newLabel}
                        color="primary"
                        disabled={!editable}
                        onClick={() => props.onNew()}
                        data-testid="yahka-add"
                    >
                        <AddIcon />
                    </IconButton>
                </span>
            </Tooltip>
            <Tooltip title={t("yahka.tree.newFolder")}>
                <span>
                    <IconButton
                        aria-label={t("yahka.tree.newFolder")}
                        disabled={!editable}
                        onClick={() => props.onNewFolder()}
                        data-testid="yahka-new-folder"
                    >
                        <NewFolderIcon />
                    </IconButton>
                </span>
            </Tooltip>
            <Tooltip title={t("Expand all groups")}>
                <IconButton
                    aria-label={t("Expand all groups")}
                    onClick={props.onExpandAll}
                >
                    <IconFolder
                        open
                        fontSize={20}
                    />
                </IconButton>
            </Tooltip>
            <Tooltip title={t("Collapse all groups")}>
                <IconButton
                    aria-label={t("Collapse all groups")}
                    onClick={props.onCollapseAll}
                >
                    <IconFolder
                        open={false}
                        fontSize={20}
                    />
                </IconButton>
            </Tooltip>
            <TextField
                size="small"
                variant="standard"
                placeholder={t("Search")}
                value={props.search}
                onChange={event => props.onSearch(event.target.value)}
                sx={{ flex: "1 1 0", minWidth: 72, ml: "4px !important" }}
                slotProps={{
                    input: {
                        startAdornment: (
                            <InputAdornment position="start">
                                <SearchIcon fontSize="small" />
                            </InputAdornment>
                        ),
                    },
                    htmlInput: { "aria-label": t("Search"), "data-testid": "yahka-search", type: "search" },
                }}
            />
        </Stack>
    );
}

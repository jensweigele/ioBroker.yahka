// The navigation pane: folders from groupString paths, native drag and drop, keyboard, a "Move to
// folder" dialog, folder rename and dissolve. It never writes by itself: every change is a list of patches
// (`groupString` / `treeOrder` only) that the owner turns into ONE full-native write.
import type React from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Box } from "@mui/material";
import { parseFolderPath, type IItemPatch } from "@yahka/shared-config";
import { t } from "../../i18n";
import { allFolderIds, buildNavModel, listFolders, type INavModel } from "../../lib/grouping";
import { DragOverlay } from "./DragOverlay";
import { NavDialogs, type NavDialog } from "./NavDialogs";
import { withOpen } from "./navPaths";
import { NavRowMenu } from "./NavRowMenu";
import { NavRows } from "./NavRows";
import { rowId } from "./rowFacts";
import { NavToolbar } from "./NavToolbar";
import { RootDropZone } from "./RootDropZone";
import { FILL_MARGIN, useFillHeight } from "./useFillHeight";
import { useNavActions } from "./useNavActions";
import { useNavDrag } from "./useNavDrag";
import { useNavDrop } from "./useNavDrop";
import { useNavFolders, type INavFolders } from "./useNavFolders";
import { useRowFocus } from "./useRowFocus";
import { useRowHandlers } from "./useRowHandlers";

type Node = Record<string, any>;

export interface NavTreeProps {
    kind: "device" | "camera";
    items: readonly Node[];
    keys: readonly string[];
    isEnabled?: (item: Node) => boolean;
    selected: string | undefined;
    onSelect: (key: string) => void;
    editable: boolean;

    /** "New device": the hook receives the folder the new item should land in */
    onNew: (folder: string[]) => void;
    onDuplicate: (key: string) => void;
    onRemove: (key: string) => void;

    /** one write for all patches */
    onPatches: (patches: IItemPatch[]) => void;
}

/** Opens the folder of the selected entry, so that it is always visible, for example a new device. */
function useRevealSelected(
    selected: string | undefined,
    selectedFolder: string[] | undefined,
    setCollapsed: INavFolders["setCollapsed"],
): void {
    useEffect(() => {
        if (selectedFolder && selectedFolder.length > 0) {
            setCollapsed(previous => withOpen(previous, selectedFolder));
        }
    }, [selected, selectedFolder?.join("/")]);
}

interface INavView extends INavModel {
    folders: ReturnType<typeof listFolders>;
    folderState: INavFolders;
    selectedFolder: string[] | undefined;
}

/** Works out which folders and rows the tree shows now. */
function useNavModel(props: NavTreeProps, search: string): INavView {
    const { items, keys, selected } = props;
    const folderState = useNavFolders();
    const { collapsed, extraFolders } = folderState;
    const model = useMemo(
        () =>
            buildNavModel({
                items,
                keys,
                search,
                isEnabled: props.isEnabled,
                topLevel: t("yahka.tree.topLevel"),
                collapsed,
                extraFolders,
            }),
        [items, keys, search, props.isEnabled, collapsed, extraFolders],
    );
    const folders = useMemo(() => listFolders(model.root), [model.root]);
    const selectedItem = selected === undefined ? undefined : items[keys.indexOf(selected)];
    const selectedFolder = selectedItem ? parseFolderPath(selectedItem.groupString) : undefined;
    useRevealSelected(selected, selectedFolder, folderState.setCollapsed);
    return { ...model, folders, folderState, selectedFolder };
}

export function NavTree(props: NavTreeProps): React.JSX.Element {
    const { kind, items, keys, selected, editable } = props;
    // the type labels of the rows come from the lazily loaded HAP dictionary
    const [search, setSearch] = useState("");
    const [menu, setMenu] = useState<{ id: string; anchor: HTMLElement } | undefined>(undefined);
    const [dialog, setDialog] = useState<NavDialog | undefined>(undefined);
    const navBox = useRef<HTMLDivElement | null>(null);
    const fillHeight = useFillHeight(navBox);
    const scrollBox = useRef<HTMLDivElement | null>(null);
    const rootZone = useRef<HTMLDivElement | null>(null);

    const { rows, root, searching, folders, folderState, selectedFolder } = useNavModel(props, search);
    const focus = useRowFocus(rows, selected, items);
    const actions = useNavActions({
        items,
        keys,
        root,
        searching,
        editable,
        onPatches: props.onPatches,
        folders: folderState,
        restoreAfterWrite: focus.restoreAfterWrite,
    });
    const drag = useNavDrag(editable && !searching, scrollBox);
    const { tree, rootArea } = useNavDrop({
        scrollBox,
        drag,
        rows,
        root,
        folders,
        items,
        keys,
        actions,
        expand: folderState.expand,
        focus,
    });
    const handlers = useRowHandlers({
        rows,
        searching,
        editable,
        focus,
        folders: folderState,
        actions,
        onSelect: props.onSelect,
        onRename: path => setDialog({ type: "rename", path }),
        openMenu: (id, anchor) => setMenu({ id, anchor }),
        startDrag: drag.start,
        endDrag: drag.clear,
    });
    const menuRow = menu === undefined ? undefined : rows.find(row => rowId(row) === menu.id);

    return (
        <Box
            data-testid="yahka-nav"
            ref={navBox}
            sx={{
                // flat, like a panel of admin: no card, no border (the splitter is the divider)
                display: "flex",
                flexDirection: "column",
                minWidth: 0,
                overflow: "hidden",
                position: { md: "sticky" },
                top: { md: FILL_MARGIN },
                // below md the nav sits above the editor: a bounded list; from md on it fills the available height
                maxHeight: { xs: 360, md: "none" },
                height: { md: fillHeight },
            }}
        >
            <NavToolbar
                kind={kind}
                editable={editable}
                search={search}
                onSearch={setSearch}
                onNew={() => props.onNew(folderState.activeFolder ?? selectedFolder ?? [])}
                onNewFolder={() => setDialog({ type: "newFolder", parent: [] })}
                onExpandAll={() => folderState.setCollapsed(new Set())}
                onCollapseAll={() => folderState.setCollapsed(new Set(allFolderIds(root)))}
            />
            <Box
                ref={scrollBox}
                {...tree}
                sx={{ flex: 1, overflowY: "auto", py: 0.5, minHeight: 80, display: "flex", flexDirection: "column" }}
            >
                <NavRows
                    rows={rows}
                    kind={kind}
                    selected={selected}
                    tabStopId={focus.tabStopId}
                    hint={drag.hint}
                    dragKey={drag.dragKey}
                    draggable={drag.enabled}
                    editable={editable}
                    handlers={handlers}
                    setRef={focus.setRef}
                />
                {drag.enabled && drag.dragKey !== undefined ? (
                    <RootDropZone
                        ref={rootZone}
                        hinted={drag.hint?.id === "root"}
                        {...rootArea}
                    />
                ) : null}
            </Box>
            {drag.overlay ? (
                <DragOverlay
                    {...drag.overlay}
                    kind={kind}
                    onHide={drag.hideOverlay}
                    dropMark={() => {
                        const hint = drag.hint;
                        const rect =
                            hint?.id === "root"
                                ? rootZone.current?.getBoundingClientRect()
                                : hint && focus.rectOf(hint.id);
                        return hint && rect ? { position: hint.position, rect } : undefined;
                    }}
                />
            ) : null}
            <NavRowMenu
                anchor={menu?.anchor}
                row={menuRow}
                kind={kind}
                searching={searching}
                root={root}
                onClose={() => setMenu(undefined)}
                onDialog={setDialog}
                onReorder={actions.reorder}
                onNew={props.onNew}
                onDuplicate={props.onDuplicate}
                onRemove={props.onRemove}
            />
            <NavDialogs
                dialog={dialog}
                items={items}
                keys={keys}
                folders={folders}
                actions={actions}
                onClose={() => setDialog(undefined)}
            />
        </Box>
    );
}

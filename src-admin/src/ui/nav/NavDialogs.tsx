// The dialogs of the tree: new folder, rename, move to folder, dissolve.
import type React from "react";
import { labelInFolder, parseFolderPath } from "@yahka/shared-config";
import { t } from "../../i18n";
import type { listFolders } from "../../lib/grouping";
import { ConfirmDialog } from "../ConfirmDialog";
import { FolderNameDialog, MoveDialog } from "./dialogs";
import type { INavActions } from "./useNavActions";

type Node = Record<string, any>;

export type NavDialog =
    | { type: "newFolder"; parent: string[] }
    | { type: "rename"; path: string[] }
    | { type: "move"; key: string }
    | { type: "dissolve"; path: string[] };

export function NavDialogs(props: {
    dialog: NavDialog | undefined;
    items: readonly Node[];
    keys: readonly string[];
    folders: ReturnType<typeof listFolders>;
    actions: INavActions;
    onClose: () => void;
}): React.JSX.Element {
    const { dialog, items, keys, actions, onClose } = props;
    const moveKey = dialog?.type === "move" ? dialog.key : undefined;
    const moveIndex = moveKey === undefined ? -1 : keys.indexOf(moveKey);
    const moveItemNode = moveIndex >= 0 ? items[moveIndex] : undefined;
    const dissolvePath = dialog?.type === "dissolve" ? dialog.path : undefined;
    const folderChoices = props.folders.map(f => ({ path: f.path, depth: f.depth, label: f.path.join(" / ") }));

    return (
        <>
            {dialog?.type === "newFolder" ? (
                <FolderNameDialog
                    title={t("yahka.tree.newFolder")}
                    confirmLabel={t("yahka.tree.create")}
                    initial=""
                    folders={folderChoices}
                    parent={dialog.parent}
                    onCancel={onClose}
                    onSubmit={(name, parent) => {
                        actions.addFolder(parent, name);
                        onClose();
                    }}
                />
            ) : null}
            {dialog?.type === "rename" ? (
                <FolderNameDialog
                    title={t("yahka.tree.renameFolder")}
                    confirmLabel={t("yahka.tree.rename")}
                    initial={dialog.path[dialog.path.length - 1] ?? ""}
                    onCancel={onClose}
                    onSubmit={name => {
                        actions.rename(dialog.path, name);
                        onClose();
                    }}
                />
            ) : null}
            {dialog?.type === "move" && moveItemNode && moveKey !== undefined ? (
                <MoveDialog
                    name={labelInFolder(items, moveItemNode, t("yahka.tree.topLevel")) || t("yahka_unnamed")}
                    currentPath={parseFolderPath(moveItemNode.groupString)}
                    folders={folderChoices}
                    onCancel={onClose}
                    onMove={path => {
                        onClose();
                        actions.moveToFolder(moveKey, path);
                    }}
                />
            ) : null}
            <ConfirmDialog
                open={dissolvePath !== undefined}
                title={t("yahka.tree.dissolveFolder")}
                text={t("yahka.tree.dissolveText", {
                    name: dissolvePath?.[dissolvePath.length - 1] ?? "",
                })}
                confirmLabel={t("yahka.tree.dissolve")}
                color="primary"
                onCancel={onClose}
                onConfirm={() => {
                    if (dissolvePath) {
                        actions.dissolve(dissolvePath);
                    }
                    onClose();
                }}
            />
        </>
    );
}

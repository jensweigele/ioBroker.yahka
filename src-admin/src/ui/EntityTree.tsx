// Shared by the devices tab and the cameras tab: a navigation pane (ui/nav) next to the editor card, validation,
// stable-key selection (no array indices) and identity-safe actions.
import React, { useEffect, useMemo, useRef, useState } from "react";
import { Box } from "@mui/material";
import { labelInFolder, type IValidationIssue } from "@yahka/shared-config";
import { t } from "../i18n";
import { collect } from "../lib/identity";
import { KeyRegistry } from "../lib/keys";
import { updateByKey } from "../lib/tree";
import { errorSummary, issuesFor, type ValidationScope } from "../lib/validation";
import { ConfirmDialog } from "./ConfirmDialog";
import { EditorCard } from "./entities/EditorCard";
import { cameraEnabled, folderSiblings, hapIdErrorOf } from "./entities/entityItems";
import { useEntityActions } from "./entities/useEntityActions";
import { useShowIssue } from "./entities/useShowIssue";
import { NavTree } from "./nav/NavTree";
import { Splitter, useNavWidth } from "./nav/Splitter";
import { NewDeviceDialog } from "./newdevice/NewDeviceDialog";
import { ValidationPanel } from "./ValidationPanel";

type Node = Record<string, any>;

export interface IEditorProps {
    item: Node;
    itemKey: string;
    onChange: (next: Node) => void;

    /** names of the other items in the same folder */
    otherNames: string[];
    usernames: string[];
    editable: boolean;
    report: (id: string, error?: string) => void;

    /** this item's new duplicate HomeKit-ID, with the way to the other one */
    hapIdError?: { message: string; onShow: () => void };
}

export interface EntityTreeProps {
    data: Record<string, any>;

    /** the config as loaded or last saved, when the host knows it */
    loaded?: Record<string, any>;
    attr: string;
    items: Node[];

    /** writes the new list (the caller hands the FULL native to `onChange`) */
    writeItems: (items: Node[]) => void;
    onError?: (attr: string, error?: string) => void;
    scope: ValidationScope;
    editable: boolean;
    kind: "device" | "camera";
    foreignUsernames: string[];

    /** cameras only */
    makeNew?: (count: number, usernames: string[]) => Node;
    renderEditor: (props: IEditorProps) => React.JSX.Element;
    testId: string;
}

/** Checks the config after every change. `report` adds errors only an editor can know, for example invalid JSON. */
function useValidation(props: EntityTreeProps): {
    issues: IValidationIssue[];
    report: (id: string, error?: string) => void;
} {
    const { data, loaded, attr, onError, scope, editable } = props;
    const [reports, setReports] = useState<Record<string, string>>({});
    const issues: IValidationIssue[] = useMemo(
        () => (editable ? issuesFor(data as never, scope, loaded as never) : []),
        [data, scope, loaded, editable],
    );
    const summary = useMemo(() => {
        const parts = [errorSummary(issues), ...Object.values(reports)].filter(Boolean);
        return parts.length === 0 ? undefined : parts.join("\n");
    }, [issues, reports]);
    useEffect(() => {
        onError?.(attr, summary);
    }, [summary, attr, onError]);
    // errors are kept per attr and stay when the tab unmounts, unless it clears them
    useEffect(() => () => onError?.(attr, undefined), [attr, onError]);

    const report = React.useCallback((id: string, error?: string): void => {
        setReports(previous => {
            if (error === undefined) {
                if (!(id in previous)) {
                    return previous;
                }
                const { [id]: _removed, ...rest } = previous;
                return rest;
            }
            return previous[id] === error ? previous : { ...previous, [id]: error };
        });
    }, []);

    return { issues, report };
}

/** What the devices and cameras tabs share: tree, editor, problems and all actions. */
export function EntityTree(props: EntityTreeProps): React.JSX.Element {
    const { data, items, writeItems, editable, kind, foreignUsernames } = props;
    const registry = useRef(new KeyRegistry(kind === "camera" ? "c" : "d")).current;
    const keys = registry.sync(items);
    const [selected, setSelected] = useState<string | undefined>(undefined);
    const [pendingDelete, setPendingDelete] = useState<string | undefined>(undefined);

    /** the folder in which the "New device" dialog starts; undefined while it is closed */
    const [newFolder, setNewFolder] = useState<string[] | undefined>(undefined);
    const editorCard = useRef<HTMLDivElement | null>(null);
    const [navWidth, setNavWidth] = useNavWidth();
    const { issues, report } = useValidation(props);

    const allUsernames = useMemo(() => [...collect("username", items), ...foreignUsernames], [items, foreignUsernames]);
    const selectedIndex = selected === undefined ? -1 : keys.indexOf(selected);
    const selectedItem = selectedIndex >= 0 ? items[selectedIndex] : undefined;
    const { show, onShow } = useShowIssue(keys, setSelected, editorCard);
    const { duplicate, remove, applyPatches } = useEntityActions({
        registry,
        items,
        ident: typeof data?.bridge?.ident === "string" ? data.bridge.ident : "",
        writeItems,
        usernames: allUsernames,
        selected,
        select: setSelected,
    });

    const editor: IEditorProps | undefined =
        selectedItem && selected !== undefined
            ? {
                  item: selectedItem,
                  itemKey: selected,
                  editable,
                  report,
                  hapIdError: hapIdErrorOf(issues, data, selectedIndex, onShow),
                  otherNames: collect("name", folderSiblings(items, selectedItem)),
                  usernames: allUsernames,
                  onChange: next => writeItems(updateByKey(registry, items, selected, () => next)),
              }
            : undefined;

    /** Takes over the new device from the dialog and selects it. */
    const created = (next: Node[], item: Node): void => {
        setNewFolder(undefined);
        // the nav expands the folder of a selected item
        setSelected(registry.keyOf(item));
        writeItems(next);
    };
    const pendingEntry = pendingDelete === undefined ? undefined : items[keys.indexOf(pendingDelete)];
    const pendingName = labelInFolder(items, pendingEntry, t("yahka.tree.topLevel")) || t("yahka_unnamed");

    return (
        <Box
            sx={{ width: "100%" }}
            data-testid={props.testId}
        >
            <ValidationPanel
                issues={issues}
                native={data}
                list={kind === "camera" ? "cameras" : "devices"}
                onShow={onShow}
            />
            <Box
                sx={{
                    display: "grid",
                    gridTemplateColumns: { xs: "1fr", md: `${navWidth}px auto minmax(0, 1fr)` },
                    gap: { xs: 2, md: 0 },
                    alignItems: "start",
                }}
            >
                <NavTree
                    kind={kind}
                    items={items}
                    keys={keys}
                    isEnabled={kind === "camera" ? cameraEnabled : undefined}
                    selected={selected}
                    onSelect={setSelected}
                    editable={editable}
                    onNew={setNewFolder}
                    onDuplicate={duplicate}
                    onRemove={setPendingDelete}
                    onPatches={applyPatches}
                />
                <Splitter
                    width={navWidth}
                    onChange={setNavWidth}
                />
                <EditorCard
                    ref={editorCard}
                    editor={editor}
                    renderEditor={props.renderEditor}
                    show={show}
                    onDuplicate={duplicate}
                    onRemove={setPendingDelete}
                />
            </Box>
            {newFolder ? (
                <NewDeviceDialog
                    kind={kind}
                    data={data}
                    items={items}
                    folder={newFolder}
                    makeNewCamera={() => props.makeNew?.(items.length + 1, allUsernames) ?? {}}
                    onCancel={() => setNewFolder(undefined)}
                    onCreate={created}
                />
            ) : null}
            <ConfirmDialog
                open={pendingDelete !== undefined}
                title={t("Remove")}
                text={t('Remove "%s"? Its HomeKit pairing data is kept, but the configuration is lost.', pendingName)}
                confirmLabel={t("Remove")}
                onCancel={() => setPendingDelete(undefined)}
                onConfirm={() => {
                    if (pendingDelete !== undefined) {
                        setPendingDelete(undefined);
                        remove(pendingDelete);
                    }
                }}
            />
        </Box>
    );
}

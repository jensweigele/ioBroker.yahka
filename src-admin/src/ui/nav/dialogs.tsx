import type React from "react";
import { useState } from "react";
import { Dialog, DialogContent, DialogTitle, FormControlLabel, Radio, RadioGroup } from "@mui/material";
import { sameFolder } from "./navPaths";
import { isValidFolderName } from "@yahka/shared-config";
import { t } from "../../i18n";
import { DialogButtons } from "../DialogButtons";
import { TextInput } from "../TextInput";
import { FolderSelect, parsePathKey, pathKey, type IFolderChoice } from "../newdevice/FolderSelect";

/** Asks for the name of a new or renamed folder. */
export function FolderNameDialog(props: {
    title: string;
    confirmLabel: string;
    initial: string;

    /** with `folders`: the dialog also asks for the parent folder, `parent` is the preselected one ([] = top level) */
    folders?: readonly IFolderChoice[];
    parent?: readonly string[];
    onSubmit: (name: string, parent: string[]) => void;
    onCancel: () => void;
}): React.JSX.Element {
    const [name, setName] = useState(props.initial);
    const [parentKey, setParentKey] = useState(pathKey(props.parent ?? []));
    const valid = isValidFolderName(name);
    const submit = (): void => {
        if (valid) {
            props.onSubmit(name.trim(), parsePathKey(parentKey));
        }
    };
    return (
        <Dialog
            open
            onClose={props.onCancel}
            fullWidth
            maxWidth="xs"
            data-testid="yahka-folder-dialog"
        >
            <DialogTitle>{props.title}</DialogTitle>
            <DialogContent>
                <TextInput
                    autoFocus
                    margin="dense"
                    label={t("yahka.tree.folderName")}
                    value={name}
                    onChange={setName}
                    onKeyDown={event => {
                        if (event.key === "Enter") {
                            event.preventDefault();
                            submit();
                        }
                    }}
                    error={name !== "" && !valid}
                    helperText={name !== "" && !valid ? t("yahka.tree.folderNameInvalid") : undefined}
                    testId="yahka-folder-name"
                />
                {props.folders ? (
                    <FolderSelect
                        label={t("yahka.tree.parentFolder")}
                        value={parentKey}
                        choices={props.folders}
                        onChange={setParentKey}
                        testId="yahka-folder-parent"
                    />
                ) : null}
            </DialogContent>
            <DialogButtons
                label={props.confirmLabel}
                disabled={!valid}
                onConfirm={submit}
                onCancel={props.onCancel}
            />
        </Dialog>
    );
}

/** Moves an entry to another folder without drag and drop, for keyboard and touch. */
export function MoveDialog(props: {
    name: string;
    currentPath: readonly string[];
    folders: readonly IFolderChoice[];
    onMove: (path: string[]) => void;
    onCancel: () => void;
}): React.JSX.Element {
    const { currentPath, folders } = props;
    const [target, setTarget] = useState<string>(JSON.stringify(currentPath));
    const [sub, setSub] = useState("");
    const parent: string[] = JSON.parse(target);
    const subValid = sub.trim() === "" || isValidFolderName(sub);
    const destination = sub.trim() === "" ? parent : [...parent, sub.trim()];
    const unchanged = sameFolder(destination, currentPath);
    return (
        <Dialog
            open
            onClose={props.onCancel}
            fullWidth
            maxWidth="xs"
            data-testid="yahka-move-dialog"
        >
            <DialogTitle>{t("yahka.tree.moveTitle", { name: props.name })}</DialogTitle>
            <DialogContent>
                <RadioGroup
                    aria-label={t("yahka.tree.moveTo")}
                    value={target}
                    onChange={event => setTarget(event.target.value)}
                >
                    <FormControlLabel
                        value={JSON.stringify([])}
                        control={<Radio size="small" />}
                        label={t("yahka.tree.topLevel")}
                    />
                    {folders.map(folder => (
                        <FormControlLabel
                            key={folder.path.join("/").toLowerCase()}
                            value={JSON.stringify(folder.path)}
                            control={<Radio size="small" />}
                            label={folder.label}
                            sx={{ ml: folder.depth * 2 }}
                        />
                    ))}
                </RadioGroup>
                <TextInput
                    margin="dense"
                    label={t("yahka.tree.newSubfolder")}
                    value={sub}
                    onChange={setSub}
                    error={!subValid}
                    helperText={!subValid ? t("yahka.tree.folderNameInvalid") : undefined}
                    testId="yahka-move-new"
                />
            </DialogContent>
            <DialogButtons
                label={t("yahka.tree.move")}
                disabled={!subValid || unchanged}
                onConfirm={() => props.onMove(destination)}
                onCancel={props.onCancel}
                testId="yahka-move-confirm"
            />
        </Dialog>
    );
}

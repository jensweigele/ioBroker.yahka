// The card next to the navigation: breadcrumb with duplicate and remove, and the editor of the selected item.
import type React from "react";
import { Box, Breadcrumbs, IconButton, Tooltip, Typography } from "@mui/material";
import { parseFolderPath } from "@yahka/shared-config";
import { t } from "../../i18n";
import type { IEditorProps } from "../EntityTree";
import { CopyIcon, DeleteIcon } from "../icons";
import { ShowContext, type IShowRequest } from "../show";

export interface EditorCardProps {
    /** where "Show" looks for the field */
    ref: React.Ref<HTMLDivElement>;

    /** what the editor of the selected item gets; undefined: nothing is selected */
    editor: IEditorProps | undefined;
    renderEditor: (props: IEditorProps) => React.JSX.Element;
    show: IShowRequest | undefined;
    onDuplicate: (key: string) => void;
    onRemove: (key: string) => void;
}

const nameShown = (item: Record<string, any>): string =>
    typeof item.name === "string" && item.name !== "" ? item.name : t("yahka_unnamed");

export function EditorCard({ ref, editor, ...props }: EditorCardProps): React.JSX.Element {
    return (
        <Box
            sx={{ minWidth: 0 }}
            data-testid="yahka-editor-card"
            ref={ref}
        >
            {editor ? (
                <>
                    <Box
                        sx={{
                            display: "flex",
                            alignItems: "center",
                            gap: 1,
                            px: 2,
                            py: 1,
                            borderBottom: 1,
                            borderColor: "divider",
                        }}
                    >
                        <Breadcrumbs
                            separator="›"
                            aria-label={t("yahka.tree.breadcrumb")}
                            sx={{ flex: 1, minWidth: 0 }}
                            data-testid="yahka-breadcrumb"
                        >
                            {parseFolderPath(editor.item.groupString).map((segment, index) => (
                                <Typography
                                    key={index}
                                    variant="body2"
                                    color="text.secondary"
                                >
                                    {segment}
                                </Typography>
                            ))}
                            <Typography
                                variant="subtitle1"
                                sx={{ fontWeight: 600, wordBreak: "break-word" }}
                                aria-current="page"
                            >
                                {nameShown(editor.item)}
                            </Typography>
                        </Breadcrumbs>
                        <Tooltip title={t("Duplicate")}>
                            <span>
                                <IconButton
                                    size="small"
                                    aria-label={t("Duplicate")}
                                    disabled={!editor.editable}
                                    onClick={() => props.onDuplicate(editor.itemKey)}
                                >
                                    <CopyIcon />
                                </IconButton>
                            </span>
                        </Tooltip>
                        <Tooltip title={t("Remove")}>
                            <span>
                                <IconButton
                                    size="small"
                                    aria-label={t("Remove")}
                                    disabled={!editor.editable}
                                    onClick={() => props.onRemove(editor.itemKey)}
                                >
                                    <DeleteIcon />
                                </IconButton>
                            </span>
                        </Tooltip>
                    </Box>
                    <Box
                        key={editor.itemKey}
                        data-testid="yahka-editor"
                        sx={{ p: 2 }}
                        {...(editor.editable ? {} : { inert: true, style: { opacity: 0.6 } })}
                    >
                        <ShowContext.Provider value={props.show}>{props.renderEditor(editor)}</ShowContext.Provider>
                    </Box>
                </>
            ) : (
                <Typography
                    color="text.secondary"
                    sx={{ p: 3 }}
                >
                    {t("Select a device to edit it.")}
                </Typography>
            )}
        </Box>
    );
}

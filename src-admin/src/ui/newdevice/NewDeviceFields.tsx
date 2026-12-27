// The fields of the New device modal: name, folder (with a new subfolder) and where the device comes from.
import type React from "react";
import { Box, FormControl, FormControlLabel, FormLabel, Radio, RadioGroup, Stack } from "@mui/material";
import { t } from "../../i18n";
import { WithTip } from "../help/FieldTip";
import { TextInput } from "../TextInput";
import { FolderSelect, type IFolderChoice } from "./FolderSelect";

export type NewDeviceSource = "empty" | "detect";

export function NameField(props: {
    value: string;
    onChange: (value: string) => void;
    onKeyDown: (event: React.KeyboardEvent) => void;

    /** the name exists in the folder: `finalName` is used instead */
    taken: boolean;
    finalName: string;
}): React.JSX.Element {
    const { taken, finalName } = props;
    const trimmed = props.value.trim();
    return (
        <TextInput
            autoFocus
            label={t("yahka.newdevice.name")}
            tip="name"
            value={props.value}
            onChange={props.onChange}
            onKeyDown={props.onKeyDown}
            error={trimmed === ""}
            helperText={
                taken
                    ? t("yahka.newdevice.nameTaken", { name: finalName })
                    : trimmed === ""
                      ? t("yahka.newdevice.nameRequired")
                      : undefined
            }
            testId="yahka-newdevice-name"
        />
    );
}

export function FolderFields(props: {
    folderKey: string;
    choices: IFolderChoice[];
    onFolder: (key: string) => void;
    sub: string;
    onSub: (sub: string) => void;
    subValid: boolean;
    onKeyDown: (event: React.KeyboardEvent) => void;
}): React.JSX.Element {
    const { subValid } = props;
    return (
        <Stack
            direction={{ xs: "column", sm: "row" }}
            spacing={2}
        >
            <Box sx={{ flex: 1 }}>
                <WithTip
                    tip="group"
                    label={t("yahka.newdevice.folder")}
                >
                    <FolderSelect
                        label={t("yahka.newdevice.folder")}
                        value={props.folderKey}
                        choices={props.choices}
                        onChange={props.onFolder}
                        testId="yahka-newdevice-folder"
                    />
                </WithTip>
            </Box>
            <TextInput
                sx={{ flex: 1 }}
                label={t("yahka.tree.newSubfolder")}
                value={props.sub}
                onChange={props.onSub}
                onKeyDown={props.onKeyDown}
                error={!subValid}
                helperText={!subValid ? t("yahka.tree.folderNameInvalid") : undefined}
                testId="yahka-newdevice-subfolder"
            />
        </Stack>
    );
}

export function SourceField(props: {
    value: NewDeviceSource;
    onChange: (value: NewDeviceSource) => void;
    canDetect: boolean;
}): React.JSX.Element {
    return (
        <FormControl>
            <FormLabel id="yahka-newdevice-source-label">{t("yahka.newdevice.source")}</FormLabel>
            <RadioGroup
                aria-labelledby="yahka-newdevice-source-label"
                value={props.value}
                onChange={event => props.onChange(event.target.value as NewDeviceSource)}
            >
                <FormControlLabel
                    value="empty"
                    control={<Radio size="small" />}
                    label={t("yahka.newdevice.sourceEmpty")}
                />
                <FormControlLabel
                    value="detect"
                    control={<Radio size="small" />}
                    disabled={!props.canDetect}
                    label={t("yahka.newdevice.sourceDetect")}
                />
            </RadioGroup>
        </FormControl>
    );
}

// The first section of a device or camera: on or off, its name and the texts HomeKit shows about it.
import type React from "react";
import { Box } from "@mui/material";
import { t } from "../../i18n";
import { FieldGrid, LabeledCheckbox, SectionTitle } from "../Fields";
import { TextInput } from "../TextInput";
import { FirmwareField } from "./FirmwareField";

const IDENTITY_LABELS = { manufacturer: "Manufacturer", model: "Model", serial: "Serial" } as const;

export function IdentityFields(props: {
    node: Record<string, any>;
    enabled: boolean;
    nameLabel: string;

    /** below the name */
    nameInfo?: React.ReactNode;

    /** names of the others in the same folder (for the uniqueness warning) */
    otherNames: readonly string[];
    onPatch: (patch: Record<string, unknown>) => void;
    editable: boolean;

    /** further fields */
    children?: React.ReactNode;
}): React.JSX.Element {
    const { node, onPatch, editable } = props;
    const named = typeof node.name === "string";
    const duplicate = named && node.name !== "" && props.otherNames.includes(node.name);
    return (
        <>
            <SectionTitle>{t("yahka.tree.sectionIdentity")}</SectionTitle>
            <LabeledCheckbox
                label={t("Enabled")}
                tip="enabled"
                checked={props.enabled}
                onChange={enabled => onPatch({ enabled })}
                disabled={!editable}
            />
            <FieldGrid>
                <Box>
                    <TextInput
                        label={props.nameLabel}
                        value={node.name}
                        onChange={name => onPatch({ name })}
                        disabled={!editable}
                        tip="name"
                        error={duplicate}
                        helperText={duplicate ? t("This name is already used in this folder.") : undefined}
                        placeholder={named ? undefined : t("yahka_unnamed")}
                        testId="yahka-name"
                        field="name"
                    />
                    {props.nameInfo}
                </Box>
                {(["manufacturer", "model", "serial"] as const).map(field => (
                    <TextInput
                        key={field}
                        label={t(IDENTITY_LABELS[field])}
                        value={node[field]}
                        onChange={value => onPatch({ [field]: value })}
                        disabled={!editable}
                        tip={field}
                    />
                ))}
                <FirmwareField
                    value={node.firmware}
                    onChange={firmware => onPatch({ firmware })}
                    disabled={!editable}
                />
                {props.children}
            </FieldGrid>
        </>
    );
}

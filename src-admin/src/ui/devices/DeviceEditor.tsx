import type React from "react";
import { Box } from "@mui/material";
import { t } from "../../i18n";
import { AvailabilityConversion } from "./AvailabilityConversion";
import { CategorySelect } from "./CategorySelect";
import { HapIdField, type HapIdFieldProps } from "./HapIdField";
import { ownDevicePatch } from "../../lib/identity";
import { setFields } from "../../lib/tree";
import { toInputString } from "../../lib/value";
import { LabeledCheckbox } from "../Fields";
import { WithTip } from "../help/FieldTip";
import { ObjectIdField } from "../ObjectIdField";
import { ServicesEditor } from "../services/ServicesEditor";
import { HomeKitName, IdentityWarning, PublishFields, useInitial } from "./common";
import { IdentityFields } from "./IdentityFields";

type Node = Record<string, any>;

export interface DeviceEditorProps {
    device: Node;
    onChange: (next: Node) => void;

    /** names of the other devices in the same folder (for the uniqueness warning) */
    otherNames: readonly string[];

    /** usernames in use elsewhere (for a fresh username when "publish as own device" is switched on) */
    usernames: readonly string[];
    editable: boolean;

    /** a new duplicate HomeKit-ID, shown at the field */
    hapIdError?: HapIdFieldProps["error"];

    /** the name HomeKit gets while the folder names are switched on ('' without a name); undefined while off */
    homeKitName?: string;
}

/** True when the Home app would treat the renamed device as a new one, so the user has to be warned. */
export function renameChangesIdentity(device: Node): boolean {
    return device.publishAsOwnDevice !== true && (typeof device.hapUuidSeed !== "string" || device.hapUuidSeed === "");
}

export function DeviceEditor(props: DeviceEditorProps): React.JSX.Element {
    const { device, onChange, otherNames, usernames, editable, hapIdError, homeKitName } = props;
    const patch = (p: Record<string, unknown>): void => onChange(setFields(device, p));
    const initialName = useInitial(device.name);
    const name = typeof device.name === "string" ? device.name : "";
    const renamed = name !== (typeof initialName === "string" ? initialName : "");
    const category = toInputString(device.category);
    const own = device.publishAsOwnDevice === true;

    return (
        <Box>
            <IdentityFields
                node={device}
                enabled={device.enabled !== false}
                nameLabel={t("Name")}
                nameInfo={
                    <>
                        {homeKitName !== undefined && (own || homeKitName !== "") ? (
                            <HomeKitName
                                text={
                                    own
                                        ? t("yahka.tree.homeKitNameOwn")
                                        : t("yahka.tree.homeKitName", { name: homeKitName })
                                }
                            />
                        ) : null}
                        <IdentityWarning
                            show={renamed && renameChangesIdentity(device)}
                            text={t(
                                "Renaming changes the HomeKit identity of this device: it is added as a new accessory and has to be set up again in the Home app.",
                            )}
                            testId="yahka-rename-warning"
                        />
                    </>
                }
                otherNames={otherNames}
                onPatch={patch}
                editable={editable}
            >
                <WithTip
                    tip="category"
                    label={t("Category")}
                >
                    <CategorySelect
                        label={t("Category")}
                        value={category}
                        disabled={!editable}
                        onChange={value => patch({ category: value })}
                    />
                </WithTip>
                <HapIdField
                    device={device}
                    onPatch={patch}
                    editable={editable}
                    error={hapIdError}
                />
            </IdentityFields>
            <AvailabilityConversion
                device={device}
                onPatch={patch}
                editable={editable}
            >
                <ObjectIdField
                    label={t("Availability state")}
                    value={typeof device.availableState === "string" ? device.availableState : undefined}
                    onChange={value =>
                        patch({
                            availableState: value ?? "",
                            // a conversion without a state means nothing: it goes with it
                            ...(value?.trim()
                                ? {}
                                : {
                                      availableStateConversionFunction: undefined,
                                      availableStateConversionParameters: undefined,
                                  }),
                        })
                    }
                    tip="availableState"
                    disabled={!editable}
                />
            </AvailabilityConversion>
            <Box sx={{ mt: 2 }}>
                <LabeledCheckbox
                    label={t("Publish as own device")}
                    tip="publishAsOwn"
                    checked={own}
                    disabled={!editable}
                    onChange={checked => {
                        patch(
                            checked
                                ? { publishAsOwnDevice: true, ...ownDevicePatch(device, usernames) }
                                : { publishAsOwnDevice: false },
                        );
                    }}
                />
                {own ? (
                    <PublishFields
                        node={device}
                        onPatch={patch}
                        disabled={!editable}
                        idPrefix="device"
                    />
                ) : null}
            </Box>
            <Box>
                <ServicesEditor
                    services={Array.isArray(device.services) ? device.services : []}
                    ownerEnabled={device.enabled !== false}
                    onChange={services => patch({ services })}
                />
            </Box>
        </Box>
    );
}

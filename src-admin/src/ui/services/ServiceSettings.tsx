// The settings of a service: flags, name, type, subtype and the service it links to.
import type React from "react";
import { Box, Checkbox, FormControlLabel, MenuItem, TextField } from "@mui/material";
import { REMOVED_SERVICE_TYPES, SERVICE_TYPE_ALIASES, subTypeText, type ISubTypeRule } from "@yahka/shared-config";
import { t } from "../../i18n";
import { effectiveServiceType } from "../../lib/hap";
import { serviceLabel } from "../../lib/hapLabels";
import { FieldGrid } from "../Fields";
import { TextInput } from "../TextInput";
import { ServiceTypeSelect } from "./ServiceTypeSelect";

type Node = Record<string, any>;

export interface ServiceSettingsProps {
    service: Node;

    /** the other services with a name, as JSON `[{ name, type }]` (for "Link to") */
    links: string;
    subtypeRequired: boolean;
    subtypeReason: ISubTypeRule["reason"];
    index: number;

    /** writes one field of the service */
    onSet: (field: string, value: unknown) => void;
}

/** enabled, primary, hidden */
function ServiceFlags(props: Pick<ServiceSettingsProps, "service" | "onSet">): React.JSX.Element {
    const { service, onSet: set } = props;
    const enabled = service.enabled ?? true;
    return (
        <Box
            sx={{
                display: "flex",
                flexDirection: { xs: "column", sm: "row" },
                flexWrap: "wrap",
                gap: { xs: 0, sm: 2 },
                mb: 3,
            }}
        >
            <FormControlLabel
                control={
                    <Checkbox
                        checked={enabled}
                        onChange={event => set("enabled", event.target.checked)}
                    />
                }
                label={t("Enabled")}
            />
            <FormControlLabel
                control={
                    <Checkbox
                        checked={Boolean(service.isPrimary)}
                        onChange={event => set("isPrimary", event.target.checked)}
                    />
                }
                label={t("Primary Service")}
            />
            <FormControlLabel
                control={
                    <Checkbox
                        checked={Boolean(service.isHidden)}
                        onChange={event => set("isHidden", event.target.checked)}
                    />
                }
                label={t("Hidden Service")}
            />
        </Box>
    );
}

/** the subtype, with what the validator says about it */
function SubtypeField(props: {
    value: string;
    index: number;
    required: boolean;
    reason: ISubTypeRule["reason"];
    onChange: (value: string) => void;
}): React.JSX.Element {
    const { reason } = props;
    const subtypeProblem = reason !== undefined;
    const subtypeHelp =
        reason === undefined
            ? undefined
            : reason === "duplicate"
              ? t("yahka.validation.subtypeInline.duplicate")
              : t("yahka.validation.subtypeInline.missing");

    return (
        <TextInput
            label={t("Service Subtype")}
            value={props.value}
            onChange={props.onChange}
            required={props.required}
            error={subtypeProblem}
            helperText={subtypeHelp}
            testId="yahka-service-subtype"
            field={`service.${props.index}.subType`}
        />
    );
}

/** "Link to": another service of the same owner, stored by its name */
function LinkField(props: {
    value: string;
    links: string;
    onChange: (value: string | undefined) => void;
}): React.JSX.Element {
    // the stored value is the name of the other service; the type's label is shown behind it
    const linkOptions = JSON.parse(props.links) as Array<{ name: string; type: string }>;
    const linkValue = props.value;
    if (linkValue !== "" && !linkOptions.some(entry => entry.name === linkValue)) {
        linkOptions.push({ name: linkValue, type: "" });
    }

    return (
        <TextField
            select
            label={t("Link to")}
            value={linkValue}
            onChange={event => props.onChange(event.target.value || undefined)}
            fullWidth
            variant="standard"
        >
            <MenuItem value="">
                <em>&nbsp;</em>
            </MenuItem>
            {linkOptions.map(option => (
                <MenuItem
                    key={option.name}
                    value={option.name}
                >
                    {option.name}
                    {option.type ? (
                        <Box
                            component="span"
                            sx={{ ml: 1, fontSize: "0.8em", color: "text.secondary" }}
                        >
                            {serviceLabel(option.type)}
                        </Box>
                    ) : null}
                </MenuItem>
            ))}
        </TextField>
    );
}

export function ServiceSettings(props: ServiceSettingsProps): React.JSX.Element {
    const { service, links, index, subtypeRequired, subtypeReason, onSet: set } = props;
    const storedType = typeof service.type === "string" ? service.type : "";
    const shownType = effectiveServiceType(storedType);
    const removedType = REMOVED_SERVICE_TYPES.includes(storedType);
    const name = typeof service.name === "string" ? service.name : "";

    return (
        <>
            <ServiceFlags
                service={service}
                onSet={set}
            />

            <FieldGrid>
                <TextInput
                    label={t("Service Name")}
                    value={name}
                    onChange={value => set("name", value)}
                />
                <ServiceTypeSelect
                    label={t("Service Type")}
                    value={shownType}
                    onChange={type => set("type", type)}
                    error={removedType}
                    helperText={
                        removedType
                            ? t(
                                  "This type no longer exists in HAP-NodeJS 2; the service is skipped at runtime. Please remove it.",
                              )
                            : SERVICE_TYPE_ALIASES.get(storedType)
                              ? t('Stored as "%s", served as "%s".', storedType, shownType)
                              : undefined
                    }
                />
                <SubtypeField
                    value={subTypeText(service.subType)}
                    index={index}
                    required={subtypeRequired}
                    reason={subtypeReason}
                    onChange={value => set("subType", value)}
                />
                <LinkField
                    value={typeof service.linkTo === "string" ? service.linkTo : ""}
                    links={links}
                    onChange={value => set("linkTo", value)}
                />
            </FieldGrid>
        </>
    );
}

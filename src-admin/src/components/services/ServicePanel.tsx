import React, { useMemo, useState } from "react";
import {
    Accordion,
    AccordionDetails,
    AccordionSummary,
    Box,
    Button,
    Checkbox,
    FormControlLabel,
    IconButton,
    MenuItem,
    TextField,
    Typography,
} from "@mui/material";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import AddIcon from "@mui/icons-material/Add";
import DeleteIcon from "@mui/icons-material/Delete";
import { I18n } from "@iobroker/gui-components";
import type { IServiceConfig } from "../../types/config";
import { useSettings } from "../../context/SettingsContext";
import { clone } from "../../utils/value";
import { FieldGrid } from "../common/Fields";
import { CharacteristicRow } from "./CharacteristicRow";
import { appendCharacteristicIfMissing, buildCharacteristicRows } from "./helpers";

export interface ServicePanelProps {
    service: IServiceConfig;
    services: IServiceConfig[];
    index: number;
    onChange: (service: IServiceConfig) => void;
    onDelete: () => void;
}

export function ServicePanel(props: ServicePanelProps): React.JSX.Element {
    const { service, services, index, onChange, onDelete } = props;
    const { hapMeta } = useSettings();
    const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
    const [newCustomCharacteristic, setNewCustomCharacteristic] = useState("");

    const serviceTypes = useMemo(() => Object.keys(hapMeta.services).sort(), [hapMeta.services]);
    const customCharacteristics = useMemo(
        () =>
            Object.entries(hapMeta.characteristics)
                .map(([value, definition]) => ({
                    value,
                    label: definition.displayName || definition.name || value,
                }))
                .sort((a, b) => a.label.localeCompare(b.label)),
        [hapMeta.characteristics],
    );

    const rows = useMemo(() => buildCharacteristicRows(hapMeta, service), [hapMeta, service]);

    const updateService = (mutator: (draft: IServiceConfig) => void): void => {
        const next = clone(service);
        mutator(next);
        onChange(next);
    };

    const linkOptions = services.filter((_, entryIndex) => entryIndex !== index);
    const linkValue = service.linkTo ?? "";
    const linkHasCurrentValue =
        linkValue !== "" && !linkOptions.some(entry => entry.name === linkValue);
    const typeOptions = serviceTypes.includes(service.type) || service.type === ""
        ? serviceTypes
        : [...serviceTypes, service.type];

    const setRowExpanded = (name: string, nextExpanded: boolean): void => {
        setExpanded(previous => {
            const next = new Set(previous);
            if (nextExpanded) {
                next.add(name);
            } else {
                next.delete(name);
            }
            return next;
        });
    };

    const addCustomCharacteristic = (): void => {
        const name = newCustomCharacteristic;
        if (!name) {
            return;
        }
        const exists = (service.characteristics || []).some(entry => entry.name === name);
        if (!exists) {
            onChange(
                appendCharacteristicIfMissing(service, name, {
                    name,
                    enabled: true,
                    customCharacteristic: true,
                }),
            );
        }
        setExpanded(previous => new Set(previous).add(name));
        setNewCustomCharacteristic("");
    };

    const enabled = service.enabled ?? true;

    return (
        <Accordion
            variant="outlined"
            disableGutters
            defaultExpanded={!service.type}
            sx={{ mb: 2 }}
        >
            <AccordionSummary expandIcon={<ExpandMoreIcon />}>
                <Box
                    sx={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: 1,
                        width: "100%",
                    }}
                >
                    <Typography
                        sx={{
                            color: enabled ? "text.primary" : "text.disabled",
                            fontWeight: 600,
                            wordBreak: "break-word",
                        }}
                    >
                        {service.name || I18n.t("Service")}
                        {service.type ? ` [${service.type}]` : ""}
                    </Typography>
                    <IconButton
                        size="small"
                        color="error"
                        aria-label={I18n.t("Delete")}
                        onClick={event => {
                            event.stopPropagation();
                            onDelete();
                        }}
                    >
                        <DeleteIcon fontSize="small" />
                    </IconButton>
                </Box>
            </AccordionSummary>
            <AccordionDetails>
                <Box
                    sx={{
                        display: "flex",
                        flexDirection: { xs: "column", sm: "row" },
                        flexWrap: "wrap",
                        gap: { xs: 0, sm: 2 },
                    }}
                >
                    <FormControlLabel
                        control={
                            <Checkbox
                                checked={enabled}
                                onChange={event =>
                                    updateService(draft => {
                                        draft.enabled = event.target.checked;
                                    })
                                }
                            />
                        }
                        label={I18n.t("Enabled")}
                    />
                    <FormControlLabel
                        control={
                            <Checkbox
                                checked={Boolean(service.isPrimary)}
                                onChange={event =>
                                    updateService(draft => {
                                        draft.isPrimary = event.target.checked;
                                    })
                                }
                            />
                        }
                        label={I18n.t("Primary Service")}
                    />
                    <FormControlLabel
                        control={
                            <Checkbox
                                checked={Boolean(service.isHidden)}
                                onChange={event =>
                                    updateService(draft => {
                                        draft.isHidden = event.target.checked;
                                    })
                                }
                            />
                        }
                        label={I18n.t("Hidden Service")}
                    />
                </Box>

                <FieldGrid>
                    <TextField
                        label={I18n.t("Service Name")}
                        value={service.name ?? ""}
                        onChange={event =>
                            updateService(draft => {
                                draft.name = event.target.value;
                            })
                        }
                        fullWidth
                        size="small"
                    />
                    <TextField
                        select
                        label={I18n.t("Service Type")}
                        value={service.type ?? ""}
                        onChange={event =>
                            updateService(draft => {
                                draft.type = event.target.value;
                            })
                        }
                        fullWidth
                        size="small"
                    >
                        {service.type === "" ? (
                            <MenuItem value="">
                                <em>&nbsp;</em>
                            </MenuItem>
                        ) : null}
                        {typeOptions.map(type => (
                            <MenuItem
                                key={type}
                                value={type}
                            >
                                {type}
                            </MenuItem>
                        ))}
                    </TextField>
                    <TextField
                        label={I18n.t("Service Subtype")}
                        value={service.subType ?? ""}
                        onChange={event =>
                            updateService(draft => {
                                draft.subType = event.target.value;
                            })
                        }
                        fullWidth
                        size="small"
                    />
                    <TextField
                        select
                        label={I18n.t("Link to")}
                        value={linkValue}
                        onChange={event =>
                            updateService(draft => {
                                draft.linkTo = event.target.value || undefined;
                            })
                        }
                        fullWidth
                        size="small"
                    >
                        <MenuItem value="">
                            <em>&nbsp;</em>
                        </MenuItem>
                        {linkOptions.map((entry, entryIndex) => (
                            <MenuItem
                                key={`${entry.name}-${entryIndex}`}
                                value={entry.name}
                            >
                                {entry.name}
                            </MenuItem>
                        ))}
                        {linkHasCurrentValue ? (
                            <MenuItem value={linkValue}>{linkValue}</MenuItem>
                        ) : null}
                    </TextField>
                </FieldGrid>

                <Typography
                    variant="subtitle1"
                    sx={{ mt: 3, mb: 1, fontWeight: 600 }}
                >
                    {I18n.t("Characteristics")}
                </Typography>
                <Box sx={{ display: "flex", flexDirection: "column", gap: 1 }}>
                    {rows.map(row => (
                        <CharacteristicRow
                            key={row.name}
                            service={service}
                            name={row.name}
                            charDef={row.charDef}
                            charConfig={row.charConfig}
                            required={row.charDef?.optional === false}
                            expanded={expanded.has(row.name)}
                            onExpandedChange={nextExpanded => setRowExpanded(row.name, nextExpanded)}
                            onChange={onChange}
                        />
                    ))}
                </Box>

                <Box
                    sx={{
                        mt: 2,
                        display: "flex",
                        flexDirection: { xs: "column", sm: "row" },
                        alignItems: { xs: "stretch", sm: "center" },
                        gap: 1,
                    }}
                >
                    <TextField
                        select
                        label={I18n.t("Custom Characteristic")}
                        value={newCustomCharacteristic}
                        onChange={event => setNewCustomCharacteristic(event.target.value)}
                        fullWidth
                        size="small"
                    >
                        <MenuItem value="">
                            <em>&nbsp;</em>
                        </MenuItem>
                        {customCharacteristics.map(entry => (
                            <MenuItem
                                key={entry.value}
                                value={entry.value}
                            >
                                {entry.label}
                            </MenuItem>
                        ))}
                    </TextField>
                    <Button
                        variant="outlined"
                        startIcon={<AddIcon />}
                        onClick={addCustomCharacteristic}
                        disabled={!newCustomCharacteristic}
                        sx={{ whiteSpace: "nowrap" }}
                    >
                        {I18n.t("Add")}
                    </Button>
                </Box>
            </AccordionDetails>
        </Accordion>
    );
}

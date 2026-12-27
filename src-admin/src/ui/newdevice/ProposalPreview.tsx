// Preview of one detected proposal in the New device modal: kind and status, notes, the
// relay kind, the services with their characteristics (human labels, state id, In/Out, conversion) and a manual pick
// for each missing required characteristic.
import type React from "react";
import { Alert, Box, Chip, MenuItem, Stack, TextField, Typography } from "@mui/material";
import { pickState, removeService, setSocketKind, type IProposal, type TSocketKind } from "@yahka/autoconfig";
import { t } from "../../i18n";
import { CONVERSION_CATALOG } from "../../lib/conversion";
import { serviceLabel } from "../../lib/hapLabels";
import { statusTextColor } from "../contrast";
import { ProposalService } from "./ProposalService";
import { StateLine } from "./StateLine";
import { functionLabel } from "./stateLines";

/** Notes with their own text (`yahka.newdevice.note.<id>`). All others get a general one. */
export const KNOWN_NOTES = [
    "lossy-mode",
    "mode-not-switchable",
    "mode-const",
    "relay-in-cover-device",
    "internal-sensor",
    "non-boolean-state",
    "color-temperature-unit-unknown",
    "addon-sensor",
    "cover-in-relay-mode",
    "mode-unknown",
    "position-unknown",
    "shelly-meter-only",
    "shelly-buttons-only",
] as const;

const SOCKET_KINDS: readonly TSocketKind[] = ["Switch", "Outlet", "Lightbulb"];

const STATUS_COLOR = { ok: "success", partial: "warning", unsupported: "default" } as const;

export function noteText(note: string): string {
    return (KNOWN_NOTES as readonly string[]).includes(note)
        ? t(`yahka.newdevice.note.${note}`)
        : t("yahka.newdevice.note.other", { note });
}

export function ProposalPreview(props: {
    proposal: IProposal;
    onChange: (next: IProposal) => void;
}): React.JSX.Element {
    const { proposal: p, onChange } = props;
    const notes = p.notes.filter(n => !n.startsWith("unsupported-type:"));
    return (
        <Stack
            spacing={1.5}
            data-testid="yahka-newdevice-preview"
        >
            <Stack
                direction="row"
                spacing={1}
                sx={{ alignItems: "center", flexWrap: "wrap", rowGap: 0.5 }}
            >
                <Typography variant="subtitle2">{t("yahka.newdevice.detectedAs")}</Typography>
                {[...new Set(p.services.map(s => s.type))].map(type => (
                    <Chip
                        key={type}
                        size="small"
                        label={serviceLabel(type)}
                    />
                ))}
                <Chip
                    size="small"
                    color={STATUS_COLOR[p.status]}
                    variant="outlined"
                    sx={theme =>
                        STATUS_COLOR[p.status] === "default"
                            ? {}
                            : { color: statusTextColor(theme, STATUS_COLOR[p.status] as "success" | "warning") }
                    }
                    label={t(`yahka.newdevice.status.${p.status}`)}
                    data-testid="yahka-newdevice-status"
                />
            </Stack>
            {notes.length > 0 ? (
                <Alert
                    severity="info"
                    data-testid="yahka-newdevice-notes"
                >
                    <Box
                        component="ul"
                        sx={{ m: 0, pl: 2 }}
                    >
                        {notes.map(n => (
                            <li key={n}>{noteText(n)}</li>
                        ))}
                    </Box>
                </Alert>
            ) : null}
            {p.availability ? (
                <Typography
                    variant="body2"
                    component="div"
                    data-testid="yahka-newdevice-availability"
                >
                    <StateLine
                        line={{ label: t("Availability state"), value: p.availability.state }}
                        suffix={
                            p.availability.conversion
                                ? ` (${functionLabel(CONVERSION_CATALOG, p.availability.conversion)})`
                                : undefined
                        }
                    />
                </Typography>
            ) : null}
            {p.socketKind ? (
                <TextField
                    select
                    variant="standard"
                    label={t("yahka.newdevice.socketKind")}
                    value={p.socketKind}
                    onChange={event => onChange(setSocketKind(p, event.target.value as TSocketKind))}
                    sx={{ maxWidth: 260 }}
                    slotProps={{ htmlInput: { "data-testid": "yahka-newdevice-socketkind" } }}
                >
                    {SOCKET_KINDS.map(kind => (
                        <MenuItem
                            key={kind}
                            value={kind}
                        >
                            {serviceLabel(kind)}
                        </MenuItem>
                    ))}
                </TextField>
            ) : null}
            {p.services.map((service, serviceIndex) => (
                <ProposalService
                    key={`${service.type}-${serviceIndex}`}
                    service={service}
                    missing={p.missing.filter(m => m.serviceIndex === serviceIndex)}
                    removable={p.services.length > 1}
                    onRemove={() => onChange(removeService(p, serviceIndex))}
                    onPick={(characteristic, id) => onChange(pickState(p, serviceIndex, characteristic, id))}
                />
            ))}
        </Stack>
    );
}

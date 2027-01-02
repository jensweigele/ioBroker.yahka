// One detected service: its characteristics as a table, and a pick for each missing required one.
import type React from "react";
import { Alert, Box, Button, Stack, Table, TableBody, TableCell, TableHead, TableRow, Typography } from "@mui/material";
import type { IProposal } from "@yahka/autoconfig";
import { t } from "../../i18n";
import { CONVERSION_CATALOG, IN_OUT_CATALOG, displayConversion } from "../../lib/conversion";
import { characteristicLabel, serviceLabel } from "../../lib/hapLabels";
import { alertSx, statusTextColor } from "../contrast";
import { MissingPick } from "./MissingPick";
import { StateLine } from "./StateLine";
import { functionLabel, stateLines } from "./stateLines";

export function ProposalService(props: {
    service: IProposal["services"][number];
    missing: IProposal["missing"];

    /** another service is left without it */
    removable: boolean;
    onRemove: () => void;
    onPick: (characteristic: string, stateId: string) => void;
}): React.JSX.Element {
    const { service, missing } = props;
    const title = `${serviceLabel(service.type)}${service.subType ? ` (${service.subType})` : ""}`;
    return (
        <Box data-testid="yahka-newdevice-service">
            <Stack
                direction="row"
                sx={{ alignItems: "center" }}
            >
                <Typography
                    variant="subtitle2"
                    component="h3"
                    sx={{ flex: 1 }}
                >
                    {title}
                </Typography>
                {missing.length > 0 && props.removable ? (
                    <Button
                        size="small"
                        sx={theme => ({ color: statusTextColor(theme, "warning") })}
                        onClick={props.onRemove}
                    >
                        {t("yahka.newdevice.removeService", { service: title })}
                    </Button>
                ) : null}
            </Stack>
            <Table
                size="small"
                aria-label={title}
            >
                <TableHead>
                    <TableRow>
                        <TableCell>{t("yahka.newdevice.col.characteristic")}</TableCell>
                        <TableCell>{t("yahka.newdevice.col.state")}</TableCell>
                        <TableCell>{t("yahka.newdevice.col.inOut")}</TableCell>
                        <TableCell>{t("yahka.newdevice.col.conversion")}</TableCell>
                    </TableRow>
                </TableHead>
                <TableBody>
                    {service.characteristics.map(c => (
                        <TableRow key={c.name}>
                            <TableCell>{characteristicLabel(c.name)}</TableCell>
                            <TableCell>
                                {/* a floor for the column: below it, long segments would break early */}
                                <Box sx={{ minWidth: "18ch" }}>
                                    {stateLines(c).map((line, index) => (
                                        <StateLine
                                            key={index}
                                            line={line}
                                        />
                                    ))}
                                </Box>
                            </TableCell>
                            <TableCell>{functionLabel(IN_OUT_CATALOG, c.inOutFunction)}</TableCell>
                            <TableCell>
                                {functionLabel(CONVERSION_CATALOG, displayConversion(c.conversionFunction))}
                            </TableCell>
                        </TableRow>
                    ))}
                </TableBody>
            </Table>
            {missing.map(m => (
                <Box
                    key={m.characteristic}
                    data-testid="yahka-newdevice-missing"
                >
                    <Alert
                        severity="warning"
                        sx={{ my: 1, ...alertSx("warning") }}
                    >
                        {t("yahka.newdevice.missing", {
                            characteristic: characteristicLabel(m.characteristic),
                        })}
                    </Alert>
                    <MissingPick
                        characteristic={m.characteristic}
                        onPick={id => props.onPick(m.characteristic, id)}
                    />
                </Box>
            ))}
        </Box>
    );
}

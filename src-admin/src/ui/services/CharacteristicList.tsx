// The characteristics of a service: one row each.
import type React from "react";
import { useMemo } from "react";
import { Box, Typography } from "@mui/material";
import { t } from "../../i18n";
import { buildCharacteristicRows } from "../../lib/hap";
import { CharacteristicRow, type ICharacteristicHandlers } from "./CharacteristicRow";

type Node = Record<string, any>;

export function CharacteristicList(props: {
    service: Node;
    serviceIndex: number;
    expanded: ReadonlySet<string>;
    handlers: ICharacteristicHandlers;
}): React.JSX.Element {
    const { service } = props;
    const rows = useMemo(() => buildCharacteristicRows(service), [service]);
    return (
        <>
            <Typography
                variant="subtitle1"
                sx={{ mt: 3, mb: 1, fontWeight: 600 }}
            >
                {t("Characteristics")}
            </Typography>
            <Box sx={{ display: "flex", flexDirection: "column", gap: 1 }}>
                {rows.map(row => (
                    <CharacteristicRow
                        key={row.name}
                        serviceIndex={props.serviceIndex}
                        name={row.name}
                        charDef={row.charDef}
                        charConfig={row.charConfig}
                        required={row.charDef?.optional === false}
                        expanded={props.expanded.has(row.name)}
                        handlers={props.handlers}
                    />
                ))}
            </Box>
        </>
    );
}

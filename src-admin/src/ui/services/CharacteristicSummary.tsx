// The closed card of a characteristic: its name and marks, the info tip and delete.
import type React from "react";
import { Box, Chip, IconButton, Typography } from "@mui/material";
import { t } from "../../i18n";
import type { IHapCharacteristic } from "../../lib/hap";
import { isCommunityName } from "../../lib/hapLabels";
import { CharacteristicInfoTip } from "../help/HapInfo";
import { DeleteIcon } from "../icons";
import { TypeMarks } from "../TypeMarks";

export function CharacteristicSummary(props: {
    name: string;
    label: string;
    charDef?: IHapCharacteristic;
    enabled: boolean;
    required: boolean;
    custom: boolean;
    onDelete: () => void;
}): React.JSX.Element {
    const { name, label, charDef, enabled, required, custom } = props;
    return (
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
                component="div"
                sx={{
                    color: enabled ? "text.primary" : "text.disabled",
                    wordBreak: "break-word",
                }}
            >
                {label}
                {required ? (
                    <Box
                        component="span"
                        role="img"
                        data-testid="yahka-char-required"
                        aria-label={t("Required")}
                        title={t("Required")}
                        sx={{ ml: 0.5, color: "error.main", cursor: "help" }}
                    >
                        *
                    </Box>
                ) : null}
                <TypeMarks
                    label={label}
                    id={name}
                    community={isCommunityName(name)}
                    testId="yahka-char-id"
                />
                {custom ? (
                    <Chip
                        size="small"
                        label={t("custom")}
                        sx={{ ml: 1 }}
                    />
                ) : null}
            </Typography>
            <Box sx={{ display: "flex", alignItems: "center", flexShrink: 0 }}>
                <CharacteristicInfoTip
                    name={name}
                    charDef={charDef}
                />
                <IconButton
                    size="small"
                    aria-label={`${t("Delete")} ${label} (${name})`}
                    onClick={event => {
                        event.stopPropagation();
                        props.onDelete();
                    }}
                >
                    <DeleteIcon />
                </IconButton>
            </Box>
        </Box>
    );
}

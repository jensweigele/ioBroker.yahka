// The closed panel of a service: its name, type and marks, the info tip and delete.
import type React from "react";
import { Box, IconButton, Typography } from "@mui/material";
import { t } from "../../i18n";
import { isCommunityService } from "../../lib/hap";
import { serviceLabel } from "../../lib/hapLabels";
import { ServiceInfoTip } from "../help/HapInfo";
import { DeleteIcon } from "../icons";
import { TypeMarks } from "../TypeMarks";

export function ServiceSummary(props: {
    name: string;

    /** the type the runtime serves ('' without one) */
    type: string;
    enabled: boolean;
    onDelete: () => void;
}): React.JSX.Element {
    const { name, type: shownType, enabled } = props;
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
                {name || t("Service")}
                {shownType ? ` [${serviceLabel(shownType)}]` : ""}
                <TypeMarks
                    label={serviceLabel(shownType)}
                    id={shownType}
                    community={isCommunityService(shownType)}
                />
            </Typography>
            <Box sx={{ display: "flex", alignItems: "center", flexShrink: 0 }}>
                <ServiceInfoTip type={shownType} />
                <IconButton
                    size="small"
                    aria-label={t("Delete service")}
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

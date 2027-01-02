// The clickable part of a row: kind icon, name and markers.
import type React from "react";
import { Box, ButtonBase, Tooltip, Typography } from "@mui/material";
import { t } from "../../i18n";
import { BlockIcon, WarningIcon } from "../icons";
import type { NavRowViewProps } from "./NavRowView";
import { DIMMED } from "../contrast";
import { rowIcon } from "./rowIcon";
import { rowIndent } from "./rowIndent";

/** folders: the number of items; items: the marks and the kind of the first service */
function RowMarks(props: NavRowViewProps): React.JSX.Element {
    const { folder, kind, secondary } = props;
    return folder ? (
        <Typography
            variant="caption"
            component="span"
            data-testid="yahka-folder-count"
            sx={{ pr: 0.5, opacity: DIMMED, fontVariantNumeric: "tabular-nums" }}
        >
            {props.count}
        </Typography>
    ) : (
        <>
            {props.duplicate ? (
                <Tooltip title={t("This name is already used in this folder.")}>
                    <WarningIcon
                        fontSize="small"
                        color="warning"
                        data-testid="yahka-duplicate-marker"
                    />
                </Tooltip>
            ) : null}
            {props.enabled ? null : (
                <Tooltip title={t("Disabled")}>
                    <Box
                        component="span"
                        role="img"
                        data-testid="yahka-disabled-marker"
                        sx={{ display: "flex", flexShrink: 0, pr: 0.5, opacity: DIMMED }}
                    >
                        <BlockIcon fontSize="small" />
                    </Box>
                </Tooltip>
            )}
            {kind === "device" && props.own ? (
                <Typography
                    variant="caption"
                    component="span"
                    noWrap
                    sx={{ pr: 0.5, opacity: DIMMED }}
                >
                    {t("own device")}
                </Typography>
            ) : null}
            {secondary ? (
                <Typography
                    variant="caption"
                    component="span"
                    noWrap
                    data-testid="yahka-entry-secondary"
                    sx={{ maxWidth: "40%", pr: 0.5, opacity: DIMMED }}
                >
                    {secondary}
                </Typography>
            ) : null}
        </>
    );
}

export function NavRowContent(props: NavRowViewProps & { onClick: () => void }): React.JSX.Element {
    const { folder, kind, name } = props;
    const dim = !folder && !props.enabled;
    const icon = rowIcon(props, kind);
    return (
        <ButtonBase
            onClick={props.onClick}
            tabIndex={-1}
            disableRipple
            sx={{
                flex: 1,
                minWidth: 0,
                display: "flex",
                alignItems: "center",
                justifyContent: "flex-start",
                gap: 1,
                textAlign: "left",
                py: 0,
                pl: rowIndent(props.depth),
                alignSelf: "stretch",
                color: "inherit",
                font: "inherit",
            }}
        >
            <Box
                sx={theme => ({
                    display: "flex",
                    flexShrink: 0,
                    color: folder ? theme.palette.secondary.main : undefined,
                })}
            >
                {icon}
            </Box>
            <Typography
                variant="inherit"
                component="span"
                sx={{
                    minWidth: 0,
                    flexShrink: 1,
                    opacity: dim ? DIMMED : undefined,
                    fontStyle: props.unnamed ? "italic" : undefined,
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                }}
            >
                {name}
            </Typography>
            <Box sx={{ flex: 1, minWidth: 0 }} />
            <RowMarks {...props} />
        </ButtonBase>
    );
}

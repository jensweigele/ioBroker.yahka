import React, { useState } from "react";
import {
    AppBar,
    Box,
    IconButton,
    SwipeableDrawer,
    Toolbar,
    Typography,
    useMediaQuery,
    useTheme,
} from "@mui/material";
import MenuIcon from "@mui/icons-material/Menu";
import { I18n } from "@iobroker/gui-components";
import { useSettings } from "../../context/SettingsContext";
import { DeviceSidebar } from "../devices/DeviceSidebar";
import { DeviceEditor } from "../devices/DeviceEditor";
import yahkaLogo from "../../../../yahka.png";

const SIDEBAR_WIDTH = 360;

export function YahkaConfig(): React.JSX.Element {
    const { selected } = useSettings();
    const theme = useTheme();
    const isMobile = useMediaQuery(theme.breakpoints.down("md"));
    const [drawerOpen, setDrawerOpen] = useState(false);

    return (
        <Box sx={{ display: "flex", flexDirection: "column", height: "100%" }}>
            <AppBar
                position="static"
                color="transparent"
                elevation={0}
                sx={{ borderBottom: 1, borderColor: "divider" }}
            >
                <Toolbar variant="dense" sx={{ gap: 1 }}>
                    {isMobile ? (
                        <IconButton
                            edge="start"
                            color="inherit"
                            aria-label={I18n.t("Devices")}
                            onClick={() => setDrawerOpen(true)}
                        >
                            <MenuIcon />
                        </IconButton>
                    ) : null}
                    <Box sx={{ display: "flex", alignItems: "center", gap: 1, minWidth: 0 }}>
                        <img
                            src={yahkaLogo}
                            alt=""
                            style={{ height: 28, width: 28, objectFit: "contain" }}
                        />
                        <Typography
                            variant="subtitle1"
                            sx={{ fontWeight: 600, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}
                        >
                            {I18n.t("iobroker.yahka adapter settings")}
                        </Typography>
                    </Box>
                </Toolbar>
            </AppBar>

            <Box sx={{ display: "flex", flex: 1, minHeight: 0 }}>
                {isMobile ? (
                    <SwipeableDrawer
                        open={drawerOpen}
                        onOpen={() => setDrawerOpen(true)}
                        onClose={() => setDrawerOpen(false)}
                        slotProps={{
                            paper: { sx: { width: SIDEBAR_WIDTH, maxWidth: "90vw" } },
                        }}
                    >
                        <DeviceSidebar onNavigate={() => setDrawerOpen(false)} />
                    </SwipeableDrawer>
                ) : (
                    <Box
                        sx={{
                            width: SIDEBAR_WIDTH,
                            flexShrink: 0,
                            borderRight: 1,
                            borderColor: "divider",
                            minHeight: 0,
                        }}
                    >
                        <DeviceSidebar />
                    </Box>
                )}

                <Box
                    component="main"
                    sx={{
                        flex: 1,
                        minWidth: 0,
                        minHeight: 0,
                        overflowY: "auto",
                        backgroundColor: theme.palette.mode === "dark" ? "background.default" : "grey.50",
                    }}
                >
                    <DeviceEditor key={selected ? `${selected.kind}-${"index" in selected ? selected.index : ""}` : "none"} />
                </Box>
            </Box>
        </Box>
    );
}

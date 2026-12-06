import React from "react";
import { Box, Typography } from "@mui/material";
import { useSettings } from "../../context/SettingsContext";
import type { IBridgeConfig, ICameraConfig, IDeviceConfig } from "../../types/config";
import { BridgeEditor } from "./BridgeEditor";
import { CustomDeviceEditor } from "./CustomDeviceEditor";
import { CameraEditor } from "./CameraEditor";

export function DeviceEditor(): React.JSX.Element {
    const { selected, getConfig } = useSettings();
    const config = getConfig(selected);

    if (!selected || !config) {
        return (
            <Box sx={{ p: 3 }}>
                <Typography color="text.secondary">Select a device to edit it.</Typography>
            </Box>
        );
    }

    if (selected.kind === "bridge") {
        return <BridgeEditor config={config as IBridgeConfig} />;
    }

    if (selected.kind === "camera") {
        return <CameraEditor config={config as ICameraConfig} index={selected.index} />;
    }

    return <CustomDeviceEditor config={config as IDeviceConfig} index={selected.index} />;
}

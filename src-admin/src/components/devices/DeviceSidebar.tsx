import React, { useMemo, useState } from "react";
import {
    Box,
    Button,
    Alert,
    CircularProgress,
    Divider,
    IconButton,
    List,
    ListItemButton,
    ListItemText,
    Menu,
    MenuItem,
    Snackbar,
    TextField,
    Tooltip,
    Typography,
} from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import PhotoCameraIcon from "@mui/icons-material/PhotoCamera";
import ContentCopyIcon from "@mui/icons-material/ContentCopy";
import DeleteIcon from "@mui/icons-material/Delete";
import DevicesOtherIcon from "@mui/icons-material/DevicesOther";
import RouterIcon from "@mui/icons-material/Router";
import { DialogSelectID, I18n } from "@iobroker/gui-components";
import ChannelDetector from "@iobroker/type-detector";
import { useSettings, sameRef, type SelectedRef } from "../../context/SettingsContext";
import { isBridgeConfig, isIPCameraConfig, type ICameraConfig, type IDeviceConfig } from "../../types/config";
import { FFMPEG_DEFAULT_COMMAND_LINE } from "../../types/config";
import { buildAutoConfiguration } from "../../../../shared/autoConfigure";

interface DeviceSidebarProps {
    onNavigate?: () => void;
}

interface ListEntry {
    ref: SelectedRef;
    name: string;
    duplicateNumber?: number;
    group: string;
    icon: React.ReactNode;
    enabled: boolean;
}

function localizedValue(value: unknown): string | undefined {
    if (typeof value === "string") {
        return value;
    }
    if (value && typeof value === "object") {
        const values = value as Record<string, unknown>;
        for (const language of ["en", "de"]) {
            if (typeof values[language] === "string") {
                return values[language] as string;
            }
        }
        const firstValue = Object.values(values).find(item => typeof item === "string");
        return typeof firstValue === "string" ? firstValue : undefined;
    }
    return undefined;
}

export function DeviceSidebar({ onNavigate }: DeviceSidebarProps): React.JSX.Element {
    const {
        bridge,
        cameras,
        allDevices,
        selected,
        setSelected,
        mutateBridge,
        mutateCameras,
        socket,
        theme,
        themeType,
        adapterName,
        imagePrefix,
    } = useSettings();
    const [search, setSearch] = useState("");
    const [addDeviceAnchor, setAddDeviceAnchor] = useState<HTMLElement | null>(null);
    const [selectObjectOpen, setSelectObjectOpen] = useState(false);
    const [detectError, setDetectError] = useState<string>();
    const [detectSuccess, setDetectSuccess] = useState(false);
    const [detecting, setDetecting] = useState(false);

    const entries = useMemo<ListEntry[]>(() => {
        const list: ListEntry[] = [];
        for (const entry of allDevices) {
            const { ref, config } = entry;
            const enabled = isBridgeConfig(config) ? true : config.enabled !== false;
            if (ref.kind === "bridge") {
                list.push({
                    ref,
                    name: config.name || I18n.t("Bridge Properties"),
                    group: "",
                    icon: <RouterIcon fontSize="small" />,
                    enabled,
                });
            } else if (ref.kind === "camera") {
                list.push({
                    ref,
                    name: config.name,
                    group: config.groupString || "",
                    icon: <PhotoCameraIcon fontSize="small" />,
                    enabled,
                });
            } else {
                list.push({
                    ref,
                    name: config.name,
                    group: config.groupString || "",
                    icon: <DevicesOtherIcon fontSize="small" />,
                    enabled,
                });
            }
        }
        const nameCounts = new Map<string, number>();
        for (const entry of list) {
            if (entry.ref.kind === "bridge") {
                continue;
            }
            const name = entry.name.trim();
            if (name) {
                nameCounts.set(name, (nameCounts.get(name) ?? 0) + 1);
            }
        }
        const duplicateCounts = new Map<string, number>();
        for (const entry of list) {
            if (entry.ref.kind === "bridge") {
                continue;
            }
            const name = entry.name.trim();
            if ((nameCounts.get(name) ?? 0) > 1) {
                const duplicateNumber = (duplicateCounts.get(name) ?? 0) + 1;
                duplicateCounts.set(name, duplicateNumber);
                entry.duplicateNumber = duplicateNumber;
            }
        }
        const normalizedSearch = search.trim().toLowerCase();
        const filtered = normalizedSearch ? list.filter(item => item.name.toLowerCase().includes(normalizedSearch)) : list;
        return filtered.sort((a, b) => {
            if (a.ref.kind === "bridge") {
                return -1;
            }
            if (b.ref.kind === "bridge") {
                return 1;
            }
            return a.name.localeCompare(b.name);
        });
    }, [allDevices, search]);

    const groups = useMemo(() => {
        const map = new Map<string, ListEntry[]>();
        for (const entry of entries) {
            if (entry.ref.kind === "bridge") {
                continue;
            }
            const key = entry.group.trim() || "";
            const bucket = map.get(key) ?? [];
            bucket.push(entry);
            map.set(key, bucket);
        }
        return [...map.entries()].sort((a, b) => {
            if (!a[0]) {
                return 1;
            }
            if (!b[0]) {
                return -1;
            }
            return a[0].localeCompare(b[0]);
        });
    }, [entries]);

    const bridgeEntry = entries.find(entry => entry.ref.kind === "bridge");

    const handleSelect = (ref: SelectedRef): void => {
        setSelected(ref);
        onNavigate?.();
    };

    const addDevice = (): void => {
        const device: IDeviceConfig = {
            configType: "customdevice",
            manufacturer: "",
            model: "",
            name: `<new device ${allDevices.length}>`,
            serial: "",
            firmware: "",
            enabled: true,
            category: 1,
            services: [],
            availableState: "",
        };
        mutateBridge(draft => {
            draft.devices = draft.devices || [];
            draft.devices.push(device);
        });
        const index = (bridge.devices?.length ?? 0);
        setSelected({ kind: "device", index });
        onNavigate?.();
    };

    const addDetectedDevice = async (value: string | string[]): Promise<void> => {
        setSelectObjectOpen(false);
        const objectId = Array.isArray(value) ? value[0] : value;
        if (!objectId) {
            return;
        }

        setDetecting(true);
        setDetectError(undefined);
        setDetectSuccess(false);
        try {
            const objects = await socket.getObjects(true);
            const controls = new ChannelDetector().detect({
                objects,
                id: objectId,
                _keysOptional: Object.keys(objects),
            });
            const detected = buildAutoConfiguration(controls ?? [], objects);
            if (detected.services.length === 0) {
                setDetectError(
                    detected.detectedTypes.length > 0
                        ? `${I18n.t("No supported HomeKit services were found.")} ${I18n.t("Detected types:")} ${detected.detectedTypes.join(", ")}`
                        : I18n.t("No device types were detected for this object."),
                );
                return;
            }

            const common = (objects[objectId] as unknown as { common?: Record<string, unknown> } | undefined)
                ?.common;
            const name = localizedValue(common?.name) || `<new device ${allDevices.length}>`;

            const device: IDeviceConfig = {
                configType: "customdevice",
                manufacturer: localizedValue(common?.manufacturer) || "",
                model: localizedValue(common?.model) || "",
                name,
                serial: localizedValue(common?.serialNumber) || "",
                firmware: localizedValue(common?.firmware) || "",
                enabled: true,
                category: detected.category ?? 1,
                services: detected.services,
                availableState: "",
            };
            const index = bridge.devices?.length ?? 0;
            mutateBridge(draft => {
                draft.devices = draft.devices || [];
                draft.devices.push(device);
            });
            setSelected({ kind: "device", index });
            setDetectSuccess(true);
            onNavigate?.();
        } catch {
            setDetectError(I18n.t("Device detection failed."));
        } finally {
            setDetecting(false);
        }
    };

    const addCamera = (): void => {
        const camera: ICameraConfig = {
            configType: "ipcamera",
            ident: "",
            manufacturer: "",
            model: "",
            name: `<new camera ${allDevices.length}>`,
            serial: "",
            firmware: "",
            port: 0,
            username: generateRandomUsername(),
            pincode: "123-45-678",
            enabled: true,
            source: "",
            codec: "libx264",
            maxWidth: 1920,
            maxHeight: 1080,
            maxFPS: 60,
            verboseLogging: false,
            numberOfStreams: undefined,
            ffmpegCommandLine: structuredClone(FFMPEG_DEFAULT_COMMAND_LINE),
            enableAudio: false,
            services: [],
            devices: [],
        };
        mutateCameras(draft => {
            draft.push(camera);
        });
        setSelected({ kind: "camera", index: cameras.length });
        onNavigate?.();
    };

    const duplicate = (ref: SelectedRef): void => {
        if (ref.kind === "bridge") {
            return;
        }
        if (ref.kind === "device") {
            const source = bridge.devices[ref.index];
            const copy = structuredClone(source);
            copy.name = `${copy.name} copy`;
            copy.serial = "";
            mutateBridge(draft => {
                draft.devices.push(copy);
            });
            setSelected({ kind: "device", index: bridge.devices.length });
        } else {
            const source = cameras[ref.index];
            const copy = structuredClone(source);
            copy.name = `${copy.name} copy`;
            copy.serial = "";
            mutateCameras(draft => {
                draft.push(copy);
            });
            setSelected({ kind: "camera", index: cameras.length });
        }
        onNavigate?.();
    };

    const remove = (ref: SelectedRef): void => {
        if (ref.kind === "bridge") {
            return;
        }
        if (ref.kind === "device") {
            mutateBridge(draft => {
                draft.devices.splice(ref.index, 1);
            });
        } else {
            mutateCameras(draft => {
                draft.splice(ref.index, 1);
            });
        }
        if (sameRef(selected, ref)) {
            setSelected({ kind: "bridge" });
        }
    };

    const renderEntry = (entry: ListEntry): React.JSX.Element => (
        <ListItemButton
            key={`${entry.ref.kind}-${"index" in entry.ref ? entry.ref.index : ""}`}
            selected={sameRef(selected, entry.ref)}
            onClick={() => handleSelect(entry.ref)}
            sx={{
                borderLeft: 4,
                borderColor: "transparent",
                pr: 0.5,
            }}
        >
            <Box sx={{ display: "flex", alignItems: "center", mr: 1, color: "text.secondary" }}>{entry.icon}</Box>
            <ListItemText
                primary={
                    entry.duplicateNumber ? (
                        <>
                            {entry.name}{" "}
                            <Typography component="span" variant="body2" color="text.secondary" sx={{ fontWeight: 400 }}>
                                ({entry.duplicateNumber})
                            </Typography>
                        </>
                    ) : (
                        entry.name
                    )
                }
                slotProps={{
                    primary: { noWrap: true, sx: { fontWeight: 500 } },
                    secondary: { component: "div" },
                }}
                secondary={
                    !entry.enabled ? (
                        <Typography component="span" variant="caption" sx={{ color: "warning.main" }}>
                            {I18n.t("Disabled")}
                        </Typography>
                    ) : undefined
                }
            />
            {entry.ref.kind !== "bridge" ? (
                <Box sx={{ display: "flex", flexShrink: 0 }}>
                    <Tooltip title={I18n.t("Duplicate")}>
                        <IconButton
                            size="small"
                            onClick={event => {
                                event.stopPropagation();
                                duplicate(entry.ref);
                            }}
                        >
                            <ContentCopyIcon fontSize="small" />
                        </IconButton>
                    </Tooltip>
                    <Tooltip title={I18n.t("Remove")}>
                        <IconButton
                            size="small"
                            onClick={event => {
                                event.stopPropagation();
                                remove(entry.ref);
                            }}
                        >
                            <DeleteIcon fontSize="small" />
                        </IconButton>
                    </Tooltip>
                </Box>
            ) : null}
        </ListItemButton>
    );

    return (
        <Box sx={{ display: "flex", flexDirection: "column", height: "100%", minHeight: 0 }}>
            <Box sx={{ p: 2, display: "flex", flexDirection: "column", gap: 1 }}>
                <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap" }}>
                    <Button
                        variant="contained"
                        size="small"
                        startIcon={detecting ? <CircularProgress size={16} color="inherit" /> : <AddIcon />}
                        endIcon={<ExpandMoreIcon />}
                        onClick={event => setAddDeviceAnchor(event.currentTarget)}
                        disabled={detecting}
                        aria-haspopup="menu"
                        aria-expanded={Boolean(addDeviceAnchor)}
                    >
                        {I18n.t("Add Device")}
                    </Button>
                    <Menu
                        anchorEl={addDeviceAnchor}
                        open={Boolean(addDeviceAnchor)}
                        onClose={() => setAddDeviceAnchor(null)}
                    >
                        <MenuItem
                            onClick={() => {
                                setAddDeviceAnchor(null);
                                addDevice();
                            }}
                        >
                            {I18n.t("Add Device Manually")}
                        </MenuItem>
                        <MenuItem
                            onClick={() => {
                                setAddDeviceAnchor(null);
                                setSelectObjectOpen(true);
                            }}
                        >
                            {I18n.t("Auto-detect from ioBroker")}
                        </MenuItem>
                    </Menu>
                    <Button variant="outlined" size="small" startIcon={<AddIcon />} onClick={addCamera}>
                        {I18n.t("Add Camera")}
                    </Button>
                </Box>
                <TextField
                    size="small"
                    fullWidth
                    label={I18n.t("Search")}
                    value={search}
                    onChange={event => setSearch(event.target.value)}
                />
            </Box>
            <Divider />
            <Box className="yahka-scroll-area" sx={{ p: 2, flex: 1, minHeight: 0 }}>
                <List dense disablePadding>
                    {bridgeEntry ? renderEntry(bridgeEntry) : null}
                    {groups.map(([group, groupEntries]) => (
                        <Box key={group || "__no_group__"}>
                            <Typography
                                variant="overline"
                                sx={{ px: 2, pt: 1.5, display: "block", color: "text.secondary" }}
                            >
                                {group || I18n.t("__NO_GROUP_NAME__")}
                            </Typography>
                            {groupEntries.map(renderEntry)}
                        </Box>
                    ))}
                    {groups.length === 0 ? (
                        <Typography variant="body2" sx={{ p: 2 }} color="text.secondary">
                            {search ? I18n.t("NO_DEVICES_FOUND") : I18n.t("NO_DEVICES_FOUND")}
                        </Typography>
                    ) : null}
                </List>
            </Box>
            {selectObjectOpen ? (
                <DialogSelectID
                    dialogName={adapterName}
                    title={I18n.t("Select ioBroker device or channel")}
                    imagePrefix={imagePrefix}
                    theme={theme}
                    themeType={themeType}
                    socket={socket}
                    types={["device", "channel"]}
                    selected=""
                    onClose={() => setSelectObjectOpen(false)}
                    onOk={value => void addDetectedDevice(value ?? "")}
                />
            ) : null}
            <Snackbar
                open={Boolean(detectError)}
                autoHideDuration={7000}
                onClose={() => setDetectError(undefined)}
            >
                <Alert severity="warning" onClose={() => setDetectError(undefined)}>
                    {detectError}
                </Alert>
            </Snackbar>
            <Snackbar
                open={detectSuccess}
                autoHideDuration={10000}
                onClose={() => setDetectSuccess(false)}
            >
                <Box sx={{ display: "flex", flexDirection: "column", gap: 1 }}>
                    <Alert severity="success" onClose={() => setDetectSuccess(false)}>
                        {I18n.t("Device prefilled from ioBroker data.")}
                    </Alert>
                    <Alert severity="warning" onClose={() => setDetectSuccess(false)}>
                        {I18n.t("Detected data may be incomplete or incorrect. Please review all values.")}
                    </Alert>
                </Box>
            </Snackbar>
        </Box>
    );
}

function generateRandomUsername(): string {
    const parts: string[] = [];
    for (let i = 0; i < 6; i++) {
        parts.push(`00${Math.floor(Math.random() * 256).toString(16)}`.slice(-2));
    }
    return parts.join(":");
}

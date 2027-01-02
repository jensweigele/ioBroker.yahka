import type React from "react";
import { useEffect, useState } from "react";
import { Box, IconButton, Tab, Tabs, Tooltip } from "@mui/material";
import { I18n, Utils } from "@iobroker/gui-components";
import { portError, usernameError } from "../lib/fieldRules";
import { isPlainObject } from "../lib/value";
import type { CustomItemProps } from "../types";
import { DownloadIcon, HelpIcon, UploadIcon } from "../ui/icons";
import BridgeTab from "./BridgeTab";
import CameraList from "./CameraList";
import DeviceTree from "./DeviceTree";
import MigrationGate from "./MigrationGate";

interface SettingsProps extends CustomItemProps {
    tab: string;
    onTab: (tab: string) => void;
}

const README = "https://github.com/jensweigele/ioBroker.yahka/blob/master/README.md";
const TABS = [
    { id: "bridge", label: "Bridge" },
    { id: "devices", label: "Devices" },
    { id: "cameras", label: "Cameras" },
];

/** height of GenericApp's save toolbar */
const TOOLBAR = 64;

/**
 * Combines an imported file with the current config. Keeps the identity of the bridge when the file has none, because
 * the pairing would be lost.
 */
function imported(current: Record<string, any>, file: Record<string, any>): Record<string, any> {
    const { configVersion: _, ...kept } = current;
    const bridge = { ...file.bridge };
    for (const key of ["ident", "username", "pincode"]) {
        if (!bridge[key]) {
            bridge[key] = current.bridge?.[key];
        }
    }
    return { ...kept, ...file, bridge };
}

/** Lets the user choose a settings file and reads it. */
function chooseFile(onLoad: (native: Record<string, unknown>) => void): void {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".json";
    input.onchange = () => {
        void input.files?.[0]?.text().then(text => {
            let native: unknown;
            try {
                native = JSON.parse(text);
            } catch {
                native = undefined;
            }
            // without a bridge it is some other file, and importing it would delete all devices
            if (isPlainObject(native) && isPlainObject(native.bridge)) {
                onLoad(native);
            } else {
                window.alert(I18n.t("ra_invalidConfig"));
            }
        });
    };
    input.click();
}

function FileButtons(props: { onImport: () => void; onExport: () => void }): React.JSX.Element {
    return (
        <>
            <Tooltip title={I18n.t("ra_Load configuration from file")}>
                <IconButton onClick={props.onImport}>
                    <UploadIcon />
                </IconButton>
            </Tooltip>
            <Tooltip title={I18n.t("ra_Save configuration to file")}>
                <IconButton onClick={props.onExport}>
                    <DownloadIcon />
                </IconButton>
            </Tooltip>
            <Tooltip title={I18n.t("Help")}>
                <IconButton
                    href={README}
                    target="_blank"
                    rel="noopener noreferrer"
                >
                    <HelpIcon />
                </IconButton>
            </Tooltip>
        </>
    );
}

/** The frame of the page: tabs, import and export, and the notice about a migration. */
export default function Settings(props: SettingsProps): React.JSX.Element {
    const { tab: wanted, onTab, ...item } = props;
    const tab = TABS.some(entry => entry.id === wanted) ? wanted : "bridge";

    /** Counts the imports, to draw all editors again. Otherwise they could write old texts over the imported ones. */
    const [imports, setImports] = useState(0);
    const { onChange, onError, data } = item;

    // reported here, so that they block saving on every tab
    const port = portError(data?.bridge?.port);
    useEffect(() => onError?.("bridge.port", port), [port, onError]);
    const username = usernameError(data?.bridge?.username);
    useEffect(() => onError?.("bridge.username", username && I18n.t(username)), [username, onError]);

    const importFile = (): void =>
        chooseFile(native => {
            onChange(imported(data, native));
            setImports(n => n + 1);
        });

    return (
        <Box sx={{ height: `calc(100% - ${TOOLBAR}px)`, display: "flex", flexDirection: "column" }}>
            <Box sx={{ display: "flex", borderBottom: 1, borderColor: "divider", flexShrink: 0 }}>
                <Tabs
                    value={tab}
                    onChange={(_event, value: string) => onTab(value)}
                    variant="scrollable"
                    sx={{ flex: 1, minWidth: 0 }}
                >
                    {TABS.map(entry => (
                        <Tab
                            key={entry.id}
                            value={entry.id}
                            label={I18n.t(entry.label)}
                        />
                    ))}
                </Tabs>
                <FileButtons
                    onImport={importFile}
                    onExport={() => Utils.generateFile(`yahka.${item.instance ?? 0}.json`, data)}
                />
            </Box>
            <Box sx={{ flex: 1, minHeight: 0, overflow: "auto" }}>
                {/* not on the scrolling box: a sticky element keeps its distance from the padding, so the nav would jump */}
                <Box sx={{ p: 1.25 }}>
                    <MigrationGate
                        key={`gate${imports}`}
                        {...item}
                        attr="_gate"
                    />
                    {tab === "bridge" ? <BridgeTab {...item} /> : null}
                    {tab === "devices" ? (
                        <DeviceTree
                            key={imports}
                            {...item}
                            attr="bridge.devices"
                        />
                    ) : null}
                    {tab === "cameras" ? (
                        <CameraList
                            key={imports}
                            {...item}
                            attr="cameras"
                        />
                    ) : null}
                </Box>
            </Box>
        </Box>
    );
}

import React from "react";
import { CssBaseline, StyledEngineProvider, ThemeProvider } from "@mui/material";
import {
    GenericApp,
    Loader,
    ScrollbarStyles,
    type GenericAppProps,
    type GenericAppSettings,
    type GenericAppState,
} from "@iobroker/gui-components";
import { translations } from "./i18n";
import { YahkaConfig } from "./components/layout/YahkaConfig";
import { SettingsProvider, type IIpAddress, type SelectedRef } from "./context/SettingsContext";
import type { IBridgeConfig, ICameraConfig } from "./types/config";

interface AppState extends GenericAppState {
    ipAddresses: IIpAddress[];
    selected: SelectedRef | null;
}

class App extends GenericApp<GenericAppProps, AppState> {
    constructor(props: GenericAppProps) {
        const extendedProps: GenericAppSettings = {
            ...props,
            adapterName: "yahka",
            encryptedFields: [],
            translations,
        };
        if (window.location.port === "3000") {
            const socketPort = Number(new URLSearchParams(window.location.search).get("port")) || 8081;
            extendedProps.socket = { port: socketPort };
        }
        super(props, extendedProps);
        this.state = {
            ...this.state,
            ipAddresses: [],
            selected: { kind: "bridge" },
        };
    }

    onConnectionReady(): void {
        void this.loadIpAddresses();
    }

    private async loadIpAddresses(): Promise<void> {
        try {
            const ips = await this.getIpAddresses(this.common?.host || "");
            this.setState({ ipAddresses: ips });
        } catch (error) {
            console.warn("Could not load IP addresses", error);
        }
    }

    private handleBridgeChange = (bridge: IBridgeConfig): void => {
        this.updateNativeValue("bridge", bridge);
    };

    private handleCamerasChange = (cameras: ICameraConfig[]): void => {
        this.updateNativeValue("cameras", cameras);
    };

    render(): React.JSX.Element {
        if (!this.state.loaded) {
            return (
                <StyledEngineProvider injectFirst>
                    <ThemeProvider theme={this.state.theme}>
                        <Loader themeType={this.state.themeType} />
                    </ThemeProvider>
                </StyledEngineProvider>
            );
        }

        const bridge = this.state.native.bridge as IBridgeConfig | undefined;
        const cameras = (this.state.native.cameras as ICameraConfig[] | undefined) ?? [];
        const saveToolbarSpace = this.isIFrame && !this.newReact ? 102 : 64;

        return (
            <StyledEngineProvider injectFirst>
                <ThemeProvider theme={this.state.theme}>
                    <ScrollbarStyles theme={this.state.theme} />
                    <CssBaseline />
                    <div className="App" style={{ height: "100%", width: "100%" }}>
                        <div style={{ height: `calc(100% - ${saveToolbarSpace}px)`, width: "100%" }}>
                            {bridge ? (
                                <SettingsProvider
                                    bridge={bridge}
                                    cameras={cameras}
                                    ipAddresses={this.state.ipAddresses}
                                    socket={this.socket}
                                    theme={this.state.theme}
                                    themeType={this.state.themeType}
                                    adapterName="yahka"
                                    imagePrefix="../.."
                                    selected={this.state.selected}
                                    setSelected={selected => this.setState({ selected })}
                                    onChangeBridge={this.handleBridgeChange}
                                    onChangeCameras={this.handleCamerasChange}
                                >
                                    <YahkaConfig />
                                </SettingsProvider>
                            ) : null}
                        </div>
                        {this.renderHelperDialogs()}
                    </div>
                </ThemeProvider>
            </StyledEngineProvider>
        );
    }
}

export default App;

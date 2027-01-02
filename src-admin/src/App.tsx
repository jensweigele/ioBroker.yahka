import type React from "react";
import { StyledEngineProvider, ThemeProvider } from "@mui/material/styles";
import { AdminConnection, I18n, Loader, type GenericAppProps, type GenericAppSettings } from "@iobroker/gui-components";
import Settings from "./components/Settings";
import { translations } from "./i18n";
import { YahkaGenericApp } from "./lib/genericAppOverrides";

/** The settings page. Loading, saving and closing come from ioBroker's `GenericApp`. */
export default class App extends YahkaGenericApp {
    constructor(props: GenericAppProps) {
        super(props, {
            ...props,
            translations,
            // the plain Connection has no getHostByIp (list of network interfaces)
            Connection: AdminConnection as unknown as GenericAppSettings["Connection"],
            // the development server runs on port 3000, admin on port 8081
            ...(window.location.port === "3000" ? { socket: { port: 8081 } } : {}),
        });
    }

    private readonly onTab = (tab: string): void => this.selectTab(tab);

    private renderPage(): React.JSX.Element {
        const { theme, themeType, native, selectedTab } = this.state;
        return (
            <div
                className="App"
                style={{
                    position: "relative",
                    background: theme.palette.background.default,
                    color: theme.palette.text.primary,
                }}
            >
                {/* a new language redraws everything, also what is memoised */}
                <Settings
                    key={I18n.getLanguage()}
                    attr=""
                    data={native}
                    originalData={this.loadedNative}
                    onChange={this.writeNative}
                    onError={this.reportError}
                    instance={this.instance}
                    adapterName={this.adapterName}
                    socket={this.socket}
                    theme={theme}
                    themeType={themeType}
                    tab={selectedTab}
                    onTab={this.onTab}
                />
                {this.renderHelperDialogs()}
            </div>
        );
    }

    render(): React.JSX.Element {
        const { theme, themeType } = this.state;
        return (
            <StyledEngineProvider injectFirst>
                <ThemeProvider theme={theme}>
                    {this.ready ? (
                        this.renderPage()
                    ) : (
                        <>
                            <Loader themeType={themeType} />
                            {this.renderError()}
                        </>
                    )}
                </ThemeProvider>
            </StyledEngineProvider>
        );
    }
}

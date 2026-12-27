// The editors are driven by their props (`data`, `onChange`, socket, theme), not by GenericApp.
import type React from "react";
import { createContext, useContext, useEffect, useMemo, useState } from "react";
import type { Connection, IobTheme, ThemeType } from "@iobroker/gui-components";
import { loadIpAddresses, type IIpAddress } from "../lib/ipaddr";
import type { CustomItemProps } from "../types";

export interface IUiContext {
    socket?: Connection;
    theme?: IobTheme;
    themeType?: ThemeType;
    adapterName: string;
    instance: number;
    imagePrefix: string;
    ipAddresses: IIpAddress[];
}

const UiContext = createContext<IUiContext>({
    adapterName: "yahka",
    instance: 0,
    imagePrefix: "../..",
    ipAddresses: [],
});

/**
 * Gives all parts of the page the connection, the theme and the network interfaces, without passing them through every
 * component.
 */
export function UiProvider(props: {
    item: CustomItemProps;
    children: React.ReactNode;
    ipAddresses?: IIpAddress[];
}): React.JSX.Element {
    const { item } = props;
    const { socket } = item;
    const adapterName = item.adapterName ?? "yahka";
    const instance = item.instance ?? 0;
    const [ips, setIps] = useState<IIpAddress[]>(props.ipAddresses ?? []);
    useEffect(() => {
        if (props.ipAddresses) {
            return;
        }
        let cancelled = false;
        void loadIpAddresses(socket, adapterName, instance).then(list => {
            if (!cancelled) {
                setIps(list);
            }
        });
        return () => {
            cancelled = true;
        };
    }, [socket, adapterName, instance, props.ipAddresses]);
    const value = useMemo<IUiContext>(
        () => ({
            socket,
            theme: item.theme,
            themeType: item.themeType as ThemeType | undefined,
            adapterName,
            instance,
            imagePrefix: "../..",
            ipAddresses: ips,
        }),
        [socket, item.theme, item.themeType, adapterName, instance, ips],
    );
    return <UiContext.Provider value={value}>{props.children}</UiContext.Provider>;
}

/** Access to what `UiProvider` holds. */
export function useUi(): IUiContext {
    return useContext(UiContext);
}

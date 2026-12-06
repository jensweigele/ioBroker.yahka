import React, { createContext, useCallback, useContext, useMemo } from "react";
import type { Connection, IobTheme, ThemeType } from "@iobroker/gui-components";
import {
    ACCESSORY_CATEGORIES,
    type IBridgeConfig,
    type ICameraConfig,
    type IDictionary,
    type IHAPMetaData,
    type IAccessoryCategory,
} from "../types/config";
import hapMetaJson from "../generated/hap-meta.json";

export const hapMeta = hapMetaJson as unknown as IHAPMetaData;
export const accessoryCategories: IDictionary<IAccessoryCategory> = ACCESSORY_CATEGORIES;

export interface IIpAddress {
    name: string;
    address: string;
    family: "ipv4" | "ipv6" | string;
}

export type SelectedRef =
    | { kind: "bridge" }
    | { kind: "device"; index: number }
    | { kind: "camera"; index: number };

export interface DeviceEntry {
    ref: SelectedRef;
    config: IBridgeConfig | ICameraConfig | import("../types/config").IDeviceConfig;
}

export interface SettingsContextValue {
    bridge: IBridgeConfig;
    cameras: ICameraConfig[];
    hapMeta: IHAPMetaData;
    accessoryCategories: IDictionary<IAccessoryCategory>;
    ipAddresses: IIpAddress[];
    socket: Connection;
    theme: IobTheme;
    themeType: ThemeType;
    adapterName: string;
    imagePrefix: string;
    selected: SelectedRef | null;
    setSelected: (ref: SelectedRef | null) => void;
    mutateBridge: (mutator: (draft: IBridgeConfig) => void) => void;
    mutateCameras: (mutator: (draft: ICameraConfig[]) => void) => void;
    allDevices: DeviceEntry[];
    getConfig: (ref: SelectedRef | null) => DeviceEntry["config"] | undefined;
    deviceIsUnique: (ref: SelectedRef) => boolean;
}

const SettingsContext = createContext<SettingsContextValue | null>(null);

export interface SettingsProviderProps {
    bridge: IBridgeConfig;
    cameras: ICameraConfig[];
    ipAddresses: IIpAddress[];
    socket: Connection;
    theme: IobTheme;
    themeType: ThemeType;
    adapterName: string;
    imagePrefix: string;
    selected: SelectedRef | null;
    setSelected: (ref: SelectedRef | null) => void;
    onChangeBridge: (bridge: IBridgeConfig) => void;
    onChangeCameras: (cameras: ICameraConfig[]) => void;
    children: React.ReactNode;
}

export function SettingsProvider(props: SettingsProviderProps): React.JSX.Element {
    const {
        bridge,
        cameras,
        ipAddresses,
        socket,
        theme,
        themeType,
        adapterName,
        imagePrefix,
        selected,
        setSelected,
        onChangeBridge,
        onChangeCameras,
        children,
    } = props;

    const mutateBridge = useCallback(
        (mutator: (draft: IBridgeConfig) => void) => {
            const draft = structuredClone(bridge);
            mutator(draft);
            onChangeBridge(draft);
        },
        [bridge, onChangeBridge],
    );

    const mutateCameras = useCallback(
        (mutator: (draft: ICameraConfig[]) => void) => {
            const draft = structuredClone(cameras);
            mutator(draft);
            onChangeCameras(draft);
        },
        [cameras, onChangeCameras],
    );

    const allDevices = useMemo<DeviceEntry[]>(() => {
        const result: DeviceEntry[] = [{ ref: { kind: "bridge" }, config: bridge }];
        (bridge.devices || []).forEach((config, index) => {
            result.push({ ref: { kind: "device", index }, config });
        });
        cameras.forEach((config, index) => {
            result.push({ ref: { kind: "camera", index }, config });
        });
        return result;
    }, [bridge, cameras]);

    const getConfig = useCallback(
        (ref: SelectedRef | null): DeviceEntry["config"] | undefined => {
            if (!ref) {
                return undefined;
            }
            if (ref.kind === "bridge") {
                return bridge;
            }
            if (ref.kind === "device") {
                return bridge.devices?.[ref.index];
            }
            return cameras[ref.index];
        },
        [bridge, cameras],
    );

    const deviceIsUnique = useCallback(
        (ref: SelectedRef): boolean => {
            const config = getConfig(ref);
            if (!config) {
                return true;
            }
            const normalized = (config.name || "").trim();
            return allDevices.filter(entry => (entry.config.name || "").trim() === normalized).length <= 1;
        },
        [allDevices, getConfig],
    );

    const value: SettingsContextValue = {
        bridge,
        cameras,
        hapMeta,
        accessoryCategories,
        ipAddresses,
        socket,
        theme,
        themeType,
        adapterName,
        imagePrefix,
        selected,
        setSelected,
        mutateBridge,
        mutateCameras,
        allDevices,
        getConfig,
        deviceIsUnique,
    };

    return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export function useSettings(): SettingsContextValue {
    const value = useContext(SettingsContext);
    if (!value) {
        throw new Error("useSettings must be used inside a SettingsProvider");
    }
    return value;
}

export function sameRef(a: SelectedRef | null, b: SelectedRef | null): boolean {
    if (a === b) {
        return true;
    }
    if (!a || !b || a.kind !== b.kind) {
        return false;
    }
    if (a.kind === "bridge") {
        return true;
    }
    return (a as { index: number }).index === (b as { index: number }).index;
}

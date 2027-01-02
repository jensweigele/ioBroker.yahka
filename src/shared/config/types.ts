import type { AdvertiserKind } from "./advertiser";

export interface IDictionary<T> {
    [key: string]: T;
}

// eslint-disable-next-line @typescript-eslint/no-namespace -- public shape of the config types, type-only
export namespace Configuration {
    export type TConfigNodeType = "bridge" | "customdevice" | "ipcamera" | undefined;
    export interface ICharacteristicProperties {
        [key: string]: any;
    }
    export interface ICharacteristicConfig {
        name: string;
        enabled: boolean;
        properties?: ICharacteristicProperties;
        customCharacteristic?: boolean;
        [key: string]: any;
    }

    export interface IServiceConfig {
        name: string;
        enabled?: boolean;
        type: string;
        subType: string;
        linkTo?: string;
        isHidden?: boolean;
        isPrimary?: boolean;
        characteristics: ICharacteristicConfig[];
        [key: string]: any;
    }

    export interface IBaseConfigNode {
        configType: TConfigNodeType;
        name: string;

        /**
         * folder in the settings page, levels joined by "/"; also used for `folderNamesInHomeKit` and in log messages,
         * never for the identity
         */
        groupString?: string;

        /** admin tree order inside the folder (display only, the runtime never reads it); the arrays are never reordered */
        treeOrder?: number;
    }

    export interface IBaseHomeKitDeviceConfig extends IBaseConfigNode {
        manufacturer: string;
        model: string;
        serial: string;
        firmware: string;
    }
    export interface IDeviceConfig extends IBaseHomeKitDeviceConfig {
        enabled: boolean;
        category: number;
        services: IServiceConfig[];
        publishAsOwnDevice?: boolean;
        username?: string;
        pincode?: string;
        port?: number;
        useLegacyAdvertiser?: boolean;
        useCiaoAdvertiser?: boolean;

        /** v1: advertiser enum, dual-written together with the legacy flags */
        advertiser?: AdvertiserKind;

        /**
         * v1: the HomeKit identity of the device (bridged devices only). Never change it: the Home app would see a new
         * device and lose its room and automations.
         */
        hapUuidSeed?: string;
        interface?: string;
        availableState: string;

        /** optional conversion of the availability state: the result true means reachable */
        availableStateConversionFunction?: string;
        availableStateConversionParameters?: any;
        [key: string]: any;
    }

    export interface IBridgeConfig extends IBaseHomeKitDeviceConfig {
        /**
         * part of the identity of every device without `hapUuidSeed`. Never change it, or these devices lose their rooms
         * and automations.
         */
        ident: string;
        name: string;
        username: string;
        pincode: string;
        port: number;
        useLegacyAdvertiser?: boolean;
        useCiaoAdvertiser?: boolean;
        advertiser?: AdvertiserKind;
        interface?: string;
        verboseLogging: boolean;

        /** only `true`: the folder names go in front of the device name sent to HomeKit (see homekit-name.ts) */
        folderNamesInHomeKit?: boolean;
        devices: IDeviceConfig[];
    }

    export interface ICameraFfmpegCommandLine {
        stream: string[];
        streamAudio: string[];
        snapshot: string[];
    }

    export interface ICameraConfig extends Omit<IBridgeConfig, "ident"> {
        enabled: boolean;

        /**
         * v1: the HomeKit identity of the camera. Never change it: the Home app would see a new camera, and it would
         * have to be paired again.
         */
        hapUuidSeed?: string;

        /** v0: with the name the seed of a camera without `hapUuidSeed` */
        ident?: string;
        source: string;
        codec: string;

        /** see camera-streams.ts */
        numberOfStreams?: number;
        maxWidth: number;
        maxHeight: number;
        maxFPS: number;
        ffmpegCommandLine: ICameraFfmpegCommandLine;
        enableAudio?: boolean;
        services?: IServiceConfig[];
    }
}

/** The stored config of an instance. It may contain more; unknown entries are kept. */
export interface INativeConfig {
    configVersion?: number;
    firstTimeInitialized?: boolean;
    bridge?: Configuration.IBridgeConfig;
    cameras?: Configuration.ICameraConfig[];
    [key: string]: any;
}

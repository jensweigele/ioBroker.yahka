export interface IDictionary<T> {
    [key: string]: T;
}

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
    groupString?: string;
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
    interface?: string;
    availableState: string;
    [key: string]: any;
}

export interface IBridgeConfig extends IBaseHomeKitDeviceConfig {
    ident: string;
    name: string;
    username: string;
    pincode: string;
    port: number;
    useLegacyAdvertiser?: boolean;
    useCiaoAdvertiser?: boolean;
    interface?: string;
    verboseLogging: boolean;
    devices: IDeviceConfig[];
}

export interface ICameraFfmpegCommandLine {
    stream: string[];
    streamAudio: string[];
    snapshot: string[];
}

export interface ICameraConfig extends Omit<IBridgeConfig, "devices"> {
    enabled: boolean;
    source: string;
    codec: string;
    numberOfStreams: number | undefined;
    maxWidth: number;
    maxHeight: number;
    maxFPS: number;
    ffmpegCommandLine: ICameraFfmpegCommandLine;
    enableAudio?: boolean;
    services?: IServiceConfig[];
    devices?: IDeviceConfig[];
}

export function isBridgeConfig(config: IBaseConfigNode | undefined | null): config is IBridgeConfig {
    if (config === undefined || config === null || typeof config !== "object") {
        return false;
    }
    return config.configType === "bridge";
}

export function isDeviceConfig(config: IBaseConfigNode | undefined | null): config is IDeviceConfig {
    if (config === undefined || config === null || typeof config !== "object") {
        return false;
    }
    return config.configType === "customdevice" || (config as IDeviceConfig).services !== undefined;
}

export function isIPCameraConfig(config: IBaseConfigNode | undefined | null): config is ICameraConfig {
    if (config === undefined || config === null || typeof config !== "object") {
        return false;
    }
    return config.configType === "ipcamera";
}

export interface IHAPCharacteristicProperties {
    [key: string]: any;
}

export interface IHAPCharacteristicDefinition {
    uuid: string;
    name: string;
    displayName: string;
    optional: boolean;
    properties: IHAPCharacteristicProperties;
}

export interface IHAPServiceDefinition {
    type: string;
    characteristics: IDictionary<IHAPCharacteristicDefinition>;
}

export interface IHAPMetaData {
    services: IDictionary<IHAPServiceDefinition>;
    characteristics: IDictionary<IHAPCharacteristicDefinition>;
}

export interface ISelectListEntry {
    text: string;
    value?: string;
    icon?: string;
    [otherProps: string]: any;
}

export interface IAccessoryCategory {
    text: string;
    icon: string;
}

export const ACCESSORY_CATEGORIES: IDictionary<IAccessoryCategory> = {
    "1": { text: "Other", icon: "help" },
    "2": { text: "Bridge", icon: "settings_ethernet" },
    "3": { text: "Fan", icon: "mode_fan" },
    "4": { text: "Garage door opener", icon: "garage_door" },
    "5": { text: "Lightbulb", icon: "lightbulb" },
    "6": { text: "Door lock", icon: "lock" },
    "7": { text: "Outlet", icon: "power" },
    "8": { text: "Switch", icon: "toggle_off" },
    "9": { text: "Thermostat", icon: "thermostat" },
    "10": { text: "Sensor", icon: "sensors" },
    "11": { text: "Alarm system", icon: "siren" },
    "12": { text: "Door", icon: "door_front" },
    "13": { text: "Window", icon: "window" },
    "14": { text: "Window covering", icon: "blinds" },
    "15": { text: "Programmable switch", icon: "action_key" },
    "16": { text: "Range extender", icon: "settings_input_antenna" },
    "17": { text: "Camera", icon: "photo_camera" },
    "18": { text: "VIDEO_DOORBELL", icon: "video_camera_front" },
    "19": { text: "AIR_PURIFIER", icon: "air_purifier" },
    "20": { text: "AIR_HEATER", icon: "heat" },
    "21": { text: "AIR_CONDITIONER", icon: "hvac" },
    "22": { text: "AIR_HUMIDIFIER", icon: "humidity_mid" },
    "23": { text: "AIR_DEHUMIDIFIER", icon: "water_voc" },
    "24": { text: "APPLE_TV", icon: "tv" },
    "25": { text: "HOMEPOD", icon: "speaker" },
    "26": { text: "SPEAKER", icon: "speaker" },
    "27": { text: "AIRPORT", icon: "wifi_tethering" },
    "28": { text: "SPRINKLER", icon: "sprinkler" },
    "29": { text: "FAUCET", icon: "faucet" },
    "30": { text: "SHOWER_HEAD", icon: "shower" },
    "31": { text: "TELEVISION", icon: "tv" },
    "32": { text: "TARGET_CONTROLLER", icon: "sports_esports" },
    "33": { text: "ROUTER", icon: "router" },
    "34": { text: "AUDIO_RECEIVER", icon: "music_cast" },
    "35": { text: "TV_SET_TOP_BOX", icon: "audio_video_receiver" },
    "36": { text: "TV_STREAMING_STIC", icon: "cast" },
};

export const FFMPEG_DEFAULT_COMMAND_LINE: ICameraFfmpegCommandLine = {
    stream: [
        "-nostats",
        "-nostdin",
        "-y",
        "-re",
        "-i",
        "${source}",
        "-an",
        "-sn",
        "-dn",
        "-codec:v",
        "${codec}",
        "-pix_fmt",
        "yuv420p",
        "-r",
        "${fps}",
        "-f",
        "rawvideo",
        "-tune",
        "zerolatency",
        "-vf",
        "scale=${width}:${height}",
        "-b:v",
        "${bitrate}k",
        "-bufsize",
        "${bitrate}k",
        "-payload_type",
        "${payloadtype}",
        "-ssrc",
        "${targetVideoSsrc}",
        "-f",
        "rtp",
        "-srtp_out_suite",
        "AES_CM_128_HMAC_SHA1_80",
        "-srtp_out_params",
        "${videokey}",
        "srtp://${targetAddress}:${targetVideoPort}?rtcpport=${targetVideoPort}&localrtcpport=${targetVideoPort}&pkt_size=${mtu}",
    ],
    streamAudio: [
        "-vn",
        "-sn",
        "-dn",
        "-codec:a",
        "libfdk_aac",
        "-profile:a",
        "aac_eld",
        "-flags",
        "+global_header",
        "-f",
        "null",
        "-ar",
        "${samplerate}k",
        "-b:a",
        "${bitrate}k",
        "-bufsize:a",
        "${bitrate}k",
        "-ac",
        "${channel}",
        "-payload_type",
        "${payloadtype}",
        "-ssrc",
        "${targetAudioSsrc}",
        "-f",
        "rtp",
        "-srtp_out_suite",
        "AES_CM_128_HMAC_SHA1_80",
        "-srtp_out_params",
        "${audiokey}",
        "srtp://${targetAddress}:${targetAudioPort}?rtcpport=${targetAudioPort}&localrtcpport=${targetAudioPort}&pkt_size=188",
    ],
    snapshot: ["-re", "-i", "${source}", "-t", "1", "-s", "${width}x${height}", "-f", "image2", "-"],
};

export const FFMPEG_WEBCAM_COMMAND_LINE: ICameraFfmpegCommandLine = {
    stream: [
        "-re",
        "-f",
        "dshow",
        "-i",
        "${source}",
        "-threads",
        "0",
        "-vcodec",
        "${codec}",
        "-an",
        "-pix_fmt",
        "yuv420p",
        "-r",
        "${fps}",
        "-f",
        "rawvideo",
        "-tune",
        "zerolatency",
        "-vf",
        "scale=${width}:${height}",
        "-b:v",
        "${bitrate}k",
        "-bufsize",
        "${bitrate}k",
        "-payload_type",
        "99",
        "-ssrc",
        "${targetVideoSsrc}",
        "-f",
        "rtp",
        "-srtp_out_suite",
        "AES_CM_128_HMAC_SHA1_80",
        "-srtp_out_params",
        "${videokey}",
        "srtp://${targetAddress}:${targetVideoPort}?rtcpport=${targetVideoPort}&localrtcpport=${targetVideoPort}&pkt_size=1378",
    ],
    streamAudio: [],
    snapshot: ["-re", "-f", "dshow", "-i", "${source}", "-t", "1", "-s", "${width}x${height}", "-f", "image2", "-"],
};

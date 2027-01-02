/**
 * HAP community service and characteristic types (vendored).
 *
 * Provenance: ported from https://github.com/jensweigele/hap-nodejs-community-types (types.js), which is a fork of
 * https://github.com/homespun/hap-nodejs-community-types, itself a fork of
 * https://github.com/SphtKr/hap-nodejs-community-types (author: S'pht'Kr). The package.json of all three declares the
 * ISC license; none of the repositories ships a LICENSE file. The ISC notice is reproduced in the NOTICE file.
 *
 * The UUIDs below identify the types on the HomeKit wire and in stored configurations. Do not change them.
 * This was once also tracked as a git submodule (removed; the code has lived in this file all along).
 */
import { Characteristic, Formats, Perms, Service, Units, uuid, type CharacteristicProps } from "@homebridge/hap-nodejs";

interface ICharacteristicDetails {
    /** the value before the first real one, if it is not HAP's `null` */
    value?: number | string;

    /** names of values, as static properties of the class */
    constants?: Record<string, number>;
}

type TCharacteristicClass = new () => Characteristic;

/** A characteristic that HomeKit can only read, unless `props` has other permissions. */
function readable(
    displayName: string,
    id: string,
    format: Formats,
    props: Partial<CharacteristicProps> = {},
    { value, constants }: ICharacteristicDetails = {},
): TCharacteristicClass {
    const CommunityCharacteristic = class extends Characteristic {
        constructor() {
            super(displayName, id, { format, perms: [Perms.PAIRED_READ, Perms.NOTIFY], ...props });
            if (value !== undefined) {
                this.value = value;
            }
        }
    };
    return Object.assign(CommunityCharacteristic, constants);
}

/** A characteristic that HomeKit can read and write. */
const writable: typeof readable = (displayName, id, format, props, details) =>
    readable(
        displayName,
        id,
        format,
        { perms: [Perms.PAIRED_READ, Perms.PAIRED_WRITE, Perms.NOTIFY], ...props },
        details,
    );

const range = (
    minValue: number,
    maxValue: number,
    minStep: number,
    unit?: string,
): Pick<CharacteristicProps, "minValue" | "maxValue" | "minStep" | "unit"> => ({
    ...(unit ? { unit } : {}),
    minValue,
    maxValue,
    minStep,
});

const characteristics = {
    Timestamp: writable("Timestamp", "FF000001-0000-1000-8000-135D67EC4377", Formats.STRING),
    AudioDataURL: writable("Audio URL", "FF000002-0000-1000-8000-135D67EC4377", Formats.STRING),
    VideoDataURL: writable("Video URL", "FF000003-0000-1000-8000-135D67EC4377", Formats.STRING),
    AudioVolume: writable(
        "Audio Volume",
        "00001001-0000-1000-8000-135D67EC4377",
        Formats.UINT8,
        range(0, 100, 1, Units.PERCENTAGE),
    ),
    Muting: writable("Muting", "00001002-0000-1000-8000-135D67EC4377", Formats.UINT8),
    PlaybackState: writable(
        "Playback State",
        "00002001-0000-1000-8000-135D67EC4377",
        Formats.UINT8,
        {},
        {
            constants: {
                PLAYING: 0,
                PAUSED: 1,
                STOPPED: 2,
            },
        },
    ),
    SkipForward: readable("Skip Forward", "00002002-0000-1000-8000-135D67EC4377", Formats.BOOL, {
        perms: [Perms.PAIRED_WRITE],
    }),
    SkipBackward: readable("Skip Backward", "00002003-0000-1000-8000-135D67EC4377", Formats.BOOL, {
        perms: [Perms.PAIRED_WRITE],
    }),
    ShuffleMode: writable(
        "Shuffle Mode",
        "00002004-0000-1000-8000-135D67EC4377",
        Formats.UINT8,
        {},
        {
            constants: {
                //NOTE: If GROUP or SET is not supported, accessories should coerce to ALBUM.
                // If ALBUM is not supported, coerce to ITEM.
                // In general, it is recommended for apps to only assume OFF, ITEM, and ALBUM
                // are supported unless it is known that the accessory supports other settings.
                OFF: 0,
                //NOTE: INDIVIDUAL is deprecated.
                INDIVIDUAL: 1,
                ITEM: 1,
                GROUP: 2, // e.g., iTunes "Groupings"
                ALBUM: 3, // e.g., album or season
                SET: 4, // e.g., T.V. Series or album box set
            },
        },
    ),
    RepeatMode: writable(
        "Repeat Mode",
        "00002005-0000-1000-8000-135D67EC4377",
        Formats.UINT8,
        {},
        {
            constants: {
                OFF: 0,
                ONE: 1,
                ALL: 2,
            },
        },
    ),
    PlaybackSpeed: writable("Playback Speed", "00002006-0000-1000-8000-135D67EC4377", Formats.FLOAT),
    MediaCurrentPosition: readable("Media Current Position", "00002007-0000-1000-8000-135D67EC4377", Formats.FLOAT),
    MediaItemName: readable("Media Name", "00003001-0000-1000-8000-135D67EC4377", Formats.STRING),
    MediaItemAlbumName: readable("Media Album Name", "00003002-0000-1000-8000-135D67EC4377", Formats.STRING),
    MediaItemArtist: readable("Media Artist", "00003003-0000-1000-8000-135D67EC4377", Formats.STRING),
    MediaItemDuration: readable("Media Duration", "00003005-0000-1000-8000-135D67EC4377", Formats.FLOAT),
    StillImage: writable("Still Image", "00004001-0000-1000-8000-135D67EC4377", Formats.DATA, {}, { value: "" }),
    // Also known as MIME type...
    MediaTypeIdentifier: writable("Media Type Identifier", "00004002-0000-1000-8000-135D67EC4377", Formats.STRING),
    MediaWidth: writable("Media Width", "00004003-0000-1000-8000-135D67EC4377", Formats.UINT32, {}, { value: 0 }),
    MediaHeight: writable("Media Width", "00004004-0000-1000-8000-135D67EC4377", Formats.UINT32),
    // courtesy of https://gist.github.com/gomfunkel/b1a046d729757120907c
    Volts: readable("Volts", "E863F10A-079E-48FF-8F27-9C2605A29F52", Formats.UINT16, range(0, 65535, 1, "V"), {
        value: 0,
    }),
    Amperes: readable("Amps", "E863F126-079E-48FF-8F27-9C2605A29F52", Formats.UINT16, range(0, 65535, 1, "A"), {
        value: 0,
    }),
    Watts: readable("Consumption", "E863F10D-079E-48FF-8F27-9C2605A29F52", Formats.UINT16, range(0, 65535, 1, "W")),
    VoltAmperes: readable(
        "Apparent Power",
        "E863F110-079E-48FF-8F27-9C2605A29F52",
        Formats.UINT16,
        range(0, 65535, 1, "VA"),
        { value: 0 },
    ),
    KilowattHours: readable(
        "Total Consumption",
        "E863F10C-079E-48FF-8F27-9C2605A29F52",
        Formats.UINT32,
        range(0, 65535, 1, "kWh"),
    ),
    KilowattVoltAmpereHour: readable(
        "Apparent Energy",
        "E863F127-079E-48FF-8F27-9C2605A29F52",
        Formats.UINT32,
        range(0, 65535, 1, "kVAh"),
    ),
    BatteryLevel: readable("Battery Level", "E863F11B-079E-48FF-8F27-9C2605A29F52", Formats.UINT16, {
        ...range(0, 100, 1, Units.PERCENTAGE),
        perms: [Perms.PAIRED_READ],
    }),
    EveAirQuality: readable(
        "Eve Air Quality",
        "E863F10B-079E-48FF-8F27-9C2605A29F52",
        Formats.UINT16,
        range(0, 5000, 1, "ppm"),
    ),
    // courtesy of https://github.com/ebaauw/homebridge-lib
    // i should probably submit a PR for everything here that isn't in that repo...
    EveOpenDuration: readable("Eve Open Duration", "E863F118-079E-48FF-8F27-9C2605A29F52", Formats.UINT32, {
        perms: [Perms.PAIRED_READ, Perms.NOTIFY, Perms.PAIRED_WRITE],
        unit: Units.SECONDS,
    }),
    EveClosedDuration: readable("Eve Closed Duration", "E863F119-079E-48FF-8F27-9C2605A29F52", Formats.UINT32, {
        perms: [Perms.PAIRED_READ, Perms.NOTIFY, Perms.PAIRED_WRITE],
        unit: Units.SECONDS,
    }),
    EveLastAction: readable("Eve Last Activation", "E863F11A-079E-48FF-8F27-9C2605A29F52", Formats.UINT32, {
        unit: Units.SECONDS,
    }),
    EveTimesOpened: readable("Eve Times Opened", "E863F129-079E-48FF-8F27-9C2605A29F52", Formats.UINT32),
    EveResetTotal: readable("Eve Reset Total", "E863F112-079E-48FF-8F27-9C2605A29F52", Formats.UINT32, {
        perms: [Perms.PAIRED_READ, Perms.NOTIFY, Perms.PAIRED_WRITE],
        unit: Units.SECONDS,
    }),
    // courtesy of https://github.com/robi-van-kinobi/homebridge-cubesensors
    AtmosphericPressureLevel: readable(
        "Barometric Pressure",
        "28FDA6BC-9C2A-4DEA-AAFD-B49DB6D155AB",
        Formats.UINT8,
        range(800, 1200, 1, "mbar"),
    ),
    NoiseLevel: readable("Noise Level", "2CD7B6FD-419A-4740-8995-E3BFE43735AB", Formats.UINT8, range(0, 200, 1, "dB")),
    // courtesy of https://github.com/homespun/homebridge-platform-snmp
    AirFlow: readable("Air Flow", "49C8AE5A-A3A5-41AB-BF1F-12D5654F9F41", Formats.UINT8, range(0, 135, 1, "m/s")),
    NitrogenDioxideDetected: readable(
        "Nitrogen Dioxide Detected",
        "D737B40A-3AF0-4316-950F-76090B98C5CF",
        Formats.UINT8,
        {},
        {
            constants: {
                NO2_LEVELS_NORMAL: 0,
                NO2_LEVELS_ABNORMAL: 1,
            },
        },
    ),
    NitrogenDioxideLevel: readable(
        "Nitrogen Dioxide Level",
        "B762A2AF-D9D0-4A79-814A-E9EBAB0ED290",
        Formats.FLOAT,
        range(0, 1500, 1, "ppm"),
    ),
    NitrogenDioxidePeakLevel: readable(
        "Nitrogen Dioxide Peak Level",
        "B6594847-7B88-496C-A1A0-B7860F3D7601",
        Formats.FLOAT,
        range(0, 1500, 1, "ppm"),
    ),
    // courtesy of https://github.com/homespun/homebridge-platform-aqe
    OzoneDetected: readable(
        "Ozone Detected",
        "0168FA60-5CF4-4314-AA45-0F84E389A093",
        Formats.UINT8,
        {},
        {
            value: 0,
            constants: {
                O3_LEVELS_NORMAL: 0,
                O3_LEVELS_ABNORMAL: 1,
            },
        },
    ),
    OzoneLevel: readable(
        "Ozone Level",
        "03C17FD9-672E-42F5-8DD4-30C6822C739A",
        Formats.FLOAT,
        range(0, 1500, 0.01, "ppb"),
    ),
    OzonePeakLevel: readable(
        "Ozone Peak Level",
        "550EE1FF-FC66-4BB6-A1C1-4B0A07109AE3",
        Formats.FLOAT,
        range(0, 1500, 0.01, "ppb"),
    ),
    SodiumDioxideDetected: readable(
        "Sodium Dioxide Detected",
        "4D237DAB-1CB6-4D52-B446-4667F58F7D28",
        Formats.UINT8,
        {},
        {
            constants: {
                SO2_LEVELS_NORMAL: 0,
                SO2_LEVELS_ABNORMAL: 1,
            },
        },
    ),
    SodiumDioxideLevel: readable(
        "Sodium Dioxide Level",
        "66C4D315-FBEF-470E-9434-B047679F1141",
        Formats.FLOAT,
        range(0, 1500, 0.01, "ppb"),
    ),
    SodiumDioxidePeakLevel: readable(
        "Sodium Dioxide Peak Level",
        "4CD6F648-2F92-43D8-86DF-0E8DE75E033B",
        Formats.FLOAT,
        range(0, 1500, 0.01, "ppb"),
    ),
    VolatileOrganicCompoundDetected: readable(
        "Volatile Organic Compound Detected",
        "65DBC0F5-C40B-4E04-ADED-DC70031B0B82",
        Formats.UINT8,
        {},
        {
            constants: {
                VOC_LEVELS_NORMAL: 0,
                VOC_LEVELS_ABNORMAL: 1,
            },
        },
    ),
    VolatileOrganicCompoundLevel: readable(
        "Volatile Organic Compound Level",
        "35C4C797-193D-4998-879F-A08514E87897",
        Formats.FLOAT,
        range(0, 1500, 0.01, "ppb"),
    ),
    VolatileOrganicCompoundPeakLevel: readable(
        "Volatile Organic Compound Peak Level",
        "A62CB784-1916-4BDF-B840-BDB9F8A264E9",
        Formats.FLOAT,
        range(0, 1500, 0.01, "ppb"),
    ),
    NotificationCode: writable(
        "Notification Code",
        "381C47A3-CB06-4177-8E3D-A1B4C22EB031",
        Formats.UINT8,
        range(0, 255, 1),
        { value: 255 },
    ),
    NotificationText: readable("Notification Text", "e244ca80-813e-423a-86bd-02f293b857a0", Formats.STRING),
    // used by Elgato Eve, number of seconds since the epoch...
    LastEventTime: readable("Last Event Time", "E863F11A-079E-48FF-8F27-9C2605A29F52", Formats.UINT32),
    // courtesy of https://github.com/SeydX/homebridge-broadband
    DownloadSpeed: readable(
        "Download Speed",
        "DA70DA1F-DA72-4DB3-81C2-99F158A15A9A",
        Formats.FLOAT,
        range(0, 1024, 1, "Mbps"),
    ),
    UploadSpeed: readable(
        "Upload Speed",
        "AB74289E-D516-4A12-B2AE-1B32A74C035F",
        Formats.FLOAT,
        range(0, 1024, 1, "Mbps"),
    ),
    Ping: readable("Ping", "CC65A09A-E052-410C-981D-C11BDE2C3F60", Formats.INT, range(0, 999, 1, "ms")),
    Latency: readable("Latency", "60EC80F9-F799-4E8E-B613-098E7EBCBB0B", Formats.INT, range(0, 999, 0.001, "ms")),
    // https://github.com/naofireblade/homebridge-weather-plus
    DewPoint: readable(
        "Dew Point",
        "095c46e2-278e-4e3c-b9e7-364622a0f501",
        Formats.FLOAT,
        range(-50, 50, 0.1, Units.CELSIUS),
    ),
    // courtesy of https://github.com/ToddGreenfield/homebridge-nut
    InputVoltageAC: readable(
        "Input Voltage AC",
        uuid.generate("CommunityTypes:usagedevice:InputVoltageAC"),
        Formats.FLOAT,
        range(0, 65535, 0.01, "V"),
    ),
    OutputVoltageAC: readable(
        "Output Voltage AC",
        uuid.generate("CommunityTypes:usagedevice:OutputVoltageAC"),
        Formats.FLOAT,
        range(0, 65535, 0.01, "V"),
    ),
    BatteryVoltageDC: readable(
        "Battery Voltage DC",
        uuid.generate("CommunityTypes:usagedevice:BatteryVoltageDC"),
        Formats.FLOAT,
        range(0, 65535, 0.01, "V"),
    ),
    UPSLoadPercent: readable(
        "UPS Load",
        uuid.generate("CommunityTypes:usagedevice:UPSLoadPercent"),
        Formats.UINT8,
        range(0, 100, 1, Units.PERCENTAGE),
    ),
};

interface IServiceDefinition {
    uuid: string;

    /** names in `Characteristic` */
    required: string[];
    optional: string[];
}

const community = (name: string): string => `Community: ${name}`;

/** A sensor service with the status characteristics of Apple's own sensors. */
const sensor = (id: string, required: string, ...optional: string[]): IServiceDefinition => ({
    uuid: id,
    required: [community(required)],
    optional: ["StatusActive", "StatusFault", "StatusLowBattery", ...optional.map(community), "StatusTampered", "Name"],
});

const services: Record<string, IServiceDefinition> = {
    AudioDeviceService: {
        uuid: "00000001-0000-1000-8000-135D67EC4377",
        required: ["Community: AudioVolume"],
        optional: ["Community: Muting", "Name"],
    },
    PlaybackDeviceService: {
        uuid: "00000002-0000-1000-8000-135D67EC4377",
        required: ["Community: PlaybackState"],
        optional: [
            "Community: SkipForward",
            "Community: SkipBackward",
            "Community: ShuffleMode",
            "Community: RepeatMode",
            "Community: PlaybackSpeed",
            "Community: MediaCurrentPosition",
            "Community: MediaItemName",
            "Community: MediaItemAlbumName",
            "Community: MediaItemArtist",
            "Community: MediaItemDuration",
            "Name",
            "Community: StillImage",
            "Community: MediaTypeIdentifier",
            "Community: MediaWidth",
            "Community: MediaHeight",
        ],
    },
    // A media information service that has no playback controls, for e.g. DAB radio...
    MediaInformationService: {
        uuid: "00000003-0000-1000-8000-135D67EC4377",
        required: ["Community: MediaItemName"],
        optional: [
            "Community: MediaItemAlbumName",
            "Community: MediaItemArtist",
            "Community: MediaItemDuration",
            "Community: MediaCurrentPosition",
            "Name",
            "Community: StillImage",
            "Community: MediaTypeIdentifier",
            "Community: MediaWidth",
            "Community: MediaHeight",
        ],
    },
    StillImageService: {
        uuid: "00000004-0000-1000-8000-135D67EC4377",
        required: ["Community: StillImage", "Community: MediaTypeIdentifier"],
        optional: ["Community: MediaWidth", "Community: MediaHeight", "Name"],
    },
    SecurityCameraService: {
        uuid: "00000005-0000-1000-8000-135D67EC4377",
        required: ["Community: StillImage", "Community: MediaTypeIdentifier"],
        optional: [
            "Community: Timestamp",
            "Community: MediaWidth",
            "Community: MediaHeight",
            "Community: VideoDataURL",
            "Community: AudioDataURL",
            "MotionDetected",
            "StatusTampered",
            "Name",
        ],
    },
    // courtesy of https://github.com/robi-van-kinobi/homebridge-cubesensors
    AtmosphericPressureSensor: sensor("B77831FD-D66A-46A4-B66D-FD7EE8DFE3CE", "AtmosphericPressureLevel"),
    NoiseLevelSensor: sensor("28FDA6BC-9C2A-4DEA-AAFD-B49DB6D155AB", "NoiseLevel"),
    // courtesy of https://github.com/homespun/homebridge-platform-snmp
    AirFlowSensor: sensor("AF5C192E-420F-4A13-AB67-B8F3968A4935", "AirFlow"),
    NitrogenDioxideSensor: sensor(
        "9F6B797D-D43B-4C88-9AA0-57018AB8A91E",
        "NitrogenDioxideDetected",
        "NitrogenDioxideLevel",
        "NitrogenDioxidePeakLevel",
    ),
    // courtesy of https://github.com/homespun/homebridge-platform-aqe
    OzoneSensor: sensor("B91C2BD6-D071-4F49-A23B-20721AC6CCEB", "OzoneDetected", "OzoneLevel", "OzonePeakLevel"),
    SodiumDioxideSensor: sensor(
        "FE7CFB1F-12D0-405D-86FD-7E268D65C453",
        "SodiumDioxideDetected",
        "SodiumDioxideLevel",
        "SodiumDioxidePeakLevel",
    ),
    VolatileOrganicCompoundSensor: sensor(
        "776E34BC-1660-46EC-A33D-2DFE5B958699",
        "VolatileOrganicCompoundDetected",
        "VolatileOrganicCompoundLevel",
        "VolatileOrganicCompoundPeakLevel",
    ),
    NotificationService: {
        uuid: "074D8CE9-5B4B-48D5-9990-D98850C2F3FE",
        required: ["Community: NotificationCode", "Community: NotificationText"],
        optional: ["Name", "Community: LastEventTime"],
    },
};

// HAP's class types have no index signature; the community types are registered on them by name
const hapCharacteristics = Characteristic as unknown as Record<string, TCharacteristicClass>;
const hapServices = Service as unknown as Record<string, new (displayName?: string, subtype?: string) => Service>;

let hapTypesImported = false;

/**
 * Adds the services and characteristics that other HomeKit apps support but Apple does not define. Has to run before
 * any of them is used.
 */
export function importHAPCommunityTypesAndFixes(): void {
    if (hapTypesImported) {
        return;
    }
    // the class name shows up in log messages
    for (const [name, characteristic] of Object.entries(characteristics)) {
        hapCharacteristics[community(name)] = Object.defineProperty(characteristic, "name", { value: name });
    }
    for (const [name, { uuid: id, required, optional }] of Object.entries(services)) {
        const service = class extends Service {
            constructor(displayName?: string, subtype?: string) {
                super(displayName, id, subtype);
                required.forEach(key => this.addCharacteristic(hapCharacteristics[key]));
                optional.forEach(key => this.addOptionalCharacteristic(hapCharacteristics[key]));
            }
        };
        hapServices[community(name)] = Object.defineProperty(service, "name", { value: name });
    }
    hapTypesImported = true;
}

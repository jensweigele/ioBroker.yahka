// Explicit group tables of the two-level pickers (category, service type). No heuristics: every known id is listed
// in exactly one group (or is a direct entry on level 1), a test checks that. Unknown or future ids are not in the
// tables; the pickers show them as an extra direct entry, so a stored value always stays visible and selectable.
// Display only: the stored values (category numbers, service type ids) never change.

export interface PickerGroup {
    id: string;

    /** i18n key of the group header */
    labelKey: string;

    /** the stored ids that belong to the group, in menu order */
    ids: readonly string[];
}

export interface PickerTable {
    /** ids that are direct entries on level 1 (they belong to no group) */
    direct: readonly string[];
    groups: readonly PickerGroup[];
}

const cat = (id: string, ...ids: number[]): PickerGroup => ({
    id,
    labelKey: `yahka.pickers.categoryGroup.${id}`,
    ids: ids.map(String),
});
const svc = (id: string, ...ids: string[]): PickerGroup => ({
    id,
    labelKey: `yahka.pickers.serviceGroup.${id}`,
    ids,
});

/** How the device categories are grouped in the menu. Some fit no group and stand on their own. */
export const CATEGORY_TABLE: PickerTable = {
    direct: ["1", "2", "10"],
    groups: [
        cat("lighting", 5, 7, 8, 15),
        cat("climate", 3, 9, 19, 20, 21, 22, 23),
        cat("security", 6, 11),
        cat("openings", 4, 12, 13, 14),
        cat("water", 28, 29, 30),
        cat("media", 24, 25, 26, 31, 32, 34, 35, 36),
        cat("camera", 17, 18),
        cat("network", 16, 27, 33),
    ],
};

const C = "Community: ";

/**
 * How the services are grouped in the menu. A service that only supports a device, such as a battery, is in the group
 * of that device.
 */
export const SERVICE_TABLE: PickerTable = {
    direct: ["Battery"],
    groups: [
        svc(
            "lighting",
            "Lightbulb",
            "Outlet",
            "Switch",
            "StatelessProgrammableSwitch",
            "StatefulProgrammableSwitch",
            "ServiceLabel",
        ),
        svc(
            "climate",
            "Thermostat",
            "HeaterCooler",
            "HumidifierDehumidifier",
            "Fan",
            "Fanv2",
            "AirPurifier",
            "FilterMaintenance",
            "Slats",
        ),
        svc(
            "sensors",
            "AirQualitySensor",
            "CarbonDioxideSensor",
            "CarbonMonoxideSensor",
            "ContactSensor",
            "HumiditySensor",
            "LeakSensor",
            "LightSensor",
            "MotionSensor",
            "OccupancySensor",
            "SmokeSensor",
            "TemperatureSensor",
            `${C}AtmosphericPressureSensor`,
            `${C}NoiseLevelSensor`,
            `${C}AirFlowSensor`,
            `${C}NitrogenDioxideSensor`,
            `${C}OzoneSensor`,
            `${C}SodiumDioxideSensor`,
            `${C}VolatileOrganicCompoundSensor`,
        ),
        svc("security", "SecuritySystem", "LockMechanism", "LockManagement", "AccessCode", "NFCAccess"),
        svc("openings", "Door", "Window", "WindowCovering", "GarageDoorOpener"),
        svc("water", "Valve", "Faucet", "IrrigationSystem"),
        svc(
            "media",
            "Television",
            "TelevisionSpeaker",
            "InputSource",
            "SmartSpeaker",
            "TargetControl",
            "TargetControlManagement",
            `${C}AudioDeviceService`,
            `${C}PlaybackDeviceService`,
            `${C}MediaInformationService`,
        ),
        svc(
            "camera",
            "CameraRTPStreamManagement",
            "CameraOperatingMode",
            "CameraRecordingManagement",
            "Microphone",
            "Speaker",
            "Doorbell",
            `${C}SecurityCameraService`,
            `${C}StillImageService`,
        ),
        svc("network", "WiFiRouter", "WiFiSatellite"),
        svc(
            "system",
            "AccessoryInformation",
            "AccessoryMetrics",
            "AccessoryRuntimeInformation",
            "AssetUpdate",
            "Assistant",
            "CloudRelay",
            "DataStreamTransportManagement",
            "Diagnostics",
            "FirmwareUpdate",
            "ManufacturerFirmwareUpdate",
            "AccessControl",
            "AudioStreamManagement",
            "Pairing",
            "PowerManagement",
            "ProtocolInformation",
            "ProximityControl",
            "Siri",
            "SiriEndpoint",
            "TapManagement",
            "ThreadTransport",
            "TransferTransportManagement",
            "Tunnel",
            "WiFiTransport",
            `${C}NotificationService`,
        ),
    ],
};

/** The two groups of the characteristic search: from Apple or from the community. */
export const CHARACTERISTIC_GROUP_KEYS = {
    hap: "yahka.pickers.charGroup.hap",
    community: "yahka.pickers.charGroup.community",
} as const;

/** All texts of the menu groups, so that a test can check their translations. */
export function pickerGroupKeys(): string[] {
    return [
        ...CATEGORY_TABLE.groups.map(g => g.labelKey),
        ...SERVICE_TABLE.groups.map(g => g.labelKey),
        ...Object.values(CHARACTERISTIC_GROUP_KEYS),
    ];
}

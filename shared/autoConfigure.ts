interface CharacteristicRule {
    read: string[];
    write?: string[];
    enum?: "contact" | "alarm" | "lock";
}

interface DeviceRule {
    serviceType: string;
    category: number;
    requiredCharacteristics: string[];
    characteristics: Record<string, CharacteristicRule>;
}

interface StateCommon {
    read?: boolean;
    write?: boolean;
    type?: string;
    min?: number;
    max?: number;
    states?: Record<string, unknown>;
}

export interface DetectedState {
    name: string;
    id: string;
    read?: boolean;
    write?: boolean;
    inverted?: boolean;
}

export interface DetectedControl {
    type: string;
    states: DetectedState[];
}

interface AutoCharacteristicConfig {
    name: string;
    enabled: boolean;
    [key: string]: any;
}

interface AutoServiceConfig {
    name: string;
    type: string;
    subType: string;
    characteristics: AutoCharacteristicConfig[];
}

type StateObjects = Record<string, unknown>;

export interface AutoConfigureResult {
    services: AutoServiceConfig[];
    category?: number;
    detectedTypes: string[];
}

const deviceRules: Record<string, DeviceRule> = {
    socket: {
        serviceType: "Outlet",
        category: 7,
        requiredCharacteristics: ["On"],
        characteristics: { On: { read: ["ACTUAL", "SET"], write: ["SET"] } },
    },
    light: {
        serviceType: "Lightbulb",
        category: 5,
        requiredCharacteristics: ["On"],
        characteristics: { On: { read: ["ON_ACTUAL", "SET"], write: ["SET"] } },
    },
    dimmer: {
        serviceType: "Lightbulb",
        category: 5,
        requiredCharacteristics: ["On"],
        characteristics: {
            On: { read: ["ON_ACTUAL", "ON_SET"], write: ["ON_SET"] },
            Brightness: { read: ["ACTUAL", "SET"], write: ["SET"] },
        },
    },
    ct: {
        serviceType: "Lightbulb",
        category: 5,
        requiredCharacteristics: ["On"],
        characteristics: {
            On: { read: ["ON_ACTUAL", "ON"], write: ["ON"] },
            Brightness: { read: ["BRIGHTNESS", "DIMMER"], write: ["BRIGHTNESS", "DIMMER"] },
        },
    },
    rgb: {
        serviceType: "Lightbulb",
        category: 5,
        requiredCharacteristics: ["On"],
        characteristics: {
            On: { read: ["ON_ACTUAL", "ON"], write: ["ON"] },
            Brightness: { read: ["BRIGHTNESS", "DIMMER"], write: ["BRIGHTNESS", "DIMMER"] },
        },
    },
    rgbSingle: {
        serviceType: "Lightbulb",
        category: 5,
        requiredCharacteristics: ["On"],
        characteristics: {
            On: { read: ["ON_ACTUAL", "ON"], write: ["ON"] },
            Brightness: { read: ["BRIGHTNESS", "DIMMER"], write: ["BRIGHTNESS", "DIMMER"] },
        },
    },
    rgbwSingle: {
        serviceType: "Lightbulb",
        category: 5,
        requiredCharacteristics: ["On"],
        characteristics: {
            On: { read: ["ON_ACTUAL", "ON"], write: ["ON"] },
            Brightness: { read: ["BRIGHTNESS", "DIMMER"], write: ["BRIGHTNESS", "DIMMER"] },
        },
    },
    hue: {
        serviceType: "Lightbulb",
        category: 5,
        requiredCharacteristics: ["On"],
        characteristics: {
            On: { read: ["ON_ACTUAL", "ON"], write: ["ON"] },
            Brightness: { read: ["BRIGHTNESS", "DIMMER"], write: ["BRIGHTNESS", "DIMMER"] },
        },
    },
    cie: {
        serviceType: "Lightbulb",
        category: 5,
        requiredCharacteristics: ["On"],
        characteristics: {
            On: { read: ["ON_ACTUAL"], write: ["ON"] },
            Brightness: { read: ["BRIGHTNESS", "DIMMER"], write: ["BRIGHTNESS", "DIMMER"] },
        },
    },
    temperature: {
        serviceType: "TemperatureSensor",
        category: 10,
        requiredCharacteristics: ["CurrentTemperature"],
        characteristics: { CurrentTemperature: { read: ["ACTUAL"] } },
    },
    humidity: {
        serviceType: "HumiditySensor",
        category: 10,
        requiredCharacteristics: ["CurrentRelativeHumidity"],
        characteristics: { CurrentRelativeHumidity: { read: ["ACTUAL"] } },
    },
    motion: {
        serviceType: "MotionSensor",
        category: 10,
        requiredCharacteristics: ["MotionDetected"],
        characteristics: { MotionDetected: { read: ["ACTUAL"] } },
    },
    contact: {
        serviceType: "ContactSensor",
        category: 10,
        requiredCharacteristics: ["ContactSensorState"],
        characteristics: { ContactSensorState: { read: ["ACTUAL"], enum: "contact" } },
    },
    door: {
        serviceType: "ContactSensor",
        category: 12,
        requiredCharacteristics: ["ContactSensorState"],
        characteristics: { ContactSensorState: { read: ["ACTUAL"], enum: "contact" } },
    },
    window: {
        serviceType: "ContactSensor",
        category: 12,
        requiredCharacteristics: ["ContactSensorState"],
        characteristics: { ContactSensorState: { read: ["ACTUAL"], enum: "contact" } },
    },
    windowTilt: {
        serviceType: "ContactSensor",
        category: 12,
        requiredCharacteristics: ["ContactSensorState"],
        characteristics: { ContactSensorState: { read: ["ACTUAL"], enum: "contact" } },
    },
    lock: {
        serviceType: "LockMechanism",
        category: 6,
        requiredCharacteristics: ["CurrentLockMechanismState", "TargetLockMechanismState"],
        characteristics: {
            CurrentLockMechanismState: { read: ["ACTUAL", "SET"], enum: "lock" },
            TargetLockMechanismState: { read: ["SET"], write: ["SET"], enum: "lock" },
        },
    },
    blinds: {
        serviceType: "WindowCovering",
        category: 14,
        requiredCharacteristics: ["CurrentPosition", "TargetPosition"],
        characteristics: {
            CurrentPosition: { read: ["ACTUAL"] },
            TargetPosition: { read: ["SET"], write: ["SET"] },
        },
    },
    thermostat: {
        serviceType: "Thermostat",
        category: 9,
        requiredCharacteristics: ["CurrentTemperature", "TargetTemperature"],
        characteristics: {
            CurrentTemperature: { read: ["ACTUAL"] },
            TargetTemperature: { read: ["SET"], write: ["SET"] },
            CurrentRelativeHumidity: { read: ["HUMIDITY"] },
        },
    },
    illuminance: {
        serviceType: "LightSensor",
        category: 10,
        requiredCharacteristics: ["CurrentAmbientLightLevel"],
        characteristics: { CurrentAmbientLightLevel: { read: ["ACTUAL"] } },
    },
    fireAlarm: {
        serviceType: "SmokeSensor",
        category: 10,
        requiredCharacteristics: ["SmokeDetected"],
        characteristics: { SmokeDetected: { read: ["ACTUAL"], enum: "alarm" } },
    },
    coAlarm: {
        serviceType: "CarbonMonoxideSensor",
        category: 10,
        requiredCharacteristics: ["CarbonMonoxideDetected"],
        characteristics: { CarbonMonoxideDetected: { read: ["ACTUAL"], enum: "alarm" } },
    },
    floodAlarm: {
        serviceType: "LeakSensor",
        category: 10,
        requiredCharacteristics: ["LeakDetected"],
        characteristics: { LeakDetected: { read: ["ACTUAL"], enum: "alarm" } },
    },
};

function commonOf(objects: StateObjects, id: string): StateCommon | undefined {
    return (objects[id] as { common?: StateCommon } | undefined)?.common;
}

function findState(
    control: DetectedControl,
    objects: StateObjects,
    names: string[],
    access: "read" | "write",
): DetectedState | undefined {
    for (const name of names) {
        const state = control.states.find(candidate => candidate.name === name && Boolean(candidate.id));
        if (!state) {
            continue;
        }
        const common = commonOf(objects, state.id);
        if (access === "read" && common?.read !== false && state.read !== false) {
            return state;
        }
        if (access === "write" && (common?.write === true || (common?.write === undefined && state.write === true))) {
            return state;
        }
    }
    return undefined;
}

function valueForEnumLabel(label: string, kind: "contact" | "alarm" | "lock"): number | undefined {
    const text = label.toLowerCase();
    if (kind === "contact") {
        if (/open|opened|offen/.test(text)) {
            return 1;
        }
        if (/closed|close|geschlossen/.test(text)) {
            return 0;
        }
    } else if (kind === "lock") {
        if (/locked|lock|verriegelt|geschlossen/.test(text)) {
            return 1;
        }
        if (/unlocked|unlock|entriegelt|offen/.test(text)) {
            return 0;
        }
    } else {
        if (/detected|alarm|wet|leak|rauch|gas|active|true|yes|ja/.test(text)) {
            return 1;
        }
        if (/clear|normal|dry|none|false|no|nein|off/.test(text)) {
            return 0;
        }
    }
    return undefined;
}

function stateKey(value: string, type?: string): string | number | boolean {
    if (type === "boolean") {
        return value === "true" || value === "1";
    }
    if (type === "number") {
        const number = Number(value);
        return Number.isNaN(number) ? value : number;
    }
    return value;
}

function enumMappings(
    state: DetectedState,
    objects: StateObjects,
    kind: "contact" | "alarm" | "lock",
): { left: string | number | boolean; right: number }[] {
    const common = commonOf(objects, state.id);
    const inverted = Boolean(state.inverted);
    const configuredStates = common?.states ? Object.entries(common.states) : [];
    const mappings = configuredStates.flatMap(([value, rawLabel]) => {
        const label = typeof rawLabel === "string" ? rawLabel : "";
        let right = valueForEnumLabel(label, kind);
        if (right === undefined && (value === "0" || value === "1")) {
            right = Number(value);
        }
        if (right === undefined) {
            return [];
        }
        return [{ left: stateKey(value, common?.type), right: inverted ? 1 - right : right }];
    });
    if (mappings.length > 0) {
        return mappings;
    }
    return [
        { left: false, right: inverted ? 1 : 0 },
        { left: true, right: inverted ? 0 : 1 },
    ];
}

function createCharacteristic(
    control: DetectedControl,
    objects: StateObjects,
    name: string,
    rule: CharacteristicRule,
): AutoCharacteristicConfig | undefined {
    const readState = findState(control, objects, rule.read, "read");
    const writeState = rule.write ? findState(control, objects, rule.write, "write") : undefined;
    if (!readState || (rule.write && !writeState)) {
        return undefined;
    }

    const config: AutoCharacteristicConfig = {
        name,
        enabled: true,
        inOutFunction: !writeState || readState.id === writeState.id ? "ioBroker.State" : "ioBroker.MultiState",
        inOutParameters:
            readState.id === writeState?.id || !writeState
                ? readState.id
                : { readState: readState.id, writeState: writeState.id },
        conversionFunction: "passthrough",
    };

    if (rule.enum) {
        config.conversionFunction = "map";
        config.conversionParameters = {
            mappings: enumMappings(readState, objects, rule.enum),
        };
    } else if (readState.inverted && commonOf(objects, readState.id)?.type === "boolean") {
        config.conversionFunction = "invert";
    } else if (name === "Brightness") {
        const common = commonOf(objects, readState.id);
        if (
            typeof common?.min === "number" &&
            typeof common.max === "number" &&
            (common.min !== 0 || common.max !== 100) &&
            common.max > common.min
        ) {
            config.conversionFunction = "scaleInt";
            config.conversionParameters = {
                "homekit.min": 0,
                "homekit.max": 100,
                "iobroker.min": common.min,
                "iobroker.max": common.max,
            };
        }
    }

    return config;
}

function createRgbHexCharacteristic(name: string, state: DetectedState): AutoCharacteristicConfig {
    const componentName = name as "Hue" | "Saturation" | "Brightness";
    return {
        name,
        enabled: true,
        inOutFunction: "ioBroker.State",
        inOutParameters: state.id,
        conversionFunction: `rgbHexToHomeKit${componentName}`,
    };
}

export function buildAutoConfiguration(controls: DetectedControl[], objects: StateObjects): AutoConfigureResult {
    const detectedTypes = [...new Set(controls.map(control => String(control.type)))];
    const services = new Map<
        string,
        {
            rule: DeviceRule;
            characteristics: Map<string, AutoCharacteristicConfig>;
            dimmerLevel?: DetectedState;
            rgbHexColor?: DetectedState;
        }
    >();

    for (const control of controls) {
        const rule = deviceRules[String(control.type)];
        if (!rule) {
            continue;
        }
        let service = services.get(rule.serviceType);
        if (!service) {
            service = { rule, characteristics: new Map() };
            services.set(rule.serviceType, service);
        }
        if (control.type === "dimmer") {
            service.dimmerLevel ??= findState(control, objects, ["SET"], "write");
        }
        if (control.type === "rgbSingle") {
            const rgbHexColor = findState(control, objects, ["RGB"], "write");
            if (rgbHexColor && commonOf(objects, rgbHexColor.id)?.read !== false && rgbHexColor.read !== false) {
                service.rgbHexColor ??= rgbHexColor;
            }
        }

        for (const [name, characteristicRule] of Object.entries(rule.characteristics)) {
            if (service.characteristics.has(name)) {
                continue;
            }
            const config = createCharacteristic(control, objects, name, characteristicRule);
            if (config) {
                service.characteristics.set(name, config);
            }
        }
    }

    const lightbulb = services.get("Lightbulb");
    if (lightbulb?.rgbHexColor) {
        const colorState = lightbulb.rgbHexColor;
        for (const component of ["Hue", "Saturation"] as const) {
            if (!lightbulb.characteristics.has(component)) {
                lightbulb.characteristics.set(component, createRgbHexCharacteristic(component, colorState));
            }
        }
        if (!lightbulb.characteristics.has("Brightness")) {
            lightbulb.characteristics.set("Brightness", createRgbHexCharacteristic("Brightness", colorState));
        }
    }
    if (lightbulb?.dimmerLevel && !lightbulb.characteristics.has("On")) {
        const levelState = lightbulb.dimmerLevel;
        const common = commonOf(objects, levelState.id);
        const maximum = typeof common?.max === "number" ? common.max : 100;
        lightbulb.characteristics.set("On", {
            name: "On",
            enabled: true,
            inOutFunction: "ioBroker.homematic.Dimmer.On",
            inOutParameters: {
                levelState: levelState.id,
                restoreToPreviousLevel: true,
                defaultSwitchOnLevel: maximum,
            },
            conversionFunction: "passthrough",
        });
        const brightness: AutoCharacteristicConfig = {
            name: "Brightness",
            enabled: true,
            inOutFunction: "ioBroker.homematic.Dimmer.Brightness",
            inOutParameters: { levelState: levelState.id },
            conversionFunction: "passthrough",
        };
        if (
            typeof common?.min === "number" &&
            typeof common.max === "number" &&
            (common.min !== 0 || common.max !== 100) &&
            common.max > common.min
        ) {
            brightness.conversionFunction = "scaleInt";
            brightness.conversionParameters = {
                "homekit.min": 0,
                "homekit.max": 100,
                "iobroker.min": common.min,
                "iobroker.max": common.max,
            };
        }
        lightbulb.characteristics.set("Brightness", brightness);
    }

    const detectedServices: AutoServiceConfig[] = [];
    let category: number | undefined;
    for (const [type, service] of services) {
        if (!service.rule.requiredCharacteristics.every(name => service.characteristics.has(name))) {
            continue;
        }
        detectedServices.push({
            name: type,
            type,
            subType: "",
            characteristics: [...service.characteristics.values()],
        });
        category ??= service.rule.category;
    }

    return { services: detectedServices, category, detectedTypes };
}
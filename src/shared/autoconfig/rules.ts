// Rule table: detector type -> HomeKit service. A table of rules with a required-characteristic gate;
// fixes its defects: the key is the result type `blind` (not `blinds`), HAP names LockCurrentState/LockTargetState,
// every required characteristic is emitted (PositionState, Current/TargetHeatingCoolingState,
// TemperatureDisplayUnits), no label heuristics (explicit value maps), lock `true` = unlocked (DEVICES.md), and
// StatusLowBattery/StatusFault add-ons on sensors.
import type { IBinding, IBuildContext, IVendorRules } from "./helpers";
import {
    boundChar,
    canRead,
    constChar,
    findState,
    levelConversion,
    mapConversion,
    note,
    onlyAck,
    parentId,
    rwChar,
    scriptConversion,
    stateByName,
    stateOf,
    upsert,
} from "./helpers";
import { homematic } from "./vendors/homematic";
import { shelly } from "./vendors/shelly";
import type {
    IBuildResult,
    ICharacteristic,
    IDetectedControl,
    IObjectCommon,
    IProposeOptions,
    TObjectMap,
    TSocketKind,
} from "./types";

export interface IRule {
    /** HAP service type (for `socket` this is the default, see `resolve`) */
    service: string;

    /** HAP accessory category */
    category: number;

    /** characteristics a service must have, otherwise the proposal is `partial` */
    required: string[];

    /** adds StatusLowBattery / StatusFault from the LOWBAT / UNREACH states */
    sensorAddons?: boolean;

    /** options-dependent service and category (relays: Switch / Outlet / Lightbulb) */
    resolve?(options: IProposeOptions): {
        service: string;
        category: number;
    };
    build(ctx: IBuildContext): IBuildResult;
}

export const VENDORS: IVendorRules[] = [homematic, shelly];

export const SOCKET_KINDS: Record<
    TSocketKind,
    {
        service: string;
        category: number;
    }
> = {
    Switch: { service: "Switch", category: 8 },
    Outlet: { service: "Outlet", category: 7 },
    Lightbulb: { service: "Lightbulb", category: 5 },
};

const BOOL_MAP_OPEN = mapConversion([
    [true, 1],
    [false, 0],
]);
const BOOL_MAP_CLOSED = mapConversion([
    [true, 0],
    [false, 1],
]);

function result(
    ctx: IBuildContext,
    characteristics: Array<ICharacteristic | undefined>,
    extra?: IBuildResult["extraServices"],
): IBuildResult {
    const list: ICharacteristic[] = [];
    characteristics.forEach(c => upsert(list, c));
    return { characteristics: list, extraServices: extra, notes: ctx.notes };
}

// warns when a state that the rule maps with a boolean value map is not boolean
function checkBoolean(ctx: IBuildContext, names: string[]): void {
    for (const name of names) {
        const state = stateByName(ctx.control, name);
        const type = state ? ctx.objects[state.id]?.common?.type : undefined;
        if (type && type !== "boolean") {
            note(ctx, "non-boolean-state");
        }
    }
}

// ---------------------------------------------------------------------------------------------------------------------
// lights

function dimmerOnAndBrightness(
    ctx: IBuildContext,
    levelNames: string[],
    onRead: string[],
    onWrite: string[],
): ICharacteristic[] {
    const out: ICharacteristic[] = [];
    const on = rwChar(ctx, "On", onRead, onWrite);
    const brightness = rwChar(ctx, "Brightness", levelNames, levelNames, { deferred: true, conversion: "level" });
    if (on) {
        out.push(on);
        if (brightness) {
            out.push(brightness);
        }
        return out;
    }
    // a dimmer with only a level: On / Brightness through the Homematic dimmer functions (they work for any level state)
    const level = findState(ctx, levelNames, "write");
    if (level) {
        const c = ctx.objects[level.id]?.common;
        out.push(
            boundChar("On", {
                inOutFunction: "ioBroker.homematic.Dimmer.On",
                inOutParameters: {
                    levelState: level.id,
                    restoreToPreviousLevel: true,
                    defaultSwitchOnLevel: typeof c?.max === "number" ? c.max : 100,
                },
            }),
            boundChar(
                "Brightness",
                {
                    inOutFunction: "ioBroker.homematic.Dimmer.Brightness",
                    inOutParameters: { levelState: level.id },
                },
                levelConversion(ctx.objects, level.id),
            ),
        );
    }
    return out;
}

const light: IRule = {
    service: "Lightbulb",
    category: 5,
    required: ["On"],
    build: ctx => {
        return result(ctx, [rwChar(ctx, "On", ["ON_ACTUAL", "SET"], ["SET"])]);
    },
};

const dimmer: IRule = {
    service: "Lightbulb",
    category: 5,
    required: ["On"],
    build: ctx => {
        return result(ctx, dimmerOnAndBrightness(ctx, ["ACTUAL", "SET"], ["ON_ACTUAL", "ON_SET"], ["ON_SET"]));
    },
};

// unit of a detector TEMPERATURE state: `mired` / `kelvin` by unit, else by range (mired values are below 1000)
function colorTemperatureScale(common: IObjectCommon | undefined): "mired" | "kelvin" | undefined {
    const unit = (common?.unit ?? "").trim().toLowerCase();
    if (unit === "mired" || unit === "mirek") {
        return "mired";
    }
    if (unit === "k" || unit === "kelvin" || unit === "°k") {
        return "kelvin";
    }
    if (unit !== "") {
        return undefined;
    }
    if (typeof common?.max === "number" && common.max <= 1000) {
        return "mired";
    }
    return "kelvin";
}

const ct: IRule = {
    service: "Lightbulb",
    category: 5,
    required: ["On"],
    build: ctx => {
        const chars = dimmerOnAndBrightness(ctx, ["BRIGHTNESS", "DIMMER"], ["ON_ACTUAL", "ON"], ["ON"]);
        const temp = findState(ctx, ["TEMPERATURE"], "write");
        if (temp) {
            const c = rwChar(ctx, "ColorTemperature", ["TEMPERATURE"], ["TEMPERATURE"], { deferred: true });
            const scale = colorTemperatureScale(ctx.objects[temp.id]?.common);
            if (c && scale === "mired") {
                // already mired (zigbee, deconz): passthrough, range clamped to HomeKit's 140..500
                const common = ctx.objects[temp.id]?.common;
                const min = typeof common?.min === "number" ? Math.max(140, Math.round(common.min)) : 140;
                const max = typeof common?.max === "number" ? Math.min(500, Math.round(common.max)) : 500;
                c.properties = min < max ? { minValue: min, maxValue: max } : { minValue: 140, maxValue: 500 };
                chars.push(c);
            } else if (c && scale === "kelvin") {
                // Kelvin (hue, shelly) <-> HomeKit mired (140..500)
                Object.assign(
                    c,
                    scriptConversion(
                        "return Math.min(500, Math.max(140, Math.round(1e6 / value)));",
                        "return Math.round(1e6 / value);",
                    ),
                    {
                        properties: { minValue: 140, maxValue: 500 },
                    },
                );
                chars.push(c);
            } else if (c) {
                // e.g. tradfri 0..100 %: no portable mapping, ColorTemperature is left out
                note(ctx, "color-temperature-unit-unknown");
            }
        }
        return result(ctx, chars);
    },
};

const hue: IRule = {
    service: "Lightbulb",
    category: 5,
    required: ["On"],
    build: ctx => {
        const chars = dimmerOnAndBrightness(ctx, ["BRIGHTNESS", "DIMMER"], ["ON_ACTUAL", "ON"], ["ON"]);
        const h = rwChar(ctx, "Hue", ["HUE"], ["HUE"], { deferred: true });
        if (h) {
            const c = ctx.objects[stateByName(ctx.control, "HUE")?.id ?? ""]?.common;
            if (c && typeof c.max === "number" && c.max > 360) {
                // the yahka `hue` conversion is 0..65535 <-> 0..360
                Object.assign(
                    h,
                    c.max === 65535 && (c.min ?? 0) === 0
                        ? { conversionFunction: "hue" }
                        : {
                              conversionFunction: "scaleInt",
                              conversionParameters: {
                                  "homekit.min": 0,
                                  "homekit.max": 360,
                                  "iobroker.min": c.min ?? 0,
                                  "iobroker.max": c.max,
                              },
                          },
                );
            }
            chars.push(h);
        }
        const s = rwChar(ctx, "Saturation", ["SATURATION"], ["SATURATION"], { deferred: true, conversion: "level" });
        if (s) {
            chars.push(s);
        }
        return result(ctx, chars);
    },
};

// ---------------------------------------------------------------------------------------------------------------------
// relays

const socket: IRule = {
    service: "Switch",
    category: 8,
    required: ["On"],
    resolve: options => SOCKET_KINDS[options.socketKind ?? "Switch"],
    build: ctx => {
        const chars: Array<ICharacteristic | undefined> = [rwChar(ctx, "On", ["ACTUAL", "SET"], ["SET"])];
        // only a power state of the same channel (Shelly Gen1 lists the shutter's power on the relay)
        const set = stateByName(ctx.control, "SET");
        const power = stateByName(ctx.control, "ELECTRIC_POWER");
        let outletInUse: ICharacteristic | undefined;
        if (set && power && parentId(power.id) === parentId(set.id) && canRead(ctx.objects, power)) {
            outletInUse = boundChar(
                "OutletInUse",
                onlyAckOrState(ctx.objects, power.id),
                scriptConversion("return value > 1;"),
            );
        }
        if (ctx.options.socketKind === "Outlet") {
            chars.push(outletInUse);
        }
        return { ...result(ctx, chars), outletInUse };
    },
};

function onlyAckOrState(objects: TObjectMap, id: string): IBinding {
    return objects[id]?.common?.write === true ? onlyAck(id) : stateOf(id);
}

// ---------------------------------------------------------------------------------------------------------------------
// covering

const blind: IRule = {
    service: "WindowCovering",
    category: 14,
    required: ["CurrentPosition", "PositionState", "TargetPosition"],
    build: ctx => {
        const set = findState(ctx, ["SET"], "write");
        const actual = findState(ctx, ["ACTUAL"], "read");
        const chars: Array<ICharacteristic | undefined> = [];
        const target = rwChar(ctx, "TargetPosition", ["SET"], ["SET"], { deferred: true, conversion: "level" });
        chars.push(target);
        const currentId = actual?.id ?? set?.id;
        if (currentId) {
            chars.push(
                boundChar(
                    "CurrentPosition",
                    onlyAckOrState(ctx.objects, currentId),
                    levelConversion(ctx.objects, set?.id ?? currentId),
                ),
            );
        }
        // direction: DIRECTION_ENUM (number, 0 stop / 1 up / 2 down) fits the Homematic conversion; a boolean DIRECTION does not
        const dir = findState(ctx, ["DIRECTION_ENUM"], "read");
        chars.push(
            dir
                ? boundChar("PositionState", stateOf(dir.id), {
                      conversionFunction: "HomematicDirectionToHomekitPositionState",
                  })
                : constChar("PositionState", 2),
        );
        const stop = findState(ctx, ["STOP"], "write");
        if (stop) {
            chars.push(boundChar("HoldPosition", stateOf(stop.id)));
        }
        return result(ctx, chars);
    },
};

// ---------------------------------------------------------------------------------------------------------------------
// thermostat

const thermostat: IRule = {
    service: "Thermostat",
    category: 9,
    required: [
        "CurrentHeatingCoolingState",
        "TargetHeatingCoolingState",
        "CurrentTemperature",
        "TargetTemperature",
        "TemperatureDisplayUnits",
    ],
    build: ctx => {
        const chars: Array<ICharacteristic | undefined> = [];
        const actual = findState(ctx, ["ACTUAL"], "read");
        if (actual) {
            chars.push(boundChar("CurrentTemperature", onlyAckOrState(ctx.objects, actual.id)));
        }
        chars.push(
            rwChar(ctx, "TargetTemperature", ["SET", "SET_HEATING"], ["SET", "SET_HEATING"], {
                deferred: true,
                properties: true,
            }),
        );
        const humidity = findState(ctx, ["HUMIDITY"], "read");
        if (humidity) {
            chars.push(boundChar("CurrentRelativeHumidity", onlyAckOrState(ctx.objects, humidity.id)));
        }
        const valve = findState(ctx, ["VALVE"], "read");
        chars.push(
            valve
                ? boundChar(
                      "CurrentHeatingCoolingState",
                      onlyAckOrState(ctx.objects, valve.id),
                      scriptConversion("return value > 0 ? 1 : 0;"),
                  )
                : constChar("CurrentHeatingCoolingState", 1),
        );
        // the generic MODE has no portable value semantics: fixed AUTO, and only AUTO offered
        const mode = constChar("TargetHeatingCoolingState", 3);
        mode.properties = { validValues: [3] };
        chars.push(mode);
        note(ctx, "mode-const");
        chars.push(constChar("TemperatureDisplayUnits", 0));
        return result(ctx, chars);
    },
};

// ---------------------------------------------------------------------------------------------------------------------
// sensors and contacts

// a sensor with one characteristic from ACTUAL; `isBoolean` notes a state that is not
const sensor = (
    service: string,
    characteristic: string,
    conversion?: Partial<ICharacteristic>,
    isBoolean = false,
): IRule => ({
    service,
    category: 10,
    required: [characteristic],
    sensorAddons: true,
    build: ctx => {
        const state = findState(ctx, ["ACTUAL"], "read");
        if (isBoolean) {
            checkBoolean(ctx, ["ACTUAL"]);
        }
        return result(ctx, [state && boundChar(characteristic, onlyAckOrState(ctx.objects, state.id), conversion)]);
    },
});

const temperature = sensor("TemperatureSensor", "CurrentTemperature");

const temperatureAndHumidity: IRule = {
    ...temperature,
    build: ctx => {
        const second = findState(ctx, ["SECOND"], "read");
        return {
            ...temperature.build(ctx),
            ...(second && {
                extraServices: [
                    {
                        type: "HumiditySensor",
                        characteristics: [boundChar("CurrentRelativeHumidity", onlyAckOrState(ctx.objects, second.id))],
                    },
                ],
            }),
        };
    },
};

const lock: IRule = {
    service: "LockMechanism",
    category: 6,
    required: ["LockCurrentState", "LockTargetState"],
    build: ctx => {
        checkBoolean(ctx, ["SET", "ACTUAL"]);
        // DEVICES.md: SET true = unlocked (opened); HAP 0 = UNSECURED, 1 = SECURED
        const set = findState(ctx, ["SET"], "write");
        const actual = findState(ctx, ["ACTUAL"], "read");
        const current = actual ? onlyAckOrState(ctx.objects, actual.id) : set && onlyAck(set.id);
        return result(ctx, [
            current && boundChar("LockCurrentState", current, BOOL_MAP_CLOSED),
            set && boundChar("LockTargetState", stateOf(set.id), BOOL_MAP_CLOSED),
        ]);
    },
};

export const RULES: Readonly<Record<string, IRule>> = {
    socket,
    light,
    dimmer,
    ct,
    hue,
    blind,
    thermostat,
    temperature: temperatureAndHumidity,
    humidity: sensor("HumiditySensor", "CurrentRelativeHumidity"),
    illuminance: sensor("LightSensor", "CurrentAmbientLightLevel", scriptConversion("return Math.max(0.0001, value);")),
    motion: sensor("MotionSensor", "MotionDetected", undefined, true),
    // door/window: true = open -> 1 (NOT_DETECTED); contact: true = closed -> 0 (DETECTED); windowTilt: 0 closed, 1 open, 2 tilted
    door: sensor("ContactSensor", "ContactSensorState", BOOL_MAP_OPEN, true),
    window: sensor("ContactSensor", "ContactSensorState", BOOL_MAP_OPEN, true),
    contact: sensor("ContactSensor", "ContactSensorState", BOOL_MAP_CLOSED, true),
    windowTilt: sensor(
        "ContactSensor",
        "ContactSensorState",
        mapConversion([
            [0, 0],
            [1, 1],
            [2, 1],
        ]),
    ),
    lock,
    fireAlarm: sensor("SmokeSensor", "SmokeDetected", BOOL_MAP_OPEN, true),
    coAlarm: sensor("CarbonMonoxideSensor", "CarbonMonoxideDetected", BOOL_MAP_OPEN, true),
    floodAlarm: sensor("LeakSensor", "LeakDetected", BOOL_MAP_OPEN, true),
};

/** Finds out how a detected type appears in HomeKit; undefined when yahka does not support it. */
export function ruleFor(type: string): IRule | undefined {
    return Object.prototype.hasOwnProperty.call(RULES, type) ? RULES[type] : undefined;
}

/** Finds the special rules of a vendor, for example Homematic, by the state ids. */
export function vendorFor(control: IDetectedControl): IVendorRules | undefined {
    const ids = control.states.map(s => s.id).filter((id): id is string => typeof id === "string" && id !== "");
    return VENDORS.find(v => v.matches(ids));
}

/** Builds the characteristics for one detected function: first the general rule, then the changes for the vendor. */
export function buildControl(
    control: IDetectedControl,
    objects: TObjectMap,
    options: IProposeOptions,
):
    | {
          rule: IRule;
          result: IBuildResult;
      }
    | undefined {
    const rule = ruleFor(control.type);
    if (!rule) {
        return undefined;
    }
    const ctx: IBuildContext = { control, objects, options, notes: [] };
    const base = rule.build(ctx);
    const vendor = vendorFor(control);
    let out = vendor?.override(control.type, ctx, base) ?? base;
    if (rule.sensorAddons) {
        out = { ...out, characteristics: addons(ctx, out.characteristics) };
    }
    return { rule, result: out };
}

// StatusLowBattery / StatusFault from LOWBAT / UNREACH (indicator states: true = low / unreachable)
function addons(ctx: IBuildContext, list: ICharacteristic[]): ICharacteristic[] {
    const out = [...list];
    const add = (name: string, stateName: string): void => {
        const s = findState(ctx, [stateName], "read");
        if (s) {
            upsert(out, boundChar(name, stateOf(s.id), BOOL_MAP_OPEN));
        }
    };
    add("StatusLowBattery", "LOWBAT");
    add("StatusFault", "UNREACH");
    return out;
}

// Shelly. Devices with a known layout are read from the object structure instead of the generic detector (which offers
// a Shelly 1 as a thermostat on a temperature offset and hides the second relay): `shellyDevices` plans one proposal per
// relay, roller shutter / cover, sensor set and extra sensor. Every other layout keeps the detector, which gets the
// objects without config, Fahrenheit and add-on states (`detectorObjects`).
//
// The blind override: the Position state alone cannot tell the movement state, so PositionState and HoldPosition are
// picked by the channel layout (Gen1: Shutter.Pause; Gen2/3: Cover<N>.Status and Cover<N>.Stop).
import type { IBuildContext, IVendorRules } from "../helpers";
import {
    boundChar,
    constChar,
    findState,
    isSettingState,
    lastSegment,
    mapConversion,
    nameOf,
    onlyAck,
    parentId,
    sanitizeDeviceName,
    siblingId,
    stateOf,
    upsert,
} from "../helpers";
import type { IBuildResult, IDetectedControl, TObjectMap, TSocketKind } from "../types";

const SHELLY_PREFIX = "shelly.";

const COVER_STATUS = mapConversion([
    ["opening", 1],
    ["closing", 0],
    ["open", 2],
    ["closed", 2],
    ["stopped", 2],
]);

function blind(ctx: IBuildContext, base: IBuildResult): IBuildResult | undefined {
    const set = findState(ctx, ["SET"], "write");
    if (!set?.id) {
        return undefined;
    }
    const channel = parentId(set.id);
    const status = siblingId(ctx, channel, "Status");
    const chars = [...base.characteristics];
    // Position is both the target and (acknowledged) the current value
    const position = chars.find(c => c.name === "TargetPosition");
    if (position) {
        upsert(chars, { ...position, name: "CurrentPosition", ...onlyAck(set.id) });
    }
    // Gen2/3: Status is the RPC string state. Gen1: Shutter.state is a command, not a status
    upsert(chars, status ? boundChar("PositionState", stateOf(status), COVER_STATUS) : constChar("PositionState", 2));
    const stop = siblingId(ctx, channel, status ? "Stop" : "Pause");
    if (stop) {
        upsert(chars, boundChar("HoldPosition", stateOf(stop)));
    }
    return { ...base, characteristics: chars };
}

export const shelly: IVendorRules = {
    name: "shelly",
    matches: ids => ids.length > 0 && ids.every(id => id.startsWith(SHELLY_PREFIX)),
    override(type, ctx, base) {
        return type === "blind" ? blind(ctx, base) : undefined;
    },
};

// ---------------------------------------------------------------------------------------------------------------------
// device layouts

/** one proposal read from the structure */
export interface IShellyPart {
    /** channel or state the proposal key is made of */
    anchorId: string;
    name: string;
    controls: IDetectedControl[];
    notes: string[];
    socketKind?: TSocketKind;

    /** optional sensor (chip temperature, add-on): listed after everything else */
    extra: boolean;
}

export interface IShellyDevice {
    /** known layout: the detector is not used at all */
    known: boolean;
    parts: IShellyPart[];

    /** why a known device without parts is not supported */
    reason?: string;
}

// config, UI and diagnostic states (matched on the channel and on the last id segment), and Fahrenheit
const HIDDEN_CHANNEL = /^(Sys|Cloud|Mqtt|WiFi|apClients)$|UI$/;
const HIDDEN_STATE =
    /offset|threshold|thr$|^(reboot|firmware.*|factoryResetFromSwitch|overtemperature|InputInverted|Persisted)$|^autotimer|^button\d?reverse$/i;
const FAHRENHEIT = /^(Fahrenheit|temperature(F\d*|\d+F|TargetF))$/;
const ADDON_CHANNEL = /^(ext|Ext)$/;

// channels that never make a layout unknown: handled here, or without anything HomeKit can use
const PLAIN_CHANNEL =
    /^(Relay\d+|Shutter|Cover\d+|Temperature\d+|Humidity\d+|Input\d+|EM\d*|EM1:\d+|EM1Data\d+|EMData\d+|EMTemperature|PM1:\d+|Emeter\d+|Total|Favorites|Flood\d+|DevicePower\d+|Voltmeter\d+|ADC|BLE|ext|Ext)$/;
const PLAIN_SENSOR = /^(flood|temperatureC|battery|wakeupevent)$/;
const BLE_PLAIN_STATE = /^(battery|button(_\d+)?|encrypted|encryptionKey|pid|receivedBy|lastRestart|rssi)$/;

const METER_CHANNEL = /^(EM\d*|EM1:\d+|PM1:\d+|Emeter\d+)$/;
const INPUT_CHANNEL = /^(Input\d+|Button|Relay\d+)$/;

// `rel` is the id below the device, split
const isHidden = (rel: string[]): boolean =>
    (rel.length > 1 && (HIDDEN_CHANNEL.test(rel[0]) || ADDON_CHANNEL.test(rel[0]))) ||
    HIDDEN_STATE.test(rel[rel.length - 1]) ||
    FAHRENHEIT.test(rel[rel.length - 1]);

const isPlain = (rel: string[]): boolean =>
    rel.length === 1 || PLAIN_CHANNEL.test(rel[0]) || (rel[0] === "sensor" && PLAIN_SENSOR.test(rel[1]));

interface ILayout {
    deviceId: string;
    ble: boolean;
    known: boolean;

    /** all states, relative to the device */
    states: string[];

    /** channel ids with a writable Switch / Position */
    relays: string[];
    covers: string[];
}

function layoutOf(deviceId: string, objects: TObjectMap): ILayout {
    const prefix = `${deviceId}.`;
    const states = Object.keys(objects)
        .filter(id => id.startsWith(prefix) && objects[id]?.type === "state")
        .map(id => id.slice(prefix.length))
        .sort((a, b) => a.localeCompare(b, "en", { numeric: true }));
    const channelsWith = (channel: RegExp, name: string, type: string): string[] =>
        states
            .map(rel => rel.split("."))
            .filter(rel => rel.length === 2 && channel.test(rel[0]) && rel[1] === name)
            .map(rel => `${prefix}${rel[0]}`)
            .filter(id => {
                const common = objects[`${id}.${name}`].common;
                return common?.write === true && (common.type ?? type) === type;
            });
    const ble = deviceId.split(".")[2] === "ble";
    const known = ble
        ? states.every(rel => BLE_PLAIN_STATE.test(rel))
        : states.every(rel => isHidden(rel.split(".")) || isPlain(rel.split(".")));
    return {
        deviceId,
        ble,
        known,
        states,
        relays: ble ? [] : channelsWith(/^Relay\d+$/, "Switch", "boolean"),
        covers: ble ? [] : channelsWith(/^(Shutter|Cover\d+)$/, "Position", "number"),
    };
}

const layoutsOf = (objects: TObjectMap): ILayout[] =>
    Object.keys(objects)
        .filter(id => id.startsWith(SHELLY_PREFIX) && objects[id]?.type === "device")
        .map(id => layoutOf(id, objects));

const chipStates = (l: ILayout): string[] =>
    l.relays.length + l.covers.length === 0
        ? []
        : l.states.filter(rel => /^((Relay|Cover)\d+\.)?temperatureC$/.test(rel));

// add-on sensors exist as states without an add-on as well: they count only with a value
const addonStates = (l: ILayout): string[] =>
    l.ble
        ? []
        : l.states.filter(
              rel =>
                  /^ext\.(temperatureC|humidity)\d*$|^Ext\.(temperature\d+C|humidity\d+)$/.test(rel) ||
                  // external sensor ids of the Gen2+ devices with built-in add-on inputs start at 100
                  (l.known && /^(Temperature\d{3}\.Celsius|Humidity\d{3}\.Relative)$/.test(rel)),
          );

/**
 * Hides states from the detector that would lead it to wrong suggestions, for example offsets or Shelly states with
 * their own rules.
 */
export function detectorObjects(objects: TObjectMap): TObjectMap {
    const out: TObjectMap = { ...objects };
    for (const l of layoutsOf(objects)) {
        const actuators = [...l.relays, ...l.covers].map(id => `${id.slice(l.deviceId.length + 1)}.`);
        const chip = new Set(chipStates(l));
        for (const rel of l.states) {
            if (l.known || isHidden(rel.split(".")) || chip.has(rel) || actuators.some(a => rel.startsWith(a))) {
                delete out[`${l.deviceId}.${rel}`];
            }
        }
    }
    for (const [id, object] of Object.entries(out)) {
        if (object?.type === "state" && object.common?.role === "level.temperature" && isSettingState(id)) {
            delete out[id];
        }
    }
    return out;
}

/** The states to read before `shellyDevices` can recognize the Shelly devices. */
export function shellyValueIds(objects: TObjectMap): string[] {
    return layoutsOf(objects).flatMap(l => {
        const d = l.deviceId;
        return [
            `${d}.Sys.deviceMode`,
            ...[...l.relays, ...l.covers].map(id => `${id}.ChannelName`),
            ...l.covers.map(id => `${id}.Position`),
            ...addonStates(l).map(rel => `${d}.${rel}`),
        ].filter(id => objects[id]?.type === "state");
    });
}

type TVariant = "relay" | "cover";

// `Sys.deviceMode`: relay | roller (Gen1), switch | cover (Gen2+); anything else (e.g. triphase) says nothing here
function modeOf(value: unknown): TVariant | undefined {
    if (value === "relay" || value === "switch") {
        return "relay";
    }
    return value === "roller" || value === "cover" || value === "shutter" ? "cover" : undefined;
}

// the adapter stores 101 when an uncalibrated Gen1 roller reports -1; an empty value says nothing
function isUnknownPosition(value: unknown): boolean {
    if (value === null || value === undefined || value === "") {
        return false;
    }
    const n = Number(value);
    return n < 0 || n > 100;
}

const isPlug = (deviceId: string, objects: TObjectMap): boolean =>
    !!(objects[`${deviceId}.PLUGS_UI`] ?? objects[`${deviceId}.POWERSTRIP_UI`]) ||
    /plug|^SHPLG|outdoorsg3/i.test(deviceId.split(".")[2].split("#")[0]);

const control = (type: string, states: Record<string, string | undefined>): IDetectedControl => ({
    type,
    states: Object.entries(states)
        .filter((entry): entry is [string, string] => !!entry[1])
        .map(([name, id]) => ({ name, id })),
});

function actuatorParts(l: ILayout, objects: TObjectMap, values: Record<string, unknown>): IShellyPart[] {
    const deviceName = sanitizeDeviceName(nameOf(objects, l.deviceId));
    const mode = modeOf(values[`${l.deviceId}.Sys.deviceMode`]);
    const both = l.relays.length > 0 && l.covers.length > 0;
    const socketKind: TSocketKind | undefined = isPlug(l.deviceId, objects) ? "Outlet" : undefined;
    const exists = (id: string): string | undefined => (objects[id]?.type === "state" ? id : undefined);

    const partsOf = (variant: TVariant): IShellyPart[] => {
        const channels = variant === "relay" ? l.relays : l.covers;
        const numbered = channels.length > 1 || (variant === "relay" && both);
        return channels.map((channel, index) => {
            const given = values[`${channel}.ChannelName`];
            const notes: string[] = [];
            if (mode ? mode !== variant : both) {
                notes.push(
                    !mode ? "mode-unknown" : variant === "relay" ? "relay-in-cover-device" : "cover-in-relay-mode",
                );
            }
            if (variant === "cover" && isUnknownPosition(values[`${channel}.Position`])) {
                notes.push("position-unknown");
            }
            return {
                anchorId: channel,
                name:
                    typeof given === "string" && /[\p{L}\p{N}]/u.test(given)
                        ? sanitizeDeviceName(given)
                        : numbered
                          ? `${deviceName} ${index + 1}`
                          : deviceName,
                controls: [
                    variant === "relay"
                        ? control("socket", {
                              SET: `${channel}.Switch`,
                              ELECTRIC_POWER: exists(`${channel}.Power`),
                          })
                        : control("blind", { SET: `${channel}.Position` }),
                ],
                notes,
                socketKind: variant === "relay" ? socketKind : undefined,
                extra: false,
            };
        });
    };
    return mode === "relay" ? [...partsOf("relay"), ...partsOf("cover")] : [...partsOf("cover"), ...partsOf("relay")];
}

// the sensors of a device form one proposal
function sensorPart(l: ILayout, objects: TObjectMap): IShellyPart[] {
    const of = (type: string, pattern: RegExp): IDetectedControl[] =>
        l.states.filter(rel => pattern.test(rel)).map(rel => control(type, { ACTUAL: `${l.deviceId}.${rel}` }));
    const controls = [
        ...of("floodAlarm", /^(sensor\.flood|Flood\d+\.alarm)$/),
        ...of("temperature", /^(sensor\.temperatureC|Temperature\d{1,2}\.Celsius)$/),
        ...of("humidity", /^Humidity\d{1,2}\.Relative$/),
    ];
    const first = controls[0]?.states[0].id;
    return first
        ? [
              {
                  anchorId: parentId(first),
                  name: sanitizeDeviceName(nameOf(objects, l.deviceId)),
                  controls,
                  notes: [],
                  extra: false,
              },
          ]
        : [];
}

function extraParts(l: ILayout, objects: TObjectMap, values: Record<string, unknown>): IShellyPart[] {
    const deviceName = sanitizeDeviceName(nameOf(objects, l.deviceId));
    const part = (rel: string, type: string, label: string, note: string): IShellyPart => {
        const id = `${l.deviceId}.${rel}`;
        return {
            anchorId: id,
            name: `${deviceName} ${label}`,
            controls: [control(type, { ACTUAL: id })],
            notes: [note],
            extra: true,
        };
    };
    const chip = chipStates(l).map(rel => {
        const channel = rel.includes(".") ? parentId(`${l.deviceId}.${rel}`) : "";
        const label = channel ? sanitizeDeviceName(nameOf(objects, channel)) : "Temperature";
        return { ...part(rel, "temperature", label, "internal-sensor"), ...(channel ? { anchorId: channel } : {}) };
    });
    const addons = addonStates(l)
        .filter(rel => Number.isFinite(values[`${l.deviceId}.${rel}`]))
        .map(rel => {
            const humidity = /humidity/i.test(rel);
            const label = rel.startsWith("ext.") || rel.startsWith("Ext.") ? lastSegment(rel) : rel.split(".")[0];
            return part(rel, humidity ? "humidity" : "temperature", label, "addon-sensor");
        });
    return [...chip, ...addons];
}

function reasonOf(l: ILayout): string | undefined {
    const channels = l.states.filter(rel => rel.includes(".")).map(rel => rel.split(".")[0]);
    if (channels.some(c => METER_CHANNEL.test(c))) {
        return "shelly-meter-only";
    }
    return l.ble || channels.some(c => INPUT_CHANNEL.test(c)) ? "shelly-buttons-only" : undefined;
}

/** Recognizes Shelly devices by their structure, because the general detector does not find all their parts. */
export function shellyDevices(objects: TObjectMap, values: Record<string, unknown> = {}): Map<string, IShellyDevice> {
    return new Map(
        layoutsOf(objects).map(l => {
            const parts = [
                ...actuatorParts(l, objects, values),
                // next to an unknown channel the detector keeps the sensors
                ...(l.known && !l.ble ? sensorPart(l, objects) : []),
                ...extraParts(l, objects, values),
            ];
            return [l.deviceId, { known: l.known, parts, reason: l.known ? reasonOf(l) : undefined }];
        }),
    );
}

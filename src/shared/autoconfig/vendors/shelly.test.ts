/**
 * Shelly devices: proposals built from the object structure (relays, roller shutters, covers, sensors), the states the
 * generic detector gets to see for the other layouts, and the thermostat guard. All ids and values are made up; the
 * object shapes follow the ioBroker.shelly adapter.
 */
import { describe, it } from "mocha";
import { expect } from "chai";
import { detectorObjects, propose, setSocketKind, shellyValueIds } from "..";
import type { IDetectedControl, IProposal, IProposeOptions, TObjectMap } from "..";
import { detectAll, loadObjects } from "../../../../test/helpers/autoconfig.detect";

type TCommon = Record<string, unknown>;

const SWITCH: TCommon = { type: "boolean", role: "switch", read: true, write: true };
const BUTTON: TCommon = { type: "boolean", role: "button", read: false, write: true };
const POSITION: TCommon = { type: "number", role: "level.blind", read: true, write: true, unit: "%" };
const TEXT: TCommon = { type: "string", role: "text", read: true, write: true };
const POWER: TCommon = { type: "number", role: "value.power", read: true, write: false, unit: "W" };
const CELSIUS: TCommon = { type: "number", role: "value.temperature", read: true, write: false, unit: "°C" };
const FAHRENHEIT: TCommon = { type: "number", role: "value.temperature", read: true, write: false, unit: "°F" };
const HUMIDITY: TCommon = { type: "number", role: "value.humidity", read: true, write: false, unit: "%" };
const OFFSET: TCommon = { type: "number", role: "level.temperature", read: true, write: true, unit: "°C" };
const ONLINE: TCommon = { type: "boolean", role: "indicator.reachable", read: true, write: false };
const BATTERY: TCommon = { type: "number", role: "value.battery", read: true, write: false, unit: "%" };
const MODE: TCommon = { type: "string", role: "state", read: true, write: true };
const CONFIG_SWITCH: TCommon = { type: "boolean", role: "state", read: true, write: true };

/** One device with its channels; `states` are ids relative to the device. */
function device(id: string, states: Record<string, TCommon>, name = "Dev"): TObjectMap {
    const out: TObjectMap = { [id]: { _id: id, type: "device", common: { name } } };
    for (const [rel, common] of Object.entries(states)) {
        const path = rel.split(".");
        if (path.length > 1) {
            const channel = `${id}.${path[0]}`;
            out[channel] = { _id: channel, type: "channel", common: { name: path[0] } };
        }
        out[`${id}.${rel}`] = {
            _id: `${id}.${rel}`,
            type: "state",
            common: { name: path[path.length - 1], ...common },
        };
    }
    return out;
}

const ID = {
    one: "shelly.0.SHSW-1#000001#1",
    two5: "shelly.0.SHSW-25#000002#1",
    pm2: "shelly.0.shellyplus2pm#000003#1",
    plug: "shelly.0.shellyplugmg3#000004#1",
    plug1: "shelly.0.shellyplug-s#000005#1",
    flood: "shelly.0.SHWT-1#000006#1",
    ht: "shelly.0.shellyhtg3#000007#1",
    pm: "shelly.0.shellyplugpmg3#000008#1",
    em: "shelly.0.shellypro3em#000009#1",
    ble: "shelly.0.ble.000000000010",
};

const COMMON = { online: ONLINE, "Sys.eco": CONFIG_SWITCH, temperatureC: CELSIUS, overtemperature: CONFIG_SWITCH };

const relay = (n: number, extra: Record<string, TCommon> = {}): Record<string, TCommon> => ({
    [`Relay${n}.Switch`]: SWITCH,
    [`Relay${n}.ChannelName`]: TEXT,
    [`Relay${n}.ButtonReverse`]: OFFSET,
    ...Object.fromEntries(Object.entries(extra).map(([k, v]) => [`Relay${n}.${k}`, v])),
});

const shelly1 = (): TObjectMap =>
    device(ID.one, {
        ...COMMON,
        ...relay(0),
        "ext.temperatureC1": CELSIUS,
        "ext.temperatureF1": FAHRENHEIT,
        "ext.temperatureOffsetC1": OFFSET,
        "ext.humidity1": HUMIDITY,
        "ext.switch1": { type: "boolean", role: "switch", read: true, write: false },
    });

const SHUTTER = {
    "Shutter.Position": POSITION,
    "Shutter.Pause": BUTTON,
    "Shutter.ButtonReverse": OFFSET,
    "Shutter.state": { type: "string", role: "state", read: true, write: true },
};

const shelly25 = (): TObjectMap =>
    device(ID.two5, {
        ...COMMON,
        "Sys.deviceMode": MODE,
        ...relay(0, { Power: POWER }),
        ...relay(1, { Power: POWER }),
        ...SHUTTER,
    });

const plus2pm = (): TObjectMap =>
    device(ID.pm2, {
        ...COMMON,
        "Sys.deviceMode": MODE,
        ...relay(0, { Power: POWER, temperatureC: CELSIUS, temperatureF: FAHRENHEIT }),
        ...relay(1, { Power: POWER, temperatureC: CELSIUS }),
        "Ext.temperature100C": CELSIUS,
        "Ext.temperature100F": FAHRENHEIT,
        "Ext.humidity100": HUMIDITY,
        "Ext.switch100": SWITCH,
        "Input0.Status": { type: "boolean", role: "indicator", read: true, write: false },
    });

const plug = (id: string, ui: boolean): TObjectMap =>
    device(id, {
        online: ONLINE,
        ...relay(0, { Power: POWER }),
        ...(ui ? { "PLUGS_UI.NightModeEnabled": SWITCH } : {}),
    });

const flood = (): TObjectMap =>
    device(ID.flood, {
        online: ONLINE,
        "Sys.eco": CONFIG_SWITCH,
        "sensor.flood": { type: "boolean", role: "sensor.alarm.flood", read: true, write: false },
        "sensor.temperatureC": CELSIUS,
        "sensor.temperatureF": FAHRENHEIT,
        "sensor.battery": BATTERY,
    });

const ht = (): TObjectMap =>
    device(ID.ht, {
        online: ONLINE,
        "Sys.eco": CONFIG_SWITCH,
        "Temperature0.Celsius": CELSIUS,
        "Temperature0.Fahrenheit": FAHRENHEIT,
        "Temperature0.Offset_C": OFFSET,
        "Temperature0.ReportThreshold": OFFSET,
        "Humidity0.Relative": HUMIDITY,
        "Humidity0.ReportThreshold": OFFSET,
        "DevicePower0.BatteryPercent": BATTERY,
    });

const pmOnly = (): TObjectMap =>
    device(ID.pm, {
        online: ONLINE,
        "PM1:0.Power": POWER,
        "PLUGPM_UI.NightModeEnabled": SWITCH,
        "Sys.eco": CONFIG_SWITCH,
    });

const em = (): TObjectMap =>
    device(ID.em, {
        online: ONLINE,
        "Sys.deviceMode": MODE,
        "EM0.TotalActivePower": POWER,
        "EMTemperature.tC": CELSIUS,
        "EMTemperature.Offset": OFFSET,
        "Ext.switch100": SWITCH,
    });

const ble = (extra: Record<string, TCommon> = {}): TObjectMap =>
    device(ID.ble, {
        battery: { type: "number", role: "value", read: true, write: false },
        button_1: { type: "number", role: "value", read: true, write: false },
        encrypted: { type: "boolean", role: "value", read: true, write: false },
        pid: { type: "number", role: "value", read: true, write: false },
        ...extra,
    });

const controlsOf = (objects: TObjectMap): IDetectedControl[] => detectAll(objects).flatMap(d => d.controls);

/** The wizard's path: the detector sees the filtered objects, the mapping all of them. */
const run = (objects: TObjectMap, values: Record<string, unknown> = {}, options: IProposeOptions = {}): IProposal[] =>
    propose(controlsOf(detectorObjects(objects)), objects, { ...options, values });

const types = (p: IProposal): string[] => p.services.map(s => s.type);
const summary = (ps: IProposal[]): Array<[string, string, boolean]> =>
    ps.map(p => [p.name, types(p).join("+"), p.defaultChecked]);
const checked = (ps: IProposal[]): string[] => ps.filter(p => p.defaultChecked).flatMap(types);
const paramsOf = (p: IProposal, name: string): unknown =>
    p.services.flatMap(s => s.characteristics).find(c => c.name === name)?.inOutParameters;
const unique = (list: string[]): boolean => new Set(list).size === list.length;

describe("autoconfig: Shelly layouts", () => {
    it("a Shelly 1 is one relay: no thermostat on the offset, nothing for empty add-on states", () => {
        const ps = run(shelly1());
        expect(summary(ps)).to.deep.equal([
            ["Dev", "Switch", true],
            ["Dev Temperature", "TemperatureSensor", false],
        ]);
        expect(ps[0].key).to.equal(`${ID.one}|main`);
        expect(paramsOf(ps[0], "On")).to.equal(`${ID.one}.Relay0.Switch`);
        expect(ps[1].notes).to.deep.equal(["internal-sensor"]);
        expect(ps.every(p => p.availability?.state === `${ID.one}.online`)).to.equal(true);
    });

    it("add-on sensors are offered unchecked, and only with a value", () => {
        const values = { [`${ID.one}.ext.temperatureC1`]: 7, [`${ID.one}.ext.humidity1`]: null };
        const ps = run(shelly1(), values);
        const addon = ps.filter(p => p.notes.includes("addon-sensor"));
        expect(summary(addon)).to.deep.equal([["Dev temperatureC1", "TemperatureSensor", false]]);
        expect(shellyValueIds(shelly1())).to.include(`${ID.one}.ext.temperatureC1`);
    });

    describe("Shelly 2.5: relay or roller", () => {
        const mode = (value: unknown): Record<string, unknown> => ({ [`${ID.two5}.Sys.deviceMode`]: value });

        it("roller mode: the shutter is checked, both relays are offered unchecked", () => {
            const ps = run(shelly25(), mode("roller"));
            expect(summary(ps).slice(0, 3)).to.deep.equal([
                ["Dev", "WindowCovering", true],
                ["Dev 1", "Switch", false],
                ["Dev 2", "Switch", false],
            ]);
            expect(ps[1].notes).to.include("relay-in-cover-device");
            expect(paramsOf(ps[0], "PositionState")).to.equal("2");
            expect(paramsOf(ps[0], "HoldPosition")).to.equal(`${ID.two5}.Shutter.Pause`);
        });

        it("relay mode: two relays are checked, the shutter is offered unchecked", () => {
            const ps = run(shelly25(), mode("relay"));
            expect(summary(ps).slice(0, 3)).to.deep.equal([
                ["Dev 1", "Switch", true],
                ["Dev 2", "Switch", true],
                ["Dev", "WindowCovering", false],
            ]);
            expect(ps[2].notes).to.deep.equal(["cover-in-relay-mode"]);
        });

        it("position 101 (not calibrated): the shutter is offered unchecked, with a note", () => {
            const ps = run(shelly25(), { ...mode("roller"), [`${ID.two5}.Shutter.Position`]: 101 });
            const shutter = ps.find(p => types(p).includes("WindowCovering"));
            expect(shutter?.defaultChecked).to.equal(false);
            expect(shutter?.notes).to.deep.equal(["position-unknown"]);
            expect(shutter?.status).to.equal("ok");
            expect(checked(ps)).to.deep.equal([]);
        });

        for (const position of [0, 100, undefined]) {
            it(`position ${JSON.stringify(position)}: no note`, () => {
                const ps = run(shelly25(), { ...mode("roller"), [`${ID.two5}.Shutter.Position`]: position });
                expect(ps[0].notes).to.deep.equal([]);
                expect(ps[0].defaultChecked).to.equal(true);
            });
        }
    });

    it("a 2PM in switch mode gives one proposal per relay, keys and names are unique and stable", () => {
        const values = { [`${ID.pm2}.Sys.deviceMode`]: "switch" };
        const ps = run(plus2pm(), values);
        expect(summary(ps.filter(p => p.defaultChecked))).to.deep.equal([
            ["Dev 1", "Switch", true],
            ["Dev 2", "Switch", true],
        ]);
        expect(ps.every(p => p.services.every(s => s.type === "Switch" || s.type === "TemperatureSensor"))).to.equal(
            true,
        );
        expect(ps.flatMap(p => p.stateIds).join()).not.to.match(/Fahrenheit|temperatureF|100F|Ext\./);
        expect(unique(ps.map(p => p.key))).to.equal(true);
        expect(unique(ps.map(p => p.name))).to.equal(true);
        expect(run(plus2pm(), values)).to.deep.equal(ps);
    });

    it("ChannelName names a relay when it is set and not blank; equal names get a number", () => {
        const names = (a: unknown, b: unknown): string[] =>
            run(plus2pm(), {
                [`${ID.pm2}.Sys.deviceMode`]: "switch",
                [`${ID.pm2}.Relay0.ChannelName`]: a,
                [`${ID.pm2}.Relay1.ChannelName`]: b,
            })
                .filter(p => p.defaultChecked)
                .map(p => p.name);
        expect(names("Left lamp", "   ")).to.deep.equal(["Left lamp", "Dev 2"]);
        expect(names("Lamp", "Lamp")).to.deep.equal(["Lamp", "Lamp 2"]);
        expect(shellyValueIds(plus2pm())).to.include(`${ID.pm2}.Relay1.ChannelName`);
    });

    for (const [label, id, ui] of [
        ["with a PLUGS_UI channel", ID.plug, true],
        ["by its model name", ID.plug1, false],
    ] as const) {
        it(`a plug ${label} is one Outlet, with OutletInUse from the relay power`, () => {
            const ps = run(plug(id, ui));
            expect(summary(ps)).to.deep.equal([["Dev", "Outlet", true]]);
            expect(ps[0].category).to.equal(7);
            expect(ps[0].socketKind).to.equal("Outlet");
            expect(paramsOf(ps[0], "OutletInUse")).to.equal(`${id}.Relay0.Power`);
            const asSwitch = setSocketKind(ps[0], "Switch");
            expect(paramsOf(asSwitch, "OutletInUse")).to.equal(undefined);
        });
    }

    it("a flood sensor is one proposal: leak and temperature, no availability (battery)", () => {
        const ps = run(flood());
        expect(summary(ps)).to.deep.equal([["Dev", "LeakSensor+TemperatureSensor", true]]);
        expect(ps[0].category).to.equal(10);
        expect(paramsOf(ps[0], "CurrentTemperature")).to.equal(`${ID.flood}.sensor.temperatureC`);
        expect(ps[0].availability).to.equal(undefined);
    });

    // the adapter creates `apClients` for every Gen2+ device: it must not make a layout unknown
    describe("the access point clients of Gen2+ devices change nothing", () => {
        const withClients = (objects: TObjectMap): TObjectMap => {
            const [id] = Object.keys(objects); // the device comes first
            const client = `${id}.apClients.0200000000aa`;
            return {
                ...objects,
                ...device(id, {
                    "apClients.count": { type: "number", role: "value", read: true, write: false },
                }),
                [client]: { _id: client, type: "channel", common: { name: "Client" } },
                [`${client}.ip`]: {
                    _id: `${client}.ip`,
                    type: "state",
                    common: { name: "ip", type: "string", role: "info.ip", read: true, write: false },
                },
            };
        };
        const inputs = (...numbers: number[]): Record<string, TCommon> =>
            Object.fromEntries(
                numbers.flatMap(n => [
                    [`Input${n}.Status`, { type: "boolean", role: "indicator", read: true, write: false }],
                    [`Input${n}.InputInverted`, SWITCH],
                ]),
            );
        for (const [label, objects] of [
            [
                "Plus 1",
                device("shelly.0.shellyplus1#000012#1", {
                    online: ONLINE,
                    "Sys.eco": CONFIG_SWITCH,
                    ...relay(0),
                    ...inputs(0),
                }),
            ],
            ["i4", device("shelly.0.shellyplusi4#000013#1", { online: ONLINE, ...inputs(0, 1, 2, 3) })],
            ["Pro 3EM", em()],
            ["PM plug", pmOnly()],
        ] as const) {
            it(label, () => {
                expect(run(withClients(objects))).to.deep.equal(run(objects));
            });
        }
    });

    it("a wall display: the relay and one proposal with the room sensors, no switch for settings", () => {
        const id = "shelly.0.shellywalldisplay#000014#1";
        const objects = device(id, {
            online: ONLINE,
            ...relay(0),
            "Input0.Status": { type: "boolean", role: "indicator", read: true, write: false },
            "Input0.InputInverted": SWITCH,
            "Boolean200.Persisted": SWITCH,
            "Temperature0.Celsius": CELSIUS,
            "Humidity0.Relative": HUMIDITY,
            "Illuminance0.Lux": { type: "number", role: "value.brightness", read: true, write: false, unit: "lux" },
        });
        const ps = run(objects);
        expect(ps.map(p => [types(p).sort().join("+"), p.defaultChecked])).to.deep.equal([
            ["Switch", true],
            ["HumiditySensor+LightSensor+TemperatureSensor", true],
        ]);
        expect([unique(ps.map(p => p.key)), unique(ps.map(p => p.name))]).to.deep.equal([true, true]);
    });

    it("a Flood Gen4 is a leak sensor, no availability (battery)", () => {
        const id = "shelly.0.shellyfloodg4#000015#1";
        const objects = device(id, {
            online: ONLINE,
            "Sys.deviceMode": MODE,
            "Flood0.alarm": { type: "boolean", role: "indicator.alarm.flood", read: true, write: false },
            "Flood0.mute": { type: "boolean", role: "indicator", read: true, write: false },
            "DevicePower0.BatteryPercent": BATTERY,
            "DevicePower0.BatteryVoltage": { type: "number", role: "value.voltage", read: true, write: false },
        });
        const ps = run(objects);
        expect(summary(ps)).to.deep.equal([["Dev", "LeakSensor", true]]);
        expect(paramsOf(ps[0], "LeakDetected")).to.equal(`${id}.Flood0.alarm`);
        expect(ps[0].availability).to.equal(undefined);
    });

    it("an H&T is one proposal: temperature and humidity, never a thermostat", () => {
        const ps = run(ht());
        expect(summary(ps)).to.deep.equal([["Dev", "TemperatureSensor+HumiditySensor", true]]);
        expect(paramsOf(ps[0], "CurrentTemperature")).to.equal(`${ID.ht}.Temperature0.Celsius`);
        expect(ps[0].availability).to.equal(undefined);
    });

    for (const [label, objects, note] of [
        ["a PM-only plug", pmOnly(), "shelly-meter-only"],
        ["a 3-phase meter", em(), "shelly-meter-only"],
        ["a BLE button", ble(), "shelly-buttons-only"],
    ] as const) {
        it(`${label} is not supported, with a reason`, () => {
            const ps = run(objects);
            expect(ps.map(p => [p.status, p.services.length, p.notes])).to.deep.equal([["unsupported", 0, [note]]]);
            expect(ps[0].defaultChecked).to.equal(false);
        });
    }

    it("a BLE device with sensor values keeps the detector", () => {
        const objects = ble({ temperature: CELSIUS });
        expect(run(objects).flatMap(types)).to.deep.equal(["TemperatureSensor"]);
    });

    // dimmers, RGBW, bulbs, door/window, motion and TRV: the generic detector, minus config, Fahrenheit and ext states
    describe("unknown layouts keep the generic detector", () => {
        const objects = loadObjects("shelly-other-layouts");
        const ps = run(objects);
        const of = (model: string): Array<[string, boolean, Record<string, unknown>]> =>
            ps
                .filter(p => p.deviceId.startsWith(`shelly.0.${model}#`))
                .flatMap(p =>
                    p.services.map((s): [string, boolean, Record<string, unknown>] => [
                        s.type,
                        p.defaultChecked,
                        Object.fromEntries(
                            s.characteristics
                                .filter(c => c.inOutFunction !== "const")
                                .map(c => [c.name, String(c.inOutParameters).replace(/^.*?#1\./, "")]),
                        ),
                    ]),
                );

        it("dimmer 1 and 2", () => {
            expect(of("SHDM-1")).to.deep.equal([["Switch", true, { On: "lights.Switch" }]]);
        });

        it("RGBW2 and bulb duo", () => {
            expect(of("SHRGBW2")).to.deep.equal([
                ["Lightbulb", false, { Hue: "lights.hue", Saturation: "lights.saturation" }],
            ]);
            expect(of("SHBDUO-1")).to.deep.equal([
                [
                    "Lightbulb",
                    true,
                    { On: "lights.Switch", Brightness: "lights.brightness", ColorTemperature: "lights.temp" },
                ],
            ]);
        });

        it("door/window 2 and motion 2: the sensors, in °C, and no switch for Sys.eco", () => {
            expect(of("SHDW-2")).to.deep.equal([
                ["ContactSensor", true, { ContactSensorState: "sensor.door" }],
                ["TemperatureSensor", true, { CurrentTemperature: "sensor.temperatureC" }],
                ["LightSensor", true, { CurrentAmbientLightLevel: "sensor.lux" }],
            ]);
            expect(of("SHMOS-02")).to.deep.equal([
                ["MotionSensor", true, { MotionDetected: "sensor.motion" }],
                ["TemperatureSensor", true, { CurrentTemperature: "sensor.temperatureC" }],
            ]);
        });

        it("the TRV stays a thermostat with its target temperature, in °C", () => {
            expect(of("SHTRV-01")).to.deep.equal([
                [
                    "Thermostat",
                    true,
                    {
                        CurrentTemperature: "tmp.temperatureC",
                        TargetTemperature: "tmp.temperatureTargetC",
                        CurrentHeatingCoolingState: "tmp.valvePosition",
                    },
                ],
            ]);
        });
    });
});

describe("autoconfig: no thermostat on an offset or threshold (every adapter)", () => {
    const thermostat = (last: string): IProposal[] => {
        const objects = device("x.0.dev", { [`ch.${last}`]: OFFSET, "ch.actual": CELSIUS });
        return propose(
            [
                {
                    type: "thermostat",
                    states: [
                        { name: "SET", id: `x.0.dev.ch.${last}` },
                        { name: "ACTUAL", id: "x.0.dev.ch.actual" },
                    ],
                },
            ],
            objects,
        );
    };

    for (const last of ["temperatureOffsetC1", "Offset_C", "ReportThreshold", "TEMPERATURE_OFFSET"]) {
        it(`${last} is not a target temperature`, () => {
            expect(thermostat(last)).to.deep.equal([]);
        });
    }

    for (const last of [
        "SET_TEMPERATURE",
        "SET_POINT_TEMPERATURE",
        "temperatureTargetC",
        "setpoint",
        "heating-threshold-temperature",
    ]) {
        it(`${last} stays a target temperature`, () => {
            expect(thermostat(last).map(types)).to.deep.equal([["Thermostat"]]);
        });
    }

    describe("through the real detector", () => {
        const id = "x.0.dev";
        const detected = (states: Record<string, TCommon>): IProposal[] => run(device(id, states));
        const sensors = { temperature: CELSIUS, humidity: HUMIDITY };

        it("an offset next to two sensors leaves both sensors", () => {
            const ps = detected({ ...sensors, temperature_offset: OFFSET });
            expect(ps.flatMap(types).sort()).to.deep.equal(["HumiditySensor", "TemperatureSensor"]);
        });

        it("a thermostat with an extra offset keeps its target temperature", () => {
            const ps = detected({ temperature: CELSIUS, target_temperature: OFFSET, temperature_offset: OFFSET });
            expect(ps.map(types)).to.deep.equal([["Thermostat"]]);
            expect(paramsOf(ps[0], "TargetTemperature")).to.equal(`${id}.target_temperature`);
        });
    });
});

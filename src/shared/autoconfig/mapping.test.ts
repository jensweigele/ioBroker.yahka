/**
 * Detector output -> HomeKit mapping (fixtures run through the real detector, plus synthetic controls).
 */
import * as fs from "node:fs";
import * as path from "node:path";
import { describe, it } from "mocha";
import { expect } from "chai";
import { Characteristic, Service } from "@homebridge/hap-nodejs";
import { utils } from "@iobroker/testing";
import "../../functions/register";
import { conversionFactory, functionFactory, inOutFactory } from "../../functions/factory";
import { OBJECT_FIXTURES, detectAll, loadObjects, loadValues } from "../../../test/helpers/autoconfig.detect";
import { applyProposals, pickState, propose, removeService, setSocketKind, isComplete } from ".";
import { availabilityOf } from "./availability";
import { RULES } from "./rules";
import type { IDetectedControl, IProposal, IProposeOptions, TObjectMap } from ".";
import { repoRoot } from "../../../test/helpers/helpers";

const { adapter } = utils.unit.createMocks({ name: "yahka", instance: 0 });

function fixtureProposals(name: string, options: IProposeOptions = {}): IProposal[] {
    const objects = loadObjects(name);
    return propose(
        detectAll(objects).flatMap(d => d.controls),
        objects,
        { values: loadValues(name), ...options },
    );
}

const uniqTypes = (ps: IProposal[]): string[] => [...new Set(ps.flatMap(p => p.detectedTypes))];
const main = (ps: IProposal[]): IProposal => ps.find(p => p.key.endsWith("|main"))!;
const char = (p: IProposal, service: string, name: string): any =>
    p.services.find(s => s.type === service)!.characteristics.find(c => c.name === name);

// synthetic objects/controls
const state = (id: string, common: Record<string, unknown> = {}): [string, any] => [
    id,
    { _id: id, type: "state", common: { type: "boolean", read: true, write: true, ...common } },
];
const objectsOf = (...entries: Array<[string, any]>): TObjectMap => ({
    "x.0.dev": { type: "device", common: { name: "Dev" } },
    "x.0.dev.ch": { type: "channel", common: { name: "Ch" } },
    ...Object.fromEntries(entries),
});
const control = (type: string, states: Record<string, string>): IDetectedControl => ({
    type,
    states: Object.entries(states).map(([name, id]) => ({ name, id })),
});

describe("autoconfig: fixtures through the detector", () => {
    describe("HmIP-eTRV-2 I9F (real-dump structure, variant suffix in native.TYPE)", () => {
        const ps = fixtureProposals("hmip-etrv-2-i9f");
        const p = main(ps);
        it("reads the mode from SET_POINT_MODE, writes it to CONTROL_MODE; the write-only BOOST_MODE stays out", () => {
            const c = char(p, "Thermostat", "TargetHeatingCoolingState");
            expect(c.inOutFunction).to.equal("ioBroker.MultiState");
            expect(c.inOutParameters).to.deep.equal([
                {
                    readState: "hm-rpc.0.000A1B2C3D4E5F.1.SET_POINT_MODE",
                    writeState: "hm-rpc.0.000A1B2C3D4E5F.1.CONTROL_MODE",
                },
            ]);
            expect(c.conversionFunction).to.equal("HomematicControlModeToHomekitHeatingCoolingState");
            expect(c.properties).to.deep.equal({ validValues: [1, 3] });
            expect(p.stateIds.join()).not.to.match(/BOOST_MODE/);
            expect(char(p, "Thermostat", "TargetTemperature").properties).to.deep.equal({
                minValue: 4.5,
                maxValue: 30.5,
                minStep: 0.5,
            });
            const valve = char(p, "Thermostat", "CurrentHeatingCoolingState");
            expect(valve.inOutParameters).to.equal("hm-rpc.0.000A1B2C3D4E5F.1.LEVEL");
            expect(valve.conversionFunction).to.equal("HomematicValveLevelToHomekitHeatingCoolingState");
        });
        it("the WINDOW_STATE input is an unchecked internal contact sensor", () => {
            const s = ps.find(x => x.notes.includes("internal-sensor"));
            expect(s!.services.map(x => x.type)).to.deep.equal(["ContactSensor"]);
            expect(s!.defaultChecked).to.equal(false);
        });
    });

    describe("Homematic IP thermostat mode: the CONTROL_MODE write state", () => {
        const id = "hm-rpc.2.INT0000001.1";
        it("heating group (HmIP-HEATING): read SET_POINT_MODE, write CONTROL_MODE", () => {
            const p = main(fixtureProposals("hmip-heating-group"));
            const c = char(p, "Thermostat", "TargetHeatingCoolingState");
            expect(p.status).to.equal("ok");
            expect(c.inOutFunction).to.equal("ioBroker.MultiState");
            expect(c.inOutParameters).to.deep.equal([
                { readState: `${id}.SET_POINT_MODE`, writeState: `${id}.CONTROL_MODE` },
            ]);
            // a group has no UNREACH: a missing state would take the thermostat offline
            expect(p.availability).to.equal(undefined);
        });
    });

    describe("electricity over the battery voltage only", () => {
        it("is no device type: no unsupported proposal for it", () => {
            const objects = objectsOf(state("x.0.dev.0.OPERATING_VOLTAGE", { type: "number", write: false }));
            const ps = propose([control("electricity", { VOLTAGE: "x.0.dev.0.OPERATING_VOLTAGE" })], objects);
            expect(ps).to.deep.equal([]);
        });
    });

    describe("HmIP-BROLL", () => {
        const ps = fixtureProposals("hmip-broll");
        const p = main(ps);
        it("is a WindowCovering with all required characteristics", () => {
            expect(ps).to.have.length(1);
            expect(p.status).to.equal("ok");
            expect(p.category).to.equal(14);
            expect(p.services[0].characteristics.map(c => c.name)).to.include.members([
                "CurrentPosition",
                "PositionState",
                "TargetPosition",
                "HoldPosition",
            ]);
        });
        it("TargetPosition [ch4.LEVEL, ch4.PROCESS], CurrentPosition ch3.LEVEL, PositionState ACTIVITY_STATE", () => {
            expect(char(p, "WindowCovering", "TargetPosition")).to.include({
                inOutFunction: "ioBroker.homematic.WindowCovering.TargetPosition",
            });
            expect(char(p, "WindowCovering", "TargetPosition").inOutParameters).to.deep.equal([
                "hm-rpc.0.00AAABBBA74CCC.4.LEVEL",
                "hm-rpc.0.00AAABBBA74CCC.4.PROCESS",
            ]);
            expect(char(p, "WindowCovering", "CurrentPosition").inOutParameters).to.equal(
                "hm-rpc.0.00AAABBBA74CCC.3.LEVEL",
            );
            const ps2 = char(p, "WindowCovering", "PositionState");
            expect(ps2.inOutParameters).to.equal("hm-rpc.0.00AAABBBA74CCC.4.ACTIVITY_STATE");
            expect(ps2.conversionFunction).to.equal("HomematicDirectionToHomekitPositionState");
            expect(char(p, "WindowCovering", "HoldPosition").inOutParameters).to.equal(
                "hm-rpc.0.00AAABBBA74CCC.4.STOP",
            );
        });
    });

    describe("HM-CC-RT-DN (authored fixture)", () => {
        const p = main(fixtureProposals("hm-cc-rt-dn"));
        it("TargetTemperature is SET_TEMPERATURE, never MANU_MODE", () => {
            expect(char(p, "Thermostat", "TargetTemperature").inOutParameters).to.equal(
                "hm-rpc.0.NEQ0123456.4.SET_TEMPERATURE",
            );
            expect(JSON.stringify(p.services)).to.not.contain("MANU_MODE");
        });
        it("the read-only CONTROL_MODE makes it partial (mode not switchable) and unchecked", () => {
            const c = char(p, "Thermostat", "TargetHeatingCoolingState");
            expect(c.inOutFunction).to.equal("ioBroker.State.OnlyACK");
            expect(c.inOutParameters).to.equal("hm-rpc.0.NEQ0123456.4.CONTROL_MODE");
            expect(c.conversionFunction).to.equal("HomematicControlModeToHomekitHeatingCoolingState");
            expect(c.properties).to.deep.equal({ validValues: [1, 3] });
            expect(p.status).to.equal("partial");
            expect(p.notes).to.include.members(["mode-not-switchable", "lossy-mode"]);
            expect(p.defaultChecked).to.equal(false);
            expect(isComplete(p)).to.equal(true);
        });
    });

    describe("Shelly", () => {
        it("Gen2 Plus 2PM cover: Status map and Stop; the internal temperature sensor is listed unchecked", () => {
            const ps = fixtureProposals("shelly-plus2pm-cover");
            const p = main(ps);
            const c = char(p, "WindowCovering", "PositionState");
            expect(c.inOutParameters).to.equal("shelly.0.shellyplus2pm#C8F09E8A1B2C#1.Cover0.Status");
            expect(c.conversionFunction).to.equal("map");
            expect(c.conversionParameters.mappings).to.deep.equal([
                { left: "opening", right: 1 },
                { left: "closing", right: 0 },
                { left: "open", right: 2 },
                { left: "closed", right: 2 },
                { left: "stopped", right: 2 },
            ]);
            expect(char(p, "WindowCovering", "HoldPosition").inOutParameters).to.equal(
                "shelly.0.shellyplus2pm#C8F09E8A1B2C#1.Cover0.Stop",
            );
            const temp = ps.find(x => x.detectedTypes.includes("temperature"));
            expect(temp!.notes).to.include("internal-sensor");
            expect(temp!.defaultChecked).to.equal(false);
        });
        it("Plus 1: Relay0.Switch becomes a Switch (category 8); Outlet / Lightbulb change service and category", () => {
            const ps = fixtureProposals("shelly-plus1-relay");
            const p = main(ps);
            expect(p.services[0].type).to.equal("Switch");
            expect(p.category).to.equal(8);
            expect(char(p, "Switch", "On").inOutParameters).to.equal(
                "shelly.0.shellyplus1#441793A1B2C3#1.Relay0.Switch",
            );
            const outlet = setSocketKind(p, "Outlet");
            expect([outlet.services[0].type, outlet.category]).to.deep.equal(["Outlet", 7]);
            const bulb = setSocketKind(outlet, "Lightbulb");
            expect([bulb.services[0].type, bulb.category]).to.deep.equal(["Lightbulb", 5]);
            expect(p.services[0].type).to.equal("Switch"); // input not mutated
        });
    });

    it("proposal snapshots equal the committed files (UPDATE_DETECT=1 regenerates them)", () => {
        for (const name of OBJECT_FIXTURES) {
            const file = path.join(repoRoot, "test", "fixtures", "objects", `${name}.proposals.snap.json`);
            const actual = JSON.parse(JSON.stringify(fixtureProposals(name)));
            if (process.env.UPDATE_DETECT === "1") {
                fs.writeFileSync(file, `${JSON.stringify(actual, null, 2)}\n`, "utf8");
            } else {
                expect(actual, name).to.deep.equal(JSON.parse(fs.readFileSync(file, "utf8")));
            }
        }
    });
});

describe("autoconfig: rule regressions", () => {
    it("2/5. lock: LockCurrentState / LockTargetState with true = unlocked", () => {
        const objects = objectsOf(state("x.0.dev.ch.SET"), state("x.0.dev.ch.ACTUAL", { write: false }));
        const p = propose([control("lock", { SET: "x.0.dev.ch.SET", ACTUAL: "x.0.dev.ch.ACTUAL" })], objects)[0];
        expect(p.status).to.equal("ok");
        const names = p.services[0].characteristics.map(c => c.name);
        expect(names).to.deep.equal(["LockCurrentState", "LockTargetState"]);
        for (const c of p.services[0].characteristics) {
            expect(c.conversionFunction).to.equal("map");
            expect(c.conversionParameters).to.deep.equal({
                mappings: [
                    { left: true, right: 0 },
                    { left: false, right: 1 },
                ],
            });
        }
    });

    it("3. a service that lacks a required characteristic is partial and cannot be applied silently", () => {
        // a thermostat control without any SET / ACTUAL cannot be completed: use a window covering without SET
        const objects = objectsOf(state("x.0.dev.ch.LEVEL", { type: "number", write: false }));
        const p = propose([control("blind", { ACTUAL: "x.0.dev.ch.LEVEL" })], objects)[0];
        expect(p.status).to.equal("partial");
        expect(p.missing.map(m => m.characteristic)).to.deep.equal(["TargetPosition"]);
        expect(isComplete(p)).to.equal(false);
        expect(p.defaultChecked).to.equal(false);
        // manual pick completes it
        const picked = pickState(p, 0, "TargetPosition", "x.0.dev.ch.LEVEL");
        expect(picked.missing).to.deep.equal([]);
        expect(isComplete(picked)).to.equal(true);
        expect(p.missing).to.have.length(1); // input not mutated
        // or the service is removed
        const removed = removeService(p, 0);
        expect(removed.status).to.equal("unsupported");
    });

    it("3. a generic thermostat emits all five required characteristics", () => {
        const objects = objectsOf(
            state("x.0.dev.ch.SET", { type: "number", min: 5, max: 30, step: 0.5 }),
            state("x.0.dev.ch.ACTUAL", { type: "number", write: false }),
        );
        const p = propose([control("thermostat", { SET: "x.0.dev.ch.SET", ACTUAL: "x.0.dev.ch.ACTUAL" })], objects)[0];
        expect(p.status).to.equal("ok");
        expect(p.services[0].characteristics.map(c => c.name).sort()).to.deep.equal([
            "CurrentHeatingCoolingState",
            "CurrentTemperature",
            "TargetHeatingCoolingState",
            "TargetTemperature",
            "TemperatureDisplayUnits",
        ]);
        expect(char(p, "Thermostat", "TargetTemperature").properties).to.deep.equal({
            minValue: 5,
            maxValue: 30,
            minStep: 0.5,
        });
    });

    it("6. sensors get StatusLowBattery / StatusFault add-ons", () => {
        const objects = objectsOf(
            state("x.0.dev.ch.ACT", { write: false }),
            state("x.0.dev.0.LOWBAT", { write: false }),
            state("x.0.dev.0.UNREACH", { write: false }),
        );
        const p = propose(
            [control("motion", { ACTUAL: "x.0.dev.ch.ACT", LOWBAT: "x.0.dev.0.LOWBAT", UNREACH: "x.0.dev.0.UNREACH" })],
            objects,
        )[0];
        const names = p.services[0].characteristics.map(c => c.name);
        expect(names).to.deep.equal(["MotionDetected", "StatusLowBattery", "StatusFault"]);
        expect(char(p, "MotionSensor", "StatusFault").conversionParameters.mappings).to.deep.equal([
            { left: true, right: 1 },
            { left: false, right: 0 },
        ]);
    });

    it("6. unsupported types are reported", () => {
        const objects = objectsOf(state("x.0.dev.ch.POWER"));
        const p = propose([control("vacuumCleaner", { POWER: "x.0.dev.ch.POWER" })], objects);
        expect(p).to.have.length(1);
        expect(p[0]).to.include({ status: "unsupported", defaultChecked: false });
        expect(p[0].notes).to.deep.equal(["unsupported-type:vacuumCleaner"]);
    });
});

describe("autoconfig: shared rules", () => {
    it("alarm sensors: true is an alarm", () => {
        const objects = objectsOf(state("x.0.dev.ch.A", { write: false }));
        for (const [type, service, name] of [
            ["fireAlarm", "SmokeSensor", "SmokeDetected"],
            ["coAlarm", "CarbonMonoxideSensor", "CarbonMonoxideDetected"],
            ["floodAlarm", "LeakSensor", "LeakDetected"],
        ]) {
            const p = propose([control(type, { ACTUAL: "x.0.dev.ch.A" })], objects)[0];
            expect(char(p, service, name).conversionParameters.mappings).to.deep.equal([
                { left: true, right: 1 },
                { left: false, right: 0 },
            ]);
        }
    });
    it("contact family value maps", () => {
        const objects = objectsOf(
            state("x.0.dev.ch.A", { write: false }),
            state("x.0.dev.ch.T", { type: "number", write: false }),
        );
        const map = (type: string, id: string) =>
            char(propose([control(type, { ACTUAL: id })], objects)[0], "ContactSensor", "ContactSensorState")
                .conversionParameters.mappings;
        expect(map("door", "x.0.dev.ch.A")).to.deep.equal([
            { left: true, right: 1 },
            { left: false, right: 0 },
        ]);
        expect(map("window", "x.0.dev.ch.A")).to.deep.equal([
            { left: true, right: 1 },
            { left: false, right: 0 },
        ]);
        expect(map("contact", "x.0.dev.ch.A")).to.deep.equal([
            { left: true, right: 0 },
            { left: false, right: 1 },
        ]);
        expect(map("windowTilt", "x.0.dev.ch.T")).to.deep.equal([
            { left: 0, right: 0 },
            { left: 1, right: 1 },
            { left: 2, right: 1 },
        ]);
    });

    it("temperature with SECOND adds a HumiditySensor; services of one device are merged", () => {
        const objects = objectsOf(
            state("x.0.dev.ch.T", { type: "number", write: false }),
            state("x.0.dev.ch.H", { type: "number", write: false }),
        );
        const ps = propose([control("temperature", { ACTUAL: "x.0.dev.ch.T", SECOND: "x.0.dev.ch.H" })], objects);
        expect(ps).to.have.length(1);
        expect(ps[0].services.map(s => s.type)).to.deep.equal(["TemperatureSensor", "HumiditySensor"]);
    });

    it("dimmer without ON uses the Homematic dimmer functions; 0..255 uses level255; other ranges scaleInt", () => {
        const objects = objectsOf(
            state("x.0.dev.ch.L", { type: "number", min: 0, max: 255 }),
            state("x.0.dev.ch.M", { type: "number", min: 0, max: 254 }),
        );
        const a = propose([control("dimmer", { SET: "x.0.dev.ch.L" })], objects)[0];
        expect(char(a, "Lightbulb", "On")).to.deep.include({
            inOutFunction: "ioBroker.homematic.Dimmer.On",
            inOutParameters: { levelState: "x.0.dev.ch.L", restoreToPreviousLevel: true, defaultSwitchOnLevel: 255 },
        });
        expect(char(a, "Lightbulb", "Brightness").conversionFunction).to.equal("level255");
        const b = propose([control("dimmer", { SET: "x.0.dev.ch.M" })], objects)[0];
        expect(char(b, "Lightbulb", "Brightness").conversionParameters).to.deep.equal({
            "homekit.min": 0,
            "homekit.max": 100,
            "iobroker.min": 0,
            "iobroker.max": 254,
        });
    });

    it("socket: MultiState when ACTUAL differs from SET; Outlet adds OutletInUse from the same channel only", () => {
        const objects = objectsOf(
            state("x.0.dev.ch.SET"),
            state("x.0.dev.ch.ACT", { write: false }),
            state("x.0.dev.ch.P", { type: "number", write: false }),
            state("x.0.dev.other.P", { type: "number", write: false }),
        );
        const states = { SET: "x.0.dev.ch.SET", ACTUAL: "x.0.dev.ch.ACT", ELECTRIC_POWER: "x.0.dev.ch.P" };
        const sw = propose([control("socket", states)], objects)[0];
        expect(char(sw, "Switch", "On")).to.deep.include({
            inOutFunction: "ioBroker.MultiState",
            inOutParameters: [{ readState: "x.0.dev.ch.ACT", writeState: "x.0.dev.ch.SET" }],
        });
        expect(sw.services[0].characteristics.map(c => c.name)).to.deep.equal(["On"]);
        const outlet = propose([control("socket", states)], objects, { socketKind: "Outlet" })[0];
        expect(outlet.services[0].characteristics.map(c => c.name)).to.deep.equal(["On", "OutletInUse"]);
        expect(setSocketKind(sw, "Outlet").services[0].characteristics.map(c => c.name)).to.deep.equal([
            "On",
            "OutletInUse",
        ]);
        const foreign = propose([control("socket", { ...states, ELECTRIC_POWER: "x.0.dev.other.P" })], objects, {
            socketKind: "Outlet",
        })[0];
        expect(foreign.services[0].characteristics.map(c => c.name)).to.deep.equal(["On"]);
    });

    it("ct: ColorTemperature mired script; hue: Hue 0..65535 uses the hue conversion", () => {
        const objects = objectsOf(
            state("x.0.dev.ch.ON"),
            state("x.0.dev.ch.K", { type: "number", min: 2000, max: 6500 }),
            state("x.0.dev.ch.H", { type: "number", min: 0, max: 65535 }),
            state("x.0.dev.ch.S", { type: "number", min: 0, max: 254 }),
        );
        const ct = propose([control("ct", { ON: "x.0.dev.ch.ON", TEMPERATURE: "x.0.dev.ch.K" })], objects)[0];
        const c = char(ct, "Lightbulb", "ColorTemperature");
        expect(c.conversionFunction).to.equal("script");
        expect(c.properties).to.deep.equal({ minValue: 140, maxValue: 500 });
        const hue = propose(
            [control("hue", { ON: "x.0.dev.ch.ON", HUE: "x.0.dev.ch.H", SATURATION: "x.0.dev.ch.S" })],
            objects,
        )[0];
        expect(char(hue, "Lightbulb", "Hue").conversionFunction).to.equal("hue");
        expect(char(hue, "Lightbulb", "Saturation").conversionFunction).to.equal("scaleInt");
    });

    it("levels: a 0..1 range uses scaleFloat (scaleInt would round 50 % to 1)", () => {
        const objects = objectsOf(
            state("x.0.dev.ch.ON"),
            state("x.0.dev.ch.L", { type: "number", min: 0, max: 1 }),
            state("x.0.dev.ch.B", { type: "number", min: 0, max: 1 }),
        );
        const dim = propose([control("dimmer", { SET: "x.0.dev.ch.L", ON_SET: "x.0.dev.ch.ON" })], objects)[0];
        const b = char(dim, "Lightbulb", "Brightness");
        expect(b.conversionFunction).to.equal("scaleFloat");
        const conv = functionFactory.createConversionFunction(
            adapter as any,
            b.conversionFunction,
            b.conversionParameters,
        );
        expect(conv!.toIOBroker(50)).to.equal(0.5);
        expect(conv!.toHomeKit(0.37)).to.be.closeTo(37, 1e-9);
        const blind = propose([control("blind", { SET: "x.0.dev.ch.B" })], objects)[0];
        expect(char(blind, "WindowCovering", "TargetPosition").conversionFunction).to.equal("scaleFloat");
        expect(char(blind, "WindowCovering", "CurrentPosition").conversionFunction).to.equal("scaleFloat");
    });

    it("ct: a mired state is passed through with its range; a % state gets no ColorTemperature", () => {
        const objects = objectsOf(
            state("x.0.dev.ch.ON"),
            state("x.0.dev.ch.M", { type: "number", min: 153, max: 500, unit: "mired" }),
            state("x.0.dev.ch.N", { type: "number", min: 153, max: 454 }),
            state("x.0.dev.ch.P", { type: "number", min: 0, max: 100, unit: "%" }),
        );
        const ctOf = (id: string): IProposal =>
            propose([control("ct", { ON: "x.0.dev.ch.ON", TEMPERATURE: id })], objects)[0];
        expect(char(ctOf("x.0.dev.ch.M"), "Lightbulb", "ColorTemperature")).to.deep.include({
            conversionFunction: "passthrough",
            properties: { minValue: 153, maxValue: 500 },
        });
        expect(char(ctOf("x.0.dev.ch.N"), "Lightbulb", "ColorTemperature")).to.deep.include({
            conversionFunction: "passthrough",
            properties: { minValue: 153, maxValue: 454 },
        });
        const pct = ctOf("x.0.dev.ch.P");
        expect(char(pct, "Lightbulb", "ColorTemperature")).to.equal(undefined);
        expect(pct.notes).to.include("color-temperature-unit-unknown");
    });

    it("rooms: groupString comes from options.rooms (state, channel or device id)", () => {
        const objects = loadObjects("hmip-broll");
        const controls = detectAll(objects).flatMap(d => d.controls);
        expect(propose(controls, objects, { rooms: { "hm-rpc.0.00AAABBBA74CCC.4": "Schlafzimmer" } })[0].room).to.equal(
            "Schlafzimmer",
        );
        expect(propose(controls, objects, { rooms: { "hm-rpc.0.00AAABBBA74CCC": "Bad" } })[0].room).to.equal("Bad");
        expect(propose(controls, objects)[0].room).to.equal("");
    });
});

// one synthetic control per rule (and the special branches), so rules without a fixture are checked as well
function syntheticProposals(): IProposal[] {
    const n = (id: string, common: Record<string, unknown> = {}): [string, any] =>
        state(id, { type: "number", write: false, ...common });
    const objects = objectsOf(
        state("x.0.dev.ch.ON"),
        state("x.0.dev.ch.SET"),
        state("x.0.dev.ch.ACT", { write: false }),
        state("x.0.dev.ch.STOP", { read: false }),
        n("x.0.dev.ch.L01", { write: true, min: 0, max: 1 }),
        n("x.0.dev.ch.L255", { write: true, min: 0, max: 255 }),
        n("x.0.dev.ch.MIRED", { write: true, min: 153, max: 500, unit: "mired" }),
        n("x.0.dev.ch.KELVIN", { write: true, min: 2000, max: 6500, unit: "K" }),
        n("x.0.dev.ch.HUE", { write: true, min: 0, max: 65535 }),
        n("x.0.dev.ch.SP", { write: true, min: 5, max: 30, step: 0.5 }),
        n("x.0.dev.ch.DIR"),
        n("x.0.dev.ch.NUM"),
        n("x.0.dev.ch.P"),
        state("x.0.dev.ch.B", { write: false }),
    );
    const controls: IDetectedControl[] = [
        control("socket", { SET: "x.0.dev.ch.SET", ACTUAL: "x.0.dev.ch.ACT", ELECTRIC_POWER: "x.0.dev.ch.P" }),
        control("light", { SET: "x.0.dev.ch.SET" }),
        control("dimmer", { SET: "x.0.dev.ch.L01", ON_SET: "x.0.dev.ch.ON" }),
        control("dimmer", { SET: "x.0.dev.ch.L255" }),
        control("ct", { ON: "x.0.dev.ch.ON", TEMPERATURE: "x.0.dev.ch.MIRED", BRIGHTNESS: "x.0.dev.ch.L01" }),
        control("ct", { ON: "x.0.dev.ch.ON", TEMPERATURE: "x.0.dev.ch.KELVIN" }),
        control("hue", { ON: "x.0.dev.ch.ON", HUE: "x.0.dev.ch.HUE", SATURATION: "x.0.dev.ch.L255" }),
        control("blind", { SET: "x.0.dev.ch.L01", DIRECTION_ENUM: "x.0.dev.ch.DIR", STOP: "x.0.dev.ch.STOP" }),
        control("thermostat", { SET: "x.0.dev.ch.SP", ACTUAL: "x.0.dev.ch.NUM", VALVE: "x.0.dev.ch.P" }),
        control("temperature", { ACTUAL: "x.0.dev.ch.NUM", SECOND: "x.0.dev.ch.P", LOWBAT: "x.0.dev.ch.B" }),
        control("humidity", { ACTUAL: "x.0.dev.ch.NUM" }),
        control("illuminance", { ACTUAL: "x.0.dev.ch.NUM" }),
        control("windowTilt", { ACTUAL: "x.0.dev.ch.NUM" }),
        control("lock", { SET: "x.0.dev.ch.SET", ACTUAL: "x.0.dev.ch.ACT" }),
        ...["motion", "door", "window", "contact", "fireAlarm", "coAlarm", "floodAlarm"].map(t =>
            control(t, { ACTUAL: "x.0.dev.ch.B", UNREACH: "x.0.dev.ch.B" }),
        ),
    ];
    // one proposal per control (propose merges controls of one device by service)
    return controls.flatMap(c => propose([c], objects, { socketKind: "Outlet" }));
}

describe("autoconfig: emitted names exist in the backend", () => {
    const all: IProposal[] = [
        ...OBJECT_FIXTURES.flatMap(n => fixtureProposals(n, { socketKind: "Outlet" })),
        ...syntheticProposals(),
    ];

    it("the synthetic set covers every rule", () => {
        expect(uniqTypes(all)).to.include.members(Object.keys(RULES));
    });

    it("every characteristic is created by the factories and accepts its properties in HAP", () => {
        for (const p of all) {
            for (const s of p.services) {
                const hap = new (Service as any)[s.type]("probe", s.subType || undefined);
                for (const c of s.characteristics) {
                    const tag = `${p.key} ${s.type}.${c.name}`;
                    expect(inOutFactory[c.inOutFunction](adapter as any, c.inOutParameters), tag).to.not.equal(
                        undefined,
                    );
                    const hc = hap.getCharacteristic((Characteristic as any)[c.name]);
                    expect(hc, tag).to.not.equal(undefined);
                    if (c.properties) {
                        expect(() => hc.setProps(c.properties), tag).to.not.throw();
                    }
                }
            }
        }
    });

    it("every inOutFunction and conversionFunction is registered in register.ts", () => {
        const chars = all.flatMap(p => p.services.flatMap(s => s.characteristics));
        expect(chars.length).to.be.greaterThan(20);
        for (const c of chars) {
            expect(Object.keys(conversionFactory), c.name).to.include(c.conversionFunction);
            expect(
                functionFactory.createConversionFunction(adapter as any, c.conversionFunction, c.conversionParameters),
                `${c.name} ${c.conversionFunction}`,
            ).to.not.equal(undefined);
        }
    });

    it("every service type and characteristic exists in HAP (required ones are all emitted)", () => {
        const clean = (s: string): string => s.replace(/\s+/g, "");
        for (const p of all) {
            for (const s of p.services) {
                const hap = new (Service as any)[s.type]("probe");
                const required = hap.characteristics.map((c: any) => clean(c.displayName));
                const allowed = [...required, ...hap.optionalCharacteristics.map((c: any) => clean(c.displayName))];
                for (const c of s.characteristics) {
                    expect(allowed, `${s.type}.${c.name}`).to.include(c.name);
                }
                const have = s.characteristics.map(c => c.name);
                for (const r of required.filter((n: string) => n !== "Name")) {
                    expect(have, `${s.type} requires ${r}`).to.include(r);
                }
            }
        }
    });
});

describe("autoconfig: availability state of a new device", () => {
    const created = (ps: IProposal[]): any => {
        const result = applyProposals({ bridge: { ident: "Yahka-0", devices: [] } } as any, [main(ps)], {
            random: length => new Uint8Array(length).fill(1),
        });
        return result.ok === true ? result.added[0] : result;
    };
    const proposalsOf = (name: string): IProposal[] => {
        const objects = loadObjects(name);
        const controls = detectAll(objects).flatMap(d => d.controls);
        return propose(controls, objects);
    };

    // battery-powered devices sleep and get no availability state
    const BATTERY_FIXTURES = ["hm-cc-rt-dn", "hmip-etrv-2-i9f"];
    for (const name of OBJECT_FIXTURES) {
        const isHomematic = name.startsWith("hm");
        if (BATTERY_FIXTURES.includes(name)) {
            it(`${name}: nothing for a battery-powered device`, () => {
                const device = created(proposalsOf(name));
                expect(device.availableState).to.equal("");
                expect(device).not.to.have.property("availableStateConversionFunction");
            });
            continue;
        }
        it(`${name}: ${isHomematic ? "UNREACH, inverted" : "the online state as it is"}`, () => {
            const device = created(proposalsOf(name));
            expect(device.availableState).to.match(
                isHomematic ? /^hm-rpc\.0\.[^.]+\.0\.UNREACH$/ : /^shelly\.0\.[^.]+\.online$/,
            );
            expect(device.availableStateConversionFunction).to.equal(isHomematic ? "invert" : undefined);
            expect("availableStateConversionFunction" in device).to.equal(isHomematic);
            expect(device).not.to.have.property("availableStateConversionParameters");
        });
    }

    describe('any adapter: a state with a "reachable" role', () => {
        const light = control("light", { SET: "x.0.dev.ch.ON" });
        const availabilityWith = (...entries: Array<[string, any]>): unknown =>
            propose([light], objectsOf(state("x.0.dev.ch.ON"), ...entries))[0].availability;
        const reachable = (id: string): [string, any] => state(id, { role: "indicator.reachable", write: false });

        it("is used without a conversion", () => {
            expect(availabilityWith(reachable("x.0.dev.connected"))).to.deep.equal({ state: "x.0.dev.connected" });
        });
        it("other roles and other devices are ignored", () => {
            expect(
                availabilityWith(
                    state("x.0.dev.unreach", { role: "indicator.maintenance.unreach" }),
                    state("x.0.dev.connected", { role: "indicator.connected" }),
                    reachable("x.0.other.reachable"),
                ),
            ).to.equal(undefined);
        });
        it("not without a device object: the parent may be a folder of unrelated things", () => {
            const objects = objectsOf(state("x.0.dev.ch.ON"), reachable("x.0.dev.reachable"));
            delete objects["x.0.dev"];
            expect(propose([light], objects)[0].availability).to.equal(undefined);
        });
    });
});

describe("autoconfig: no availability state for battery-powered devices", () => {
    const device = (id: string): [string, any] => [id, { _id: id, type: "device", common: { name: id } }];
    const role = (id: string, value: string): [string, any] => state(id, { role: value, write: false });
    const of = (deviceId: string, ...entries: Array<[string, any]>): unknown =>
        availabilityOf(deviceId, Object.fromEntries([device(deviceId), ...entries]));

    const homematic = "hm-rpc.0.dev1";
    const unreach = role(`${homematic}.0.UNREACH`, "indicator.unreach");
    const inverted = { state: `${homematic}.0.UNREACH`, conversion: "invert" };
    const shelly = "shelly.0.dev1";
    const online = role(`${shelly}.online`, "indicator.reachable");
    const generic = "x.0.dev1";
    const reachable = role(`${generic}.reachable`, "indicator.reachable");

    const cases: Array<[string, string, [string, any], unknown, Array<[string, any]>]> = [
        [
            "Homematic IP with LOW_BAT",
            homematic,
            unreach,
            inverted,
            [role(`${homematic}.0.LOW_BAT`, "indicator.lowbat")],
        ],
        ["Homematic with LOWBAT", homematic, unreach, inverted, [role(`${homematic}.0.LOWBAT`, "state")]],
        [
            "a Shelly with any DevicePower state",
            shelly,
            online,
            { state: `${shelly}.online` },
            [role(`${shelly}.DevicePower1.ExternalPower`, "indicator")],
        ],
        [
            "a state called battery with a plain role",
            generic,
            reachable,
            { state: `${generic}.reachable` },
            [role(`${generic}.battery`, "value")],
        ],
        ...[
            "value.battery",
            "indicator.lowbat",
            "indicator.maintenance.lowbat",
            "indicator.battery",
            "indicator.maintenance.battery",
        ].map((value): [string, string, [string, any], unknown, Array<[string, any]>] => [
            `any adapter with the role ${value}`,
            generic,
            reachable,
            { state: `${generic}.reachable` },
            [role(`${generic}.ch.x`, value)],
        ]),
    ];
    for (const [label, deviceId, source, expected, battery] of cases) {
        it(`${label}: nothing, though the same device without it gets one`, () => {
            expect(of(deviceId, source, ...battery)).to.equal(undefined);
            expect(of(deviceId, source)).to.deep.equal(expected);
        });
    }

    it("the battery state of another device does not count", () => {
        const other = `${homematic}0.0.LOW_BAT`;
        expect(of(homematic, unreach, role(other, "indicator.lowbat"))).to.deep.equal(inverted);
    });
    it("a voltage is no battery sign", () => {
        expect(
            of(
                homematic,
                unreach,
                role(`${homematic}.0.OPERATING_VOLTAGE`, "value.voltage"),
                role(`${homematic}.0.OPERATING_VOLTAGE_STATUS`, "value.voltage.status"),
            ),
        ).to.deep.equal(inverted);
    });
});

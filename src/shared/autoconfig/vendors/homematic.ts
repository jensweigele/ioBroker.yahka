// Homematic (hm-rpc) overrides for the detector-based rules: key states are picked by name, because several hm-rpc
// states share a role (MANU_MODE also has `level.temperature`) and CONTROL_MODE has the role `indicator`.
import type { IBuildContext, IVendorRules } from "../helpers";
import {
    bind,
    boundChar,
    constChar,
    findState,
    levelConversion,
    note,
    onlyAck,
    parentId,
    rangeProperties,
    siblingId,
    stateOf,
    upsert,
} from "../helpers";
import type { IBuildResult } from "../types";

const HM_PREFIX = "hm-rpc.";

function thermostat(ctx: IBuildContext, base: IBuildResult): IBuildResult | undefined {
    const anchor = findState(ctx, ["SET", "ACTUAL", "MODE", "VALVE"], "read") ?? ctx.control.states.find(s => s.id);
    if (!anchor?.id) {
        return undefined;
    }
    const channel = parentId(anchor.id);
    // HmIP: SET_POINT_TEMPERATURE, classic: SET_TEMPERATURE. Never MANU_MODE.
    const hmipSetpoint = siblingId(ctx, channel, "SET_POINT_TEMPERATURE");
    const setpoint = hmipSetpoint ?? siblingId(ctx, channel, "SET_TEMPERATURE");
    if (!setpoint) {
        return undefined;
    }
    const chars = [...base.characteristics];
    const notes = base.notes.filter(n => n !== "mode-const");
    const props = rangeProperties(ctx.objects, setpoint);
    const target = boundChar("TargetTemperature", bind(setpoint, setpoint, { deferred: true })!);
    // Homematic setpoints move in 0.5 °C steps (HAP default minStep is 0.1)
    target.properties = { ...props, minStep: props?.minStep ?? 0.5 };
    upsert(chars, target);
    if (!chars.some(c => c.name === "CurrentTemperature")) {
        const actual = siblingId(ctx, channel, "ACTUAL_TEMPERATURE") ?? siblingId(ctx, channel, "TEMPERATURE");
        if (actual) {
            upsert(chars, boundChar("CurrentTemperature", onlyAck(actual)));
        }
    }
    const valve = siblingId(ctx, channel, "LEVEL") ?? siblingId(ctx, channel, "VALVE_STATE");
    if (valve) {
        upsert(
            chars,
            boundChar("CurrentHeatingCoolingState", onlyAck(valve), {
                conversionFunction: "HomematicValveLevelToHomekitHeatingCoolingState",
            }),
        );
    }
    const modeId = hmipSetpoint ? siblingId(ctx, channel, "SET_POINT_MODE") : siblingId(ctx, channel, "CONTROL_MODE");
    if (modeId) {
        // HmIP reads the mode from SET_POINT_MODE but sets it through CONTROL_MODE (AUTO=0, MANU=1), see aiohomematic,
        // model/custom/climate.py, CustomDpIpThermostat
        const controlId = hmipSetpoint ? siblingId(ctx, channel, "CONTROL_MODE") : undefined;
        const writeId = controlId && ctx.objects[controlId]?.common?.write !== false ? controlId : undefined;
        const writable = !!writeId || ctx.objects[modeId]?.common?.write !== false;
        const mode = boundChar(
            "TargetHeatingCoolingState",
            writeId ? bind(modeId, writeId)! : writable ? stateOf(modeId) : onlyAck(modeId),
            { conversionFunction: "HomematicControlModeToHomekitHeatingCoolingState" },
        );
        note(ctx, "lossy-mode");
        notes.push("lossy-mode");
        // HEAT (MANU) and AUTO; Off and Cool are not offered, Party and Boost are shown as Heat
        mode.properties = { validValues: [1, 3] };
        if (!writable) {
            // classic CONTROL_MODE is read-only on HM-CC-RT-DN: the current mode is shown (OnlyACK). A mode change in
            // HomeKit is still written (ack=false): js-controller warns about the read-only state, the CCU rejects it and
            // the device keeps its mode; HomeKit shows the device's mode again with the next acknowledged update.
            // Not `validValues: [current]`: that would freeze the shown mode.
            notes.push("mode-not-switchable");
        }
        upsert(chars, mode);
    } else {
        const mode = constChar("TargetHeatingCoolingState", 3);
        mode.properties = { validValues: [3] };
        upsert(chars, mode);
        notes.push("mode-const");
    }
    return { ...base, characteristics: chars, notes: [...new Set(notes)] };
}

function blind(ctx: IBuildContext, base: IBuildResult): IBuildResult | undefined {
    const set = findState(ctx, ["SET"], "write");
    if (!set?.id) {
        return undefined;
    }
    const channel = parentId(set.id);
    const process = siblingId(ctx, channel, "PROCESS");
    if (!process && !siblingId(ctx, channel, "WORKING")) {
        return undefined;
    }
    const chars = [...base.characteristics];
    // HmIP has no WORKING: PROCESS is passed explicitly. Classic: the implicit sibling WORKING is used
    const target = {
        inOutFunction: "ioBroker.homematic.WindowCovering.TargetPosition",
        inOutParameters: process ? [set.id, process] : [set.id],
    };
    upsert(chars, boundChar("TargetPosition", target, levelConversion(ctx.objects, set.id)));
    const direction = siblingId(ctx, channel, process ? "ACTIVITY_STATE" : "DIRECTION");
    if (direction) {
        upsert(
            chars,
            boundChar("PositionState", stateOf(direction), {
                conversionFunction: "HomematicDirectionToHomekitPositionState",
            }),
        );
    }
    const stop = siblingId(ctx, channel, "STOP");
    if (stop && !chars.some(c => c.name === "HoldPosition")) {
        upsert(chars, boundChar("HoldPosition", stateOf(stop)));
    }
    return { ...base, characteristics: chars };
}

export const homematic: IVendorRules = {
    name: "homematic",
    matches: ids => ids.length > 0 && ids.every(id => id.startsWith(HM_PREFIX)),
    override(type, ctx, base) {
        if (type === "thermostat") {
            return thermostat(ctx, base);
        }
        if (type === "blind") {
            return blind(ctx, base);
        }
        return undefined;
    },
};

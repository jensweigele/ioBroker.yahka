import { inOutFactory, conversionFactory } from "./factory";
import { createState, createStateDeferred, createStateOnlyAck } from "./io/state";
import { TIoBrokerInOutFunction_Const } from "./io/const";
import { TIoBrokerInOutFunction_HomematicWindowCovering_TargetPosition } from "./io/homematic-covering";
import { TIoBrokerConversion_Passthrough } from "./conversions/passthrough";
import {
    TIoBrokerConversion_HomematicControlMode_To_CoolingState,
    TIoBrokerConversion_HomematicDirection_To_PositionState,
    TIoBrokerConversion_HomematicValveLevel_To_HeatingCoolingState,
} from "./conversions/homematic";
import { TIoBrokerConversion_Scale, TIoBrokerConversion_Scale_Rounded } from "./conversions/scale";
import { TIoBrokerConversion_Inverse } from "./conversions/inverse";
import { TIoBrokerConversion_Script } from "./conversions/script";
import { TIoBrokerInOutFunction_MultiState } from "./io/multi-state";
import { TIoBrokerConversion_Map } from "./conversions/map";
import {
    TIoBrokerInOutFunction_Homematic_Dimmer_On,
    TIoBrokerInOutFunction_Homematic_Dimmer_Brightness,
} from "./io/homematic-dimmer";
import { TIoBrokerConversion_Round } from "./conversions/round";
import { TIoBrokerConversion_Invert } from "./conversions/invert";

inOutFactory["ioBroker.State"] = createState;
inOutFactory["ioBroker.MultiState"] = TIoBrokerInOutFunction_MultiState.create;
inOutFactory["ioBroker.State.Defered"] = createStateDeferred;
inOutFactory["ioBroker.State.OnlyACK"] = createStateOnlyAck;
inOutFactory.const = TIoBrokerInOutFunction_Const.create;
inOutFactory["ioBroker.homematic.WindowCovering.TargetPosition"] =
    TIoBrokerInOutFunction_HomematicWindowCovering_TargetPosition.create;
inOutFactory["ioBroker.homematic.Dimmer.On"] = TIoBrokerInOutFunction_Homematic_Dimmer_On.create;
inOutFactory["ioBroker.homematic.Dimmer.Brightness"] = TIoBrokerInOutFunction_Homematic_Dimmer_Brightness.create;

conversionFactory.passthrough = (adapter, _param) => new TIoBrokerConversion_Passthrough(adapter);
conversionFactory.HomematicDirectionToHomekitPositionState = (adapter, _param) =>
    new TIoBrokerConversion_HomematicDirection_To_PositionState(adapter);
// the first name is the historical misspelling and must stay registered forever (configs written by 1.1.6)
conversionFactory.HomematicControlModeToHomekitHeathingCoolingState = (adapter, _param) =>
    new TIoBrokerConversion_HomematicControlMode_To_CoolingState(adapter);
conversionFactory.HomematicControlModeToHomekitHeatingCoolingState = (adapter, _param) =>
    new TIoBrokerConversion_HomematicControlMode_To_CoolingState(adapter);
conversionFactory.HomematicValveLevelToHomekitHeatingCoolingState = (adapter, _param) =>
    new TIoBrokerConversion_HomematicValveLevel_To_HeatingCoolingState(adapter);
conversionFactory.level255 = (adapter, _param) =>
    new TIoBrokerConversion_Scale(
        adapter,
        {
            "homekit.min": 0,
            "homekit.max": 100,
            "iobroker.min": 0,
            "iobroker.max": 255,
        },
        "level255",
    );
conversionFactory.scaleInt = (adapter, param) => new TIoBrokerConversion_Scale_Rounded(adapter, param, "scaleInt");
conversionFactory.scaleFloat = (adapter, param) => new TIoBrokerConversion_Scale(adapter, param, "scaleFloat");
conversionFactory.hue = (adapter, _param) =>
    new TIoBrokerConversion_Scale(
        adapter,
        {
            "homekit.min": 0,
            "homekit.max": 360,
            "iobroker.min": 0,
            "iobroker.max": 65535,
        },
        "hue",
    );
conversionFactory.inverse = TIoBrokerConversion_Inverse.create;
conversionFactory.script = (adapter, param) => new TIoBrokerConversion_Script(adapter, param);

conversionFactory.map = TIoBrokerConversion_Map.create;
conversionFactory.round = (adapter, _param) => new TIoBrokerConversion_Round(adapter);
conversionFactory.invert = (adapter, _param) => new TIoBrokerConversion_Invert(adapter);

/** True when the value never changes: `const`, or an unknown function, which is treated like it. */
export function isConstantInOutFunction(name: string): boolean {
    return name === "const" || !Object.prototype.hasOwnProperty.call(inOutFactory, name);
}

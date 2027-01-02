import type { IConversionFunction } from "./base";
import { TIOBrokerConversionBase } from "./base";
import { Characteristic } from "@homebridge/hap-nodejs";

/** The HomeKit position states, in the order of the Homematic direction values. */
const POSITION_STATES = [
    Characteristic.PositionState.STOPPED,
    Characteristic.PositionState.INCREASING,
    Characteristic.PositionState.DECREASING,
];

/** Tells HomeKit whether a Homematic blind is opening, closing or standing still. */
export class TIoBrokerConversion_HomematicDirection_To_PositionState
    extends TIOBrokerConversionBase
    implements IConversionFunction
{
    toHomeKit(value: any): number {
        const result = POSITION_STATES[TIOBrokerConversionBase.castToNumber(value)] ?? POSITION_STATES[0];
        this.adapter.log.debug(
            `HomematicDirectionToHomekitPositionState.toHomeKit, from ${JSON.stringify(value)}[${typeof value}] to ${JSON.stringify(result)}`,
        );
        return result;
    }

    toIOBroker(value: any): number {
        const result = Math.max(0, POSITION_STATES.indexOf(TIOBrokerConversionBase.castToNumber(value)));
        this.adapter.log.debug(
            `HomematicDirectionToHomekitPositionState.toIOBroker, from ${JSON.stringify(value)}[${typeof value}] to ${JSON.stringify(result)}`,
        );
        return result;
    }
}

/**
 * Translates the mode of a Homematic thermostat to the heating mode of HomeKit and back. Only Heat is written as
 * manual; everything else, even Off, is written as automatic.
 */
export class TIoBrokerConversion_HomematicControlMode_To_CoolingState
    extends TIOBrokerConversionBase
    implements IConversionFunction
{
    toHomeKit(value: any): number | undefined {
        if (value === undefined) {
            // not read yet: unknown is not Off, HomeKit keeps its last value
            return undefined;
        }
        const { AUTO, HEAT, OFF } = Characteristic.TargetHeatingCoolingState;
        const result = [AUTO, HEAT, HEAT, HEAT][TIOBrokerConversionBase.castToNumber(value)] ?? OFF;
        this.adapter.log.debug(
            `HomematicDirectionToHomekitHeatingCoolingState.toHomeKit, from ${JSON.stringify(value)}[${typeof value}] to ${JSON.stringify(result)}`,
        );
        return result;
    }

    toIOBroker(value: any): number {
        const isHeat = TIOBrokerConversionBase.castToNumber(value) === Characteristic.TargetHeatingCoolingState.HEAT;
        const result = isHeat ? 1 : 0;
        this.adapter.log.debug(
            `HomematicDirectionToHomekitHeatingCoolingState.toIOBroker, from ${JSON.stringify(value)}[${typeof value}] to ${JSON.stringify(result)}`,
        );
        return result;
    }
}

/** Shows a Homematic thermostat as heating while its valve is open (any value above 0), otherwise as off. */
export class TIoBrokerConversion_HomematicValveLevel_To_HeatingCoolingState
    extends TIOBrokerConversionBase
    implements IConversionFunction
{
    /** Heating (1) while the valve is open, otherwise off (0). */
    toHomeKit(value: unknown): number {
        return (value as number) > 0
            ? Characteristic.CurrentHeatingCoolingState.HEAT
            : Characteristic.CurrentHeatingCoolingState.OFF;
    }

    /** HomeKit never writes this value. */
    toIOBroker(value: unknown): unknown {
        return value;
    }
}

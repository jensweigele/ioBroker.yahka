import { Formats } from "@homebridge/hap-nodejs";
import type { IHomeKitBridgeBinding } from "../../lib/interfaces";
import { logFirst } from "../../lib/log-first";
import { describeInvalid, refusePromise } from "../hap-values";
import type { ICharacteristicContext } from "./context";

/** Marks a read that failed because the conversion threw. */
export const CONVERSION_FAILED = Symbol("conversion failed");

type TReadCallback = (error: any, ioValue: any, hkValue: string | number | null | undefined) => void;

/** Gets values from ioBroker and converts them for HomeKit. */
export interface IHomeKitReader {
    /** Converts a value; null when the conversion threw. */
    convert(
        conversion: IHomeKitBridgeBinding["conversion"],
        ioValue: unknown,
        asNumber: boolean,
    ): { hkValue: any } | null;

    /** Reads the state of the binding and converts it. */
    read(binding: IHomeKitBridgeBinding | null | undefined, callback: TReadCallback): void;
}

/**
 * Converts values for HomeKit without letting an error in a user script stop the adapter. Every value has to go through
 * here.
 */
export function createHomeKitReader(
    { logger, hapCharacteristic, config, deviceName, logName }: ICharacteristicContext,
    keepsValue: boolean,
): IHomeKitReader {
    const logFailure = logFirst(logger, "error");
    const convert: IHomeKitReader["convert"] = (conversion, ioValue, asNumber) => {
        try {
            let hkValue: any = conversion.toHomeKit(ioValue);
            refusePromise(hkValue);
            JSON.stringify(hkValue); // the value is logged later; a BigInt or a circular object would throw there
            // scripts and maps that only know the "on" case rely on this; keeping the last value would leave it on forever
            // (a state without a value does keep it)
            if (
                hkValue === undefined &&
                ioValue !== undefined &&
                ioValue !== null &&
                hapCharacteristic.props.format === Formats.BOOL
            ) {
                hkValue = false;
            }
            // check if the value can be converted to a number
            if (asNumber && hkValue !== undefined && hkValue !== "") {
                const numValue = Number(hkValue);
                if (!isNaN(numValue)) {
                    hkValue = numValue;
                }
            }
            return { hkValue };
        } catch (e) {
            const text = `[${deviceName}] ${logName} the conversion "${config.conversionFunction || "passthrough"}" failed for the value ${describeInvalid(ioValue)}: ${e instanceof Error ? e.message : String(e)}. Please check the conversion and the state it reads; ${keepsValue ? "HomeKit keeps the last value" : "HomeKit gets an error for this characteristic"} while it fails.`;
            logFailure(text);
            return null;
        }
    };
    const read: IHomeKitReader["read"] = (binding, callback) => {
        if (!binding) {
            callback("no binding", null, null);
            return;
        }

        binding.inOut.fromIOBroker((ioBrokerError, ioValue) => {
            const converted = convert(binding.conversion, ioValue, true);
            if (!converted) {
                callback(CONVERSION_FAILED, ioValue, undefined);
                return;
            }
            callback(ioBrokerError, ioValue, converted.hkValue);
        });
    };
    return { convert, read };
}

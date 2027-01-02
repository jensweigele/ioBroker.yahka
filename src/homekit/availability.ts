import { HAPStatus, HapStatusError } from "@homebridge/hap-nodejs";
import { conversionFactory } from "../functions/factory";
import type { IHomeKitBridgeBinding, IHomeKitBridgeBindingFactory, ILogger } from "../lib/interfaces";
import { logFirst } from "../lib/log-first";
import type { Configuration } from "../shared/config/types";
import { describeInvalid, refusePromise } from "./hap-values";

/** The user's conversion for the availability state. */
export interface IAvailabilityConversion {
    function?: string;
    parameters?: unknown;
}

/** Reads the availability state and tells whether the device is available. */
export type TAvailabilityCheck = (callback: (available: boolean) => void) => void;

/** The availability of one device. */
export interface IAvailabilityWatch {
    /** null when the device is always available */
    check: TAvailabilityCheck | null;

    /** filled by the bound characteristics; run when the device is available again */
    refreshers: Array<() => void>;
}

// texts that mean false: results of a conversion, and the input of invert (not the plain state value)
const FALSE_TEXTS = ["false", "0", ""];

/** Watches whether a device can be reached. When it comes back, HomeKit gets its current values again. */
export function watchAvailability(
    factory: IHomeKitBridgeBindingFactory,
    logger: ILogger,
    logName: string,
    stateId: string | undefined,
    conversion: IAvailabilityConversion | undefined,
): IAvailabilityWatch {
    const refreshers: Array<() => void> = [];
    let lastAvailable: boolean | undefined;
    const onAvailabilityChange = (available: boolean): void => {
        const wasAvailable = lastAvailable;
        lastAvailable = available;
        if (wasAvailable !== false || !lastAvailable) {
            return;
        }
        logger.debug(
            `[${logName}] ${stateId} is available again - refreshing ${refreshers.length} characteristic(s) from ioBroker`,
        );
        for (const refresh of refreshers) {
            try {
                refresh();
            } catch (e) {
                logger.error(`[${logName}] refresh after availability recovery failed: ${String(e)}`);
            }
        }
    };

    const check =
        stateId !== undefined && stateId !== null && stateId.trim() !== ""
            ? createAvailabilityCheck(factory, logger, logName, stateId, conversion, onAvailabilityChange)
            : null;

    // a missing availability state never notifies: until the first value is known it counts as it reads now (without
    // a conversion: unavailable), so that its recovery refreshes the device
    check?.(available => {
        if (lastAvailable === undefined) {
            lastAvailable = available;
        }
    });
    return { check, refreshers };
}

/** Lets HomeKit show "No Response" instead of an old value while a device cannot be reached. */
export function availabilityGate(check: TAvailabilityCheck | null): () => Promise<void> {
    return () => {
        if (!check) {
            return Promise.resolve();
        }
        return new Promise<void>((resolve, reject) => {
            check(available => {
                if (!available) {
                    reject(new HapStatusError(HAPStatus.SERVICE_COMMUNICATION_FAILURE));
                    return;
                }
                resolve();
            });
        });
    };
}

/**
 * Decides whether a device can be reached. If the conversion does not work, the device counts as reachable, so that a
 * wrong setting never takes it offline. Returns null when there is nothing to check.
 */
function createAvailabilityCheck(
    factory: IHomeKitBridgeBindingFactory,
    logger: ILogger,
    deviceName: string,
    stateId: string,
    conversion: IAvailabilityConversion | undefined,
    onChange: (available: boolean) => void,
): TAvailabilityCheck | null {
    const functionName = conversion?.function;
    const converted = typeof functionName === "string" && functionName !== "";
    const warn = logFirst(logger, "warn");
    const assumeAvailable = (reason: string): true => {
        const text = `[${deviceName}] the conversion "${functionName}" of the availability state ${stateId} ${reason}; the device counts as available`;
        warn(text);
        return true;
    };

    // the factory would fall back to passthrough, which can take a healthy device offline
    if (converted && !Object.prototype.hasOwnProperty.call(conversionFactory, functionName)) {
        assumeAvailable("is unknown");
        return null;
    }

    let binding: IHomeKitBridgeBinding | null | undefined;
    const isAvailable = (value: unknown): boolean => {
        if (!converted) {
            return !!value;
        }
        let result: unknown;
        // invert negates a raw text as it is, so "false" and "0" would keep the device offline forever
        const input =
            functionName === "invert" && typeof value === "string" && FALSE_TEXTS.includes(value) ? false : value;
        try {
            // a missing binding throws here and counts as a failed conversion
            result = (binding as IHomeKitBridgeBinding).conversion.toHomeKit(input);
            refusePromise(result);
        } catch (e) {
            return assumeAvailable(`failed (${e instanceof Error ? e.message : String(e)})`);
        }
        if (result === undefined || result === null || Number.isNaN(result)) {
            return assumeAvailable(`returned ${describeInvalid(result)} for the value ${describeInvalid(value)}`);
        }
        return typeof result === "string" ? !FALSE_TEXTS.includes(result) : !!result;
    };

    const config = availabilityBindingConfig(stateId, converted ? conversion : undefined);
    const notify = (value: unknown): void => onChange(isAvailable(value));
    try {
        binding = factory.CreateBinding(config, notify);
    } catch (e) {
        if (!converted) {
            throw e;
        }
        // e.g. a script with a syntax error
        assumeAvailable(
            `could not be created (${e instanceof Error ? e.message : String(e)}), please check the conversion and its parameters`,
        );
        return null;
    }
    if (!binding) {
        if (converted) {
            assumeAvailable("could not be created");
        }
        return null;
    }
    return callback => binding.inOut.fromIOBroker((_error: any, value: unknown) => callback(isAvailable(value)));
}

/** Lets the availability state use the same functions as a characteristic. */
function availabilityBindingConfig(
    stateId: string,
    conversion: IAvailabilityConversion | undefined,
): Configuration.ICharacteristicConfig {
    const config: Configuration.ICharacteristicConfig = {
        name: "Dummy",
        enabled: true,
        customCharacteristic: true,
        properties: [],
        inOutFunction: "ioBroker.State",
        inOutParameters: stateId,
    };
    if (conversion) {
        // a conversion has to get the same value on a change as on a read, not one turned into a number
        config.notifyUnconverted = true;
        config.conversionFunction = conversion.function;
        config.conversionParameters = conversion.parameters;
    }
    return config;
}

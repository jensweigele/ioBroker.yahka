import type { Service } from "@homebridge/hap-nodejs";
import { Characteristic } from "@homebridge/hap-nodejs";
import type { IHomeKitBridgeBindingFactory, ILogger, THapCharacteristicRegistry } from "../../lib/interfaces";
import type { Configuration } from "../../shared/config/types";
import { availabilityGate, type IAvailabilityWatch } from "../availability";
import type { IFolderNaming } from "../service-names";
import { createHomeKitReader } from "./conversion";
import type { ICharacteristicContext, IHAPCharacteristic } from "./context";
import { createGetHandler } from "./get";
import { applyProps } from "./props";
import { createHomeKitPush } from "./push";
import { createSetHandler } from "./set";
import { createHomeKitValues, keepsValueOnFailure } from "./values";

/**
 * Sets up one characteristic, for example "On" of a lamp, and connects it with ioBroker. The order of the steps
 * matters.
 */
export function initCharacteristic(
    factory: IHomeKitBridgeBindingFactory,
    logger: ILogger,
    hapService: Service,
    config: Configuration.ICharacteristicConfig,
    availability: IAvailabilityWatch,
    deviceName: string,
    naming?: IFolderNaming,
): void {
    const logName = `[${hapService.displayName}.${config.name}]`;
    if (!config.enabled) {
        return;
    }

    const hapCharacteristic = hapService.getCharacteristic(
        (Characteristic as unknown as THapCharacteristicRegistry)[config.name],
    ) as IHAPCharacteristic;
    if (!hapCharacteristic) {
        logger.warn(`${logName} unknown characteristic: ${config.name}`);
        return;
    }

    if (config.properties !== undefined) {
        applyProps(hapCharacteristic, config.properties, logName, logger);
    }

    const context: ICharacteristicContext = { logger, hapCharacteristic, config, deviceName, logName };
    const keepsValue = keepsValueOnFailure(hapService, hapCharacteristic);
    const reader = createHomeKitReader(context, keepsValue);
    const values = createHomeKitValues(context, naming);
    const push = createHomeKitPush(context, reader, values, availability.check);

    const broken = !bindCharacteristic(factory, context, push.onNotify, keepsValue);
    if (broken) {
        // without handlers the value stays as it is
        if (keepsValue) {
            return;
        }
    } else {
        push.initialize();
        availability.refreshers.push(push.refresh);
    }

    // an unavailable device (or no read of its availability state at all) refuses get and set
    const checkAvailable = availabilityGate(availability.check);
    hapCharacteristic.onSet(createSetHandler(context, checkAvailable, broken));
    hapCharacteristic.onGet(createGetHandler(context, reader, values, checkAvailable, keepsValue));
}

/**
 * Connects a characteristic with its states. If that fails, it stays without a working connection, so that HomeKit
 * still sees the same device. Returns false then.
 */
function bindCharacteristic(
    factory: IHomeKitBridgeBindingFactory,
    { logger, hapCharacteristic, config, deviceName, logName }: ICharacteristicContext,
    onNotify: (ioValue: any) => void,
    keepsValue: boolean,
): boolean {
    const conversionName = config.conversionFunction || "passthrough";
    let failure: string | undefined;
    try {
        hapCharacteristic.binding = factory.CreateBinding(config, onNotify);
        // null: nothing is configured; undefined: a function is configured but could not be created
        if (hapCharacteristic.binding === undefined) {
            failure = `the function "${config.inOutFunction}" or the conversion does not accept its parameters`;
        }
    } catch (e) {
        failure = e instanceof Error ? e.message : String(e);
    }

    const setupWarning = hapCharacteristic.binding?.conversion.setupWarning;
    if (setupWarning !== undefined) {
        logger.warn(`[${deviceName}] ${logName} ${setupWarning}`);
    }

    if (failure === undefined) {
        return true;
    }
    logger.error(
        `[${deviceName}] ${logName} the characteristic could not be set up with the conversion "${conversionName}": ${failure}. Please check the function, the conversion and their parameters; until then ${keepsValue ? "HomeKit keeps the configured value" : "HomeKit gets an error for this characteristic"}.`,
    );
    return false;
}

import { functionFactory } from "../functions/factory";
import type { TIoBrokerInOutFunction_StateBase } from "../functions/io/base";
import type { IHomeKitBridgeBinding, IInOutChangeNotify } from "../lib/interfaces";
import type { Configuration } from "../shared/config/types";
import { isSubscriptionRequester, subscribeRequests } from "./subscriptions";

interface ICustomCharacteristicConfig extends Configuration.ICharacteristicConfig {
    conversionFunction?: string;
    conversionParameters?: any;
    inOutFunction?: string;
    inOutParameters?: any;
}

function isCustomCharacteristicConfig(
    config: Configuration.ICharacteristicConfig,
): config is ICustomCharacteristicConfig {
    if (!config) {
        return false;
    }
    const myConfig = <ICustomCharacteristicConfig>config;
    return (
        myConfig.inOutFunction !== undefined ||
        myConfig.conversionFunction !== undefined ||
        myConfig.inOutParameters !== undefined
    );
}

/**
 * Connects a characteristic with its ioBroker states, using the functions the user chose. Returns null when none are
 * configured and undefined when one cannot be created.
 */
export function createBinding(
    adapter: ioBroker.Adapter,
    stateToEventMap: Map<string, IInOutChangeNotify[]>,
    characteristicConfig: Configuration.ICharacteristicConfig,
    changeNotify: IInOutChangeNotify,
): IHomeKitBridgeBinding | null | undefined {
    if (!isCustomCharacteristicConfig(characteristicConfig)) {
        return null;
    }
    const inoutFunc = functionFactory.createInOutFunction(
        adapter,
        characteristicConfig.inOutFunction,
        characteristicConfig.inOutParameters,
    );
    if (inoutFunc === undefined) {
        adapter.log.debug(
            `[${characteristicConfig.name}] could not create inout-function: ${characteristicConfig.inOutFunction} with params: ${JSON.stringify(characteristicConfig.inOutParameters)}`,
        );
        return undefined;
    }

    const convFunc = functionFactory.createConversionFunction(
        adapter,
        characteristicConfig.conversionFunction,
        characteristicConfig.conversionParameters,
    );
    if (convFunc === undefined) {
        adapter.log.debug(
            `[${characteristicConfig.name}] could not create conversion-function: ${characteristicConfig.conversionFunction} with params: ${JSON.stringify(characteristicConfig.conversionParameters)}`,
        );
        return undefined;
    }

    if (characteristicConfig.notifyUnconverted === true) {
        (inoutFunc as TIoBrokerInOutFunction_StateBase).notifyUnconverted = true;
    }

    if (isSubscriptionRequester(inoutFunc)) {
        subscribeRequests(adapter, stateToEventMap, inoutFunc, changeNotify);
    }

    return {
        conversion: convFunc,
        inOut: inoutFunc,
    };
}

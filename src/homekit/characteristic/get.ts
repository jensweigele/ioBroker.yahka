import { HAPStatus, HapStatusError } from "@homebridge/hap-nodejs";
import { isUsableHapValue } from "../hap-values";
import { CONVERSION_FAILED, type IHomeKitReader } from "./conversion";
import type { ICharacteristicContext } from "./context";
import type { IHomeKitValues } from "./values";

/** Answers when the Home app asks for the current value. */
export function createGetHandler(
    { logger, hapCharacteristic, logName }: ICharacteristicContext,
    reader: IHomeKitReader,
    values: IHomeKitValues,
    checkAvailable: () => Promise<void>,
    keepsValue: boolean,
): () => Promise<any> {
    return async () => {
        logger.debug(`${logName} got a get event`);
        await checkAvailable();
        return new Promise<any>((resolve, reject) => {
            reader.read(hapCharacteristic.binding, (error, ioValue, hkValue) => {
                logger.debug(
                    `${logName} forwarding value from ioBroker(${JSON.stringify(ioValue)}) to homekit as (${JSON.stringify(hkValue)})`,
                );
                if (error === CONVERSION_FAILED && keepsValue) {
                    resolve(hapCharacteristic.value);
                    return;
                }
                if (error) {
                    reject(new HapStatusError(HAPStatus.SERVICE_COMMUNICATION_FAILURE));
                    return;
                }
                if (values.rejectInvalid(hkValue, "read from ioBroker")) {
                    // answer with the last known value instead of letting HAP replace it (and warn); when none was ever
                    // seen (community characteristics start as null) the typed default, as before
                    if (isUsableHapValue(hapCharacteristic.value)) {
                        resolve(hapCharacteristic.value);
                    } else {
                        resolve((hapCharacteristic as unknown as { getDefaultValue(): unknown }).getDefaultValue());
                    }
                    return;
                }
                resolve(values.asHomeKitName(hkValue));
            });
        });
    };
}

import type { IHomeKitBridgeBinding } from "../../lib/interfaces";
import { availabilityGate, type TAvailabilityCheck } from "../availability";
import { CONVERSION_FAILED, type IHomeKitReader } from "./conversion";
import type { ICharacteristicContext } from "./context";
import type { IHomeKitValues } from "./values";

/** The values ioBroker sends to HomeKit on its own. */
export interface IHomeKitPush {
    onNotify(plainIOValue: any): void;

    /** reads the state once and hands its value to HomeKit */
    initialize(): void;

    /** the same after the device became available again */
    refresh(): void;
}

/**
 * Tells HomeKit about changes in ioBroker right away, so that the Home app is up to date without asking. Does nothing
 * while the device is unavailable.
 */
export function createHomeKitPush(
    { logger, hapCharacteristic, logName }: ICharacteristicContext,
    reader: IHomeKitReader,
    values: IHomeKitValues,
    checkAvailability: TAvailabilityCheck | null,
): IHomeKitPush {
    const checkAvailable = availabilityGate(checkAvailability);
    // incremented by every push from ioBroker: a recovery refresh that read an older value must not overwrite a newer push
    let pushSeq = 0;
    const pushToHomeKit = (hkValue: any, onlyIfSeq?: number): void => {
        const apply = (): void => {
            if (onlyIfSeq !== undefined && onlyIfSeq !== pushSeq) {
                return;
            }
            if (values.rejectInvalid(hkValue, "from ioBroker")) {
                return;
            }
            hkValue = values.asHomeKitName(hkValue);
            try {
                hapCharacteristic.updateValue(hkValue);
            } catch (e) {
                logger.error(`${logName} error while setting value ${hkValue} - message: ${String(e)}`);
            }
        };
        if (!checkAvailability) {
            apply();
            return;
        }
        checkAvailable().then(apply, () =>
            logger.debug(`${logName} not available - value from ioBroker is not forwarded to homekit`),
        );
    };

    const onNotify = (plainIOValue: any): void => {
        logger.debug(`${logName} got a change notify event, ioValue: ${JSON.stringify(plainIOValue)}`);
        const binding: IHomeKitBridgeBinding | null | undefined = hapCharacteristic.binding;
        if (!binding) {
            logger.error(`${logName} no binding!`);
            return;
        }

        const converted = reader.convert(binding.conversion, plainIOValue, false);
        if (!converted) {
            return;
        }
        const { hkValue } = converted;
        logger.debug(
            `${logName} forwarding value from ioBroker (${JSON.stringify(plainIOValue)}) to homekit as (${JSON.stringify(hkValue)})`,
        );
        pushSeq++;
        pushToHomeKit(hkValue);
    };

    const initialize = (): void => {
        reader.read(hapCharacteristic.binding, (error, ioValue, hkValue) => {
            if (error === CONVERSION_FAILED) {
                return;
            }
            logger.debug(
                `${logName} initializing homekit with value from ioBroker(${JSON.stringify(ioValue)}) to homekit as (${JSON.stringify(hkValue)})`,
            );
            pushToHomeKit(hkValue);
        });
    };

    const refresh = (): void => {
        const seqAtStart = pushSeq;
        reader.read(hapCharacteristic.binding, (error, ioValue, hkValue) => {
            if (error) {
                return;
            }
            logger.debug(
                `${logName} availability recovered, refreshing homekit with value from ioBroker(${JSON.stringify(ioValue)}) as (${JSON.stringify(hkValue)})`,
            );
            pushToHomeKit(hkValue, seqAtStart);
        });
    };
    return { onNotify, initialize, refresh };
}

import { HAPStatus, HapStatusError } from "@homebridge/hap-nodejs";
import type { IHomeKitBridgeBinding } from "../../lib/interfaces";
import { logFirst } from "../../lib/log-first";
import { refusePromise } from "../hap-values";
import type { ICharacteristicContext } from "./context";

/**
 * Passes on what the user does in the Home app to ioBroker. With `broken` (the setup failed), every write is refused.
 */
export function createSetHandler(
    context: ICharacteristicContext,
    checkAvailable: () => Promise<void>,
    broken: boolean,
): (hkValue: any) => Promise<void> {
    const { logger, hapCharacteristic, logName } = context;
    const { rejectUnwritable, refusePromisedWrite } = createWriteGuards(context);
    return async (hkValue: any) => {
        await checkAvailable();
        logger.debug(`${logName} got a set event, hkValue: ${JSON.stringify(hkValue)} `);
        if (broken) {
            logger.debug(`${logName} nothing was written: the characteristic could not be set up`);
            throw new HapStatusError(HAPStatus.SERVICE_COMMUNICATION_FAILURE);
        }
        const binding: IHomeKitBridgeBinding | null | undefined = hapCharacteristic.binding;
        if (!binding) {
            logger.error(`${logName} no binding!`);
            return;
        }

        const ioValue = binding.conversion.toIOBroker(hkValue);
        refusePromisedWrite(ioValue);
        rejectUnwritable(ioValue, hkValue, binding.conversion.invalidNumberHint);
        await new Promise<void>(resolve => {
            binding.inOut.toIOBroker(ioValue, () => {
                logger.debug(`${logName} set was accepted by ioBroker(value: ${JSON.stringify(ioValue)})`);
                resolve();
            });
        });
    };
}

/** Protects ioBroker from values that make no sense, such as NaN. Each problem is logged once. */
function createWriteGuards({ logger, config, deviceName, logName }: ICharacteristicContext): {
    rejectUnwritable(ioValue: unknown, hkValue: unknown, hint: string | undefined): void;
    refusePromisedWrite(ioValue: unknown): void;
} {
    // a conversion that gives numbers must not hand NaN or Infinity to ioBroker
    const warnUnwritable = logFirst(logger, "warn");
    const rejectUnwritable = (ioValue: unknown, hkValue: unknown, hint: string | undefined): void => {
        if (hint === undefined || typeof ioValue !== "number" || Number.isFinite(ioValue)) {
            return;
        }
        const text = `[${deviceName}] ${logName} nothing was written to ioBroker: the conversion "${config.conversionFunction}" turned the HomeKit value ${JSON.stringify(hkValue)} into ${ioValue}. ${hint}.`;
        warnUnwritable(text);
        throw new HapStatusError(HAPStatus.SERVICE_COMMUNICATION_FAILURE);
    };

    // the same guard towards ioBroker: a Promise must not be written
    const logWriteFailure = logFirst(logger, "error");
    const refusePromisedWrite = (ioValue: unknown): void => {
        try {
            refusePromise(ioValue);
        } catch (e) {
            const text = `[${deviceName}] ${logName} nothing was written to ioBroker: the conversion "${config.conversionFunction}" ${(e as Error).message}. Please check the conversion.`;
            logWriteFailure(text);
            throw new HapStatusError(HAPStatus.SERVICE_COMMUNICATION_FAILURE);
        }
    };
    return { rejectUnwritable, refusePromisedWrite };
}

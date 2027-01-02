import type { Characteristic } from "@homebridge/hap-nodejs";
import type { IHasIHomeKitBridgeBinding, ILogger } from "../../lib/interfaces";
import type { Configuration } from "../../shared/config/types";

export type IHAPCharacteristic = Characteristic & IHasIHomeKitBridgeBinding;

/** One characteristic that is being set up, as its handlers see it. */
export interface ICharacteristicContext {
    logger: ILogger;
    hapCharacteristic: IHAPCharacteristic;
    config: Configuration.ICharacteristicConfig;

    /** the device in log messages */
    deviceName: string;

    /** `[service.characteristic]` */
    logName: string;
}

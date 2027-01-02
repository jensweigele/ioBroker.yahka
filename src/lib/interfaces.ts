import type { Characteristic, Service, WithUUID } from "@homebridge/hap-nodejs";
import type { Configuration } from "../shared/config/types";

/** Lets the code find HAP's characteristics and services by their name. */
export type THapCharacteristicRegistry = Record<string, WithUUID<new () => Characteristic>>;
export type THapServiceRegistry = Record<
    string,
    WithUUID<typeof Service> & (new (displayName?: string, subtype?: string) => Service)
>;

export interface IHasIHomeKitBridgeBinding {
    binding: IHomeKitBridgeBinding | null | undefined;
}
export interface IConversionFunction {
    toHomeKit(value: any): any;
    toIOBroker(value: any): any;

    /** what the user should check when the conversion gives no usable number */
    readonly invalidNumberHint?: string;

    /** a warning for the log when the settings of the conversion are probably wrong */
    readonly setupWarning?: string;
}

export interface IInOutFunction {
    toIOBroker(ioValue: any, callback: () => void): void;
    fromIOBroker(callback: (error: any, plainIOValue: any) => void): void;
}

/** A state whose value was turned into a number where possible. `unconvertedVal` keeps the original. */
export type IConvertedState = ioBroker.State & { unconvertedVal?: ioBroker.StateValue };

export type IInOutChangeNotify = (plainIOValue: any) => void;

export interface IHomeKitBridgeBinding {
    conversion: IConversionFunction;
    inOut: IInOutFunction;
}

export interface ILogger {
    /** log a message with debug level */
    debug(message: string): void;

    /** log a message with info level */
    info(message: string): void;

    /** log a message with warn level */
    warn(message: string): void;

    /** log a message with error level */
    error(message: string): void;
}

export interface IHomeKitBridgeBindingFactory {
    CreateBinding(
        characteristicConfig: Configuration.ICharacteristicConfig,
        changeNotify: IInOutChangeNotify,
    ): IHomeKitBridgeBinding | null | undefined;
}

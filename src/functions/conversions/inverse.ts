import type { IConversionFunction } from "./base";
import { TIOBrokerConversionBase } from "./base";

/** Reverses a number (`maximum - value`), for example for blinds where 100 means closed. */
export class TIoBrokerConversion_Inverse extends TIOBrokerConversionBase implements IConversionFunction {
    readonly invalidNumberHint = "Please set the maximum of the conversion";

    static create(adapter: ioBroker.Adapter, parameters: any): IConversionFunction {
        const maxValue = TIOBrokerConversionBase.castToNumber(parameters);
        return new TIoBrokerConversion_Inverse(adapter, maxValue);
    }

    constructor(
        adapter: ioBroker.Adapter,
        protected maxValue: number,
    ) {
        super(adapter);
    }

    toHomeKit(value: any): number {
        const num: number = TIOBrokerConversionBase.castToNumber(value);
        const newValue = this.maxValue - num;
        this.adapter.log.debug(`inverse: converting value to homekit: ${value} to ${newValue}`);
        return newValue;
    }

    toIOBroker(value: any): number {
        const num: number = TIOBrokerConversionBase.castToNumber(value);
        const newValue = this.maxValue - num;
        this.adapter.log.debug(`inverse: converting value to ioBroker: ${value} to ${newValue}`);
        return newValue;
    }
}

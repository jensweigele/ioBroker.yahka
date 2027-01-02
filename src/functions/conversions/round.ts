import type { IConversionFunction } from "./base";
import { TIOBrokerConversionBase } from "./base";

/** Rounds to whole numbers, in both directions. */
export class TIoBrokerConversion_Round extends TIOBrokerConversionBase implements IConversionFunction {
    readonly invalidNumberHint = "Please use this conversion for numbers only";

    public toHomeKit(value: any): number {
        const num: number = TIOBrokerConversionBase.castToNumber(value);
        return Math.round(num);
    }

    public toIOBroker(value: any): number {
        const num: number = TIOBrokerConversionBase.castToNumber(value);
        return Math.round(num);
    }
}

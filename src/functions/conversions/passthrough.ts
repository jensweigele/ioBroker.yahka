import type { IConversionFunction } from "../../lib/interfaces";
import { TIOBrokerConversionBase } from "./base";

/** For states that already have the values HomeKit expects: changes nothing. */
export class TIoBrokerConversion_Passthrough extends TIOBrokerConversionBase implements IConversionFunction {
    toHomeKit(value: any): any {
        return value;
    }

    toIOBroker(value: any): any {
        return value;
    }
}

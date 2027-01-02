import { TYahkaFunctionBase } from "../base";
export type { IConversionFunction } from "../../lib/interfaces";

/**
 * Base for conversions, which translate a value between ioBroker and HomeKit. Register new ones in `register.ts`; the
 * name is stored in configs, so it must never change.
 */
export abstract class TIOBrokerConversionBase extends TYahkaFunctionBase {
    constructor(adapter: ioBroker.Adapter, logIdentifier: string = "") {
        super(adapter, logIdentifier);
    }

    protected static castToNumber(value: any): number {
        if (value === undefined) {
            // stays undefined: the converters' arithmetic turns it into NaN
            return undefined as unknown as number;
        }
        if (typeof value !== "number") {
            return Number(value);
        }
        return value;
    }

    protected static castToBool(value: any): boolean {
        return !!value;
    }
}

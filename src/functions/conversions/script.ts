import type { IConversionFunction } from "./base";
import { TIOBrokerConversionBase } from "./base";

/** a user script compiled with `new Function` */
type TScriptFunction = (value: any) => any;

export interface IIoBrokerConversionScriptParameters {
    toHomeKit: string;
    toIOBroker: string;
}

/** Runs the user's own JavaScript when no built-in conversion fits. The script may throw; the callers handle that. */
export class TIoBrokerConversion_Script extends TIOBrokerConversionBase implements IConversionFunction {
    private toHKFunction: TScriptFunction;
    private toIOFunction: TScriptFunction;

    constructor(
        adapter: ioBroker.Adapter,
        protected parameters: IIoBrokerConversionScriptParameters,
    ) {
        super(adapter);
        this.toHKFunction = new Function("value", this.parameters.toHomeKit) as TScriptFunction;
        this.toIOFunction = new Function("value", this.parameters.toIOBroker) as TScriptFunction;
    }

    toHomeKit(value: any): any {
        const newValue = this.toHKFunction(value);
        this.adapter.log.debug(`script: converting value to homekit: ${value} to ${newValue}`);
        return newValue;
    }
    toIOBroker(value: any): any {
        const newValue = this.toIOFunction(value);
        this.adapter.log.debug(`script: converting value to ioBroker: ${value} to ${newValue}`);
        return newValue;
    }
}

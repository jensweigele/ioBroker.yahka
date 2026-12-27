import type { IInOutFunction } from "./base";

/** Gives HomeKit a fixed value for things the device has no state for. Writes are ignored. */
export class TIoBrokerInOutFunction_Const implements IInOutFunction {
    static create(adapter: ioBroker.Adapter, parameters: any): IInOutFunction {
        return new TIoBrokerInOutFunction_Const(adapter, parameters);
    }

    constructor(
        private adapter: ioBroker.Adapter,
        private parameters: any,
    ) {}

    toIOBroker(ioValue: any, callback: () => void): void {
        callback();
    }

    fromIOBroker(callback: (error: any, plainIOValue: any) => void): void {
        callback(null, this.parameters);
    }
}

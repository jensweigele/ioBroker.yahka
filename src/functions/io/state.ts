import type { IInOutFunction } from "./base";
import { TIoBrokerInOutFunction_StateBase } from "./base";

/** Makes the creator that is registered for a function class. The creator gets the state id from the config. */
const createWith =
    (
        FunctionClass: new (
            adapter: ioBroker.Adapter,
            stateName: string,
            deferredTime?: number,
        ) => TIoBrokerInOutFunction_StateBase,
        deferredTime?: number,
    ) =>
    (adapter: ioBroker.Adapter, parameters: any): IInOutFunction | undefined =>
        typeof parameters === "string" ? new FunctionClass(adapter, parameters, deferredTime) : undefined;

class TIoBrokerInOutFunction_State extends TIoBrokerInOutFunction_StateBase {}

class TIoBrokerInOutFunction_State_OnlyACK extends TIoBrokerInOutFunction_StateBase {
    protected lastAcknowledgedValue: any;

    getValueOnRead(ioState: ioBroker.State | null | undefined): any {
        if (ioState) {
            if (ioState.ack) {
                this.lastAcknowledgedValue = ioState?.val;
                return ioState?.val;
            }
            this.adapter.log.debug(
                `faking CurrentState.Read for [${this.stateName}]: ${JSON.stringify(this.lastAcknowledgedValue)}`,
            );
            return this.lastAcknowledgedValue;
        }
        return null;
    }

    getValueOnNotify(ioState: ioBroker.State): any {
        if (ioState) {
            if (ioState.ack) {
                this.lastAcknowledgedValue = ioState?.val;
                return ioState?.val;
            }
            this.adapter.log.debug(`discarding CurrentState.Notify for [${this.stateName}]`);
            return undefined;
        }
        return null;
    }
}

export const createState = createWith(TIoBrokerInOutFunction_State);

/** Like `createState`, but waits 250 ms for quick changes to settle before HomeKit is told. */
export const createStateDeferred = createWith(TIoBrokerInOutFunction_State, 250);

/** Like `createState`, but HomeKit only gets values the device has confirmed (`ack: true`). */
export const createStateOnlyAck = createWith(TIoBrokerInOutFunction_State_OnlyACK);

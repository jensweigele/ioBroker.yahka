import { TYahkaFunctionBase } from "../base";
import type { IInOutFunction, IInOutChangeNotify, IConvertedState } from "../../lib/interfaces";
import type { ISubscriptionRequest, ISubscriptionRequester } from "../../adapter";
export type { IInOutChangeNotify, IInOutFunction } from "../../lib/interfaces";

/**
 * Base for functions that calculate one HomeKit value from one or more states. HomeKit reads get the last calculated
 * value.
 */
export abstract class TIoBrokerInOutFunctionBase extends TYahkaFunctionBase implements IInOutFunction {
    protected valueForHomeKit: any = undefined;

    public fromIOBroker(callback: (error: any, plainIOValue: any) => void): void {
        this.log.debug(`fromIOBroker event - delivering cached value (${JSON.stringify(this.valueForHomeKit)})`);
        callback(null, this.valueForHomeKit);
    }

    public toIOBroker(plainIoValue: any, callback: () => void): void {
        this.log.debug(`writing state to ioBroker: ${JSON.stringify(plainIoValue)}`);
        this.updateIOBrokerValue(plainIoValue, callback);
    }

    protected cacheChanged(stateName: string, callback: IInOutChangeNotify): void {
        try {
            this.valueForHomeKit = this.recalculateHomekitValues(stateName);
        } catch {
            // the last value stays
        }

        if (this.valueForHomeKit != null) {
            callback(this.valueForHomeKit);
        }
    }

    /** Calculates the value for HomeKit from `stateCache`. If it throws, HomeKit keeps the last value. */
    protected recalculateHomekitValues(_stateName: string): any {
        // noop
    }

    /**
     * Writes a value from HomeKit to the states. Always call `callback`, also after an error, because HomeKit waits for
     * it.
     */
    protected updateIOBrokerValue(_plainIoValue: any, _callback: () => void): void {
        // to be filled in derived class
    }
}

/**
 * Base for functions that read and write one state. A subclass can watch more states. `deferredTime` waits for quick
 * changes to settle before HomeKit is told.
 */
export abstract class TIoBrokerInOutFunction_StateBase implements ISubscriptionRequester, IInOutFunction {
    protected debounceTimer: ioBroker.Timeout | undefined | null = null;
    public subscriptionRequests: ISubscriptionRequest[] = [];

    /** true for an availability state with a conversion, which needs the value exactly as it is stored */
    public notifyUnconverted = false;

    constructor(
        protected adapter: ioBroker.Adapter,
        protected stateName: string,
        protected deferredTime: number = 0,
    ) {
        this.addSubscriptionRequest(stateName);
    }

    addSubscriptionRequest(stateName: string): void {
        const subscriptionEvent = this.subscriptionEvent.bind(this, stateName);
        this.subscriptionRequests.push({
            subscriptionIdentifier: stateName,
            subscriptionEvent: subscriptionEvent,
        });
    }

    /** The value HomeKit gets when it asks. */
    getValueOnRead(ioState: ioBroker.State | null | undefined): any {
        return ioState?.val;
    }

    /** The value HomeKit gets when the state changes. With null or undefined it is not told. */
    getValueOnNotify(ioState: IConvertedState): any {
        return this.notifyUnconverted ? (ioState?.unconvertedVal ?? ioState?.val) : ioState?.val;
    }

    toIOBroker(plainIoValue: any, callback: () => void): void {
        this.adapter.log.debug(`writing state to ioBroker [${this.stateName}]: ${JSON.stringify(plainIoValue)}`);
        void this.adapter.getForeignState(this.stateName, (error, ioState) => {
            const value = this.getValueOnRead(ioState);
            const valueChanged = value !== plainIoValue;
            this.adapter.log.debug(
                `checking value change: ${JSON.stringify(value)} != ${JSON.stringify(plainIoValue)} = ${valueChanged}`,
            );
            if (valueChanged) {
                this.adapter.setForeignState(this.stateName, plainIoValue, false, error => {
                    if (error) {
                        this.adapter.log.error(
                            `setForeignState error [${this.stateName}] to [${JSON.stringify(plainIoValue)}]: ${error}`,
                        );
                    }
                    callback();
                });
            } else {
                callback();
            }
        });
    }

    fromIOBroker(callback: (error: any, plainIOValue: any) => void): void {
        this.adapter.log.debug(`reading state from ioBroker [${this.stateName}]`);
        void this.adapter.getForeignState(this.stateName, (error, ioState) => {
            this.adapter.log.debug(`read state from ioBroker [${this.stateName}]: ${JSON.stringify(ioState)}`);
            if (error) {
                this.adapter.log.error(`... with error: ${error}`);
            }

            const value = this.getValueOnRead(ioState);
            callback(error, value);
        });
    }

    subscriptionEvent(stateName: string, ioState: ioBroker.State, callback: IInOutChangeNotify): void {
        this.adapter.log.debug(`change event from ioBroker via [${this.stateName}]${JSON.stringify(ioState)}`);
        const newValue = this.getValueOnNotify(ioState);
        if (newValue != null) {
            this.executeCallback(callback, newValue);
        } else {
            this.adapter.log.debug("state was filtered - notification is canceled");
        }
    }

    executeCallback(callback: IInOutChangeNotify, plainIOValue: any): void {
        if (this.deferredTime > 0) {
            this.setupDeferredChangeEvent(callback, plainIOValue);
        } else {
            callback(plainIOValue);
        }
    }

    setupDeferredChangeEvent(callback: IInOutChangeNotify, plainIOValue: any): void {
        this.cancelDeferredChangeEvent();
        this.debounceTimer = this.adapter.setTimeout(
            this.deferredChangeEvent.bind(this, callback, plainIOValue),
            this.deferredTime,
        );
    }

    cancelDeferredChangeEvent(): void {
        if (this.debounceTimer) {
            this.adapter.clearTimeout(this.debounceTimer);
        }
        this.debounceTimer = null;
    }

    deferredChangeEvent(callback: IInOutChangeNotify, plainIOValue: any): void {
        this.adapter.log.debug(`[${this.stateName}] firing deferred change event:${JSON.stringify(plainIOValue)}`);
        callback(plainIOValue);
    }
}

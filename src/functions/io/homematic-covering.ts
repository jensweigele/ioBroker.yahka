import type { IInOutFunction, IInOutChangeNotify } from "./base";
import { TIoBrokerInOutFunction_StateBase } from "./base";

/**
 * Target position of a Homematic blind. HomeKit is only told once the blind has stopped, so the slider does not jump
 * while it moves.
 */
export class TIoBrokerInOutFunction_HomematicWindowCovering_TargetPosition extends TIoBrokerInOutFunction_StateBase {
    protected lastWorkingState: boolean | undefined = false;
    protected lastAcknowledgedValue: any = undefined;

    static create(adapter: ioBroker.Adapter, parameters: any): IInOutFunction | undefined {
        let p: Array<string>;

        if (typeof parameters === "string") {
            p = [parameters];
        } else if (parameters instanceof Array) {
            p = parameters;
        } else {
            p = [];
        }

        if (p.length == 0) {
            return undefined;
        }

        const stateName: string = p[0];
        let workingItemName: string;
        if (p.length >= 2) {
            workingItemName = p[1];
        } else {
            const pathNames = stateName.split(".");
            pathNames[pathNames.length - 1] = "WORKING";
            workingItemName = pathNames.join(".");
        }

        return new TIoBrokerInOutFunction_HomematicWindowCovering_TargetPosition(adapter, stateName, workingItemName);
    }

    constructor(
        protected adapter: ioBroker.Adapter,
        protected stateName: string,
        protected workingItem: string,
    ) {
        super(adapter, stateName, 0);
        this.addSubscriptionRequest(workingItem);
        void adapter.getForeignState(workingItem, (error, ioState) => {
            if (ioState) {
                this.lastWorkingState = Boolean(ioState?.val);
            } else {
                this.lastWorkingState = undefined;
            }
        });
    }

    subscriptionEvent(stateName: string, ioState: ioBroker.State, callback: IInOutChangeNotify): void {
        if (!ioState) {
            return;
        }

        if (stateName == this.workingItem) {
            this.adapter.log.debug(`[${this.stateName}] got a working item change event: ${JSON.stringify(ioState)}`);
            this.lastWorkingState = Boolean(ioState?.val);
            this.setupDeferredChangeEvent(callback);
        } else if (stateName == this.stateName) {
            this.adapter.log.debug(`[${this.stateName}] got a target state change event:${JSON.stringify(ioState)}`);
            if (ioState.ack) {
                this.lastAcknowledgedValue = ioState?.val;
                this.setupDeferredChangeEvent(callback);
            }
        }
    }

    setupDeferredChangeEvent(callback: IInOutChangeNotify): void {
        this.cancelDeferredChangeEvent();
        this.debounceTimer = this.adapter.setTimeout(this.deferredChangeEvent.bind(this, callback), 150);
    }

    deferredChangeEvent(callback: IInOutChangeNotify): void {
        if (!this.lastWorkingState) {
            // only fire callback if the covering does not move
            this.adapter.log.debug(
                `[${this.stateName}] firing target state change event:${JSON.stringify(this.lastAcknowledgedValue)}`,
            );
            callback(this.lastAcknowledgedValue);
        } else {
            this.adapter.log.debug(`[${this.stateName}] canceling target state change event - covering is working`);
        }
    }
}

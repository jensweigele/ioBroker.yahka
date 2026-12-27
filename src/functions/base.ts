import type { IInOutChangeNotify, ILogger } from "../lib/interfaces";
import type { ISubscriptionRequester, ISubscriptionRequest } from "../adapter";
import { YahkaLogger } from "../lib/logger";

/** Base for functions that depend on states: remembers the last values and reports only real changes. */
export abstract class TYahkaFunctionBase implements ISubscriptionRequester {
    public subscriptionRequests: ISubscriptionRequest[] = [];
    protected stateCache = new Map<string, ioBroker.State>();
    protected log: ILogger;

    constructor(
        protected adapter: ioBroker.Adapter,
        private logIdentifier: string = "",
    ) {
        this.log = new YahkaLogger(this.adapter, this.logIdentifier);
    }

    /** Call it in the constructor for every state the function depends on. */
    protected addSubscriptionRequest(stateName: string): void {
        const subscriptionEvent = this.subscriptionEvent.bind(this, stateName);
        this.subscriptionRequests.push({
            subscriptionIdentifier: stateName,
            subscriptionEvent: subscriptionEvent,
        });
    }

    private updateCache(stateName: string, ioState: ioBroker.State): boolean {
        if (this.stateCache.has(stateName) && this.stateCache.get(stateName)?.val === ioState?.val) {
            return false;
        }
        this.stateCache.set(stateName, ioState);
        return true;
    }

    /** Called for every change of a requested state; an unchanged value is not passed on. */
    subscriptionEvent(stateName: string, ioState: ioBroker.State, callback: IInOutChangeNotify): void {
        this.log.debug(`change event from ioBroker via [${stateName}]${JSON.stringify(ioState)}`);
        if (!this.updateCache(stateName, ioState)) {
            this.log.debug("state value already in cache - notification is canceled");
            return;
        }

        this.cacheChanged(stateName, callback);
    }

    /** Override it to react to a new value: calculate the result from `stateCache` and hand it to `callback`. */
    protected cacheChanged(_stateName: string, _callback: IInOutChangeNotify): void {}
}

import type { ISubscriptionRequester } from "../adapter";
import type { IInOutChangeNotify } from "../lib/interfaces";
import { convertStateValueToNumber } from "./state-value";

/** True for a function that depends on states and has to hear about their changes (a constant does not). */
export function isSubscriptionRequester(param: object): param is ISubscriptionRequester {
    return (
        (param as Partial<ISubscriptionRequester>).subscriptionRequests !== undefined &&
        (param as Partial<ISubscriptionRequester>).subscriptionRequests instanceof Array
    );
}

/** Makes sure a function hears about every change of its states, and gives it their current values at the start. */
export function subscribeRequests(
    adapter: ioBroker.Adapter,
    stateToEventMap: Map<string, IInOutChangeNotify[]>,
    requester: ISubscriptionRequester,
    changeNotify: IInOutChangeNotify,
): void {
    if (requester.subscriptionRequests.length == 0) {
        return;
    }

    for (const subscriptionRequest of requester.subscriptionRequests) {
        const changeInterceptor = (ioValue: any): void => subscriptionRequest.subscriptionEvent(ioValue, changeNotify);

        const id = subscriptionRequest.subscriptionIdentifier;
        const existing = stateToEventMap.get(id);
        if (existing) {
            existing.push(changeInterceptor);
        } else {
            stateToEventMap.set(id, [changeInterceptor]);
        }
        void subscribeAndPrime(adapter, id, changeInterceptor);
    }
}

async function subscribeAndPrime(
    adapter: ioBroker.Adapter,
    id: string,
    changeInterceptor: (ioValue: any) => void,
): Promise<void> {
    try {
        await adapter.subscribeForeignStatesAsync(id);
        adapter.log.debug(`added subscription for: ${id}`);
        const value = await adapter.getForeignStateAsync(id);
        changeInterceptor(convertStateValueToNumber(value));
    } catch (e) {
        adapter.log.error(`could not subscribe to or read [${id}]: ${e instanceof Error ? e.message : String(e)}`);
    }
}

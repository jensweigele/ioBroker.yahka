import type { IInOutFunction } from "./base";
import { TIoBrokerInOutFunctionBase } from "./base";

export interface TIoBrokerInOutFunction_MultiStateParameter {
    readState: string;
    writeState?: string;
    onlyAcknowledged?: boolean;
}

/** True for an entry that names a state to read. */
export function isMultiStateParameter(value: any): value is TIoBrokerInOutFunction_MultiStateParameter {
    if (value === undefined || value === null || typeof value !== "object") {
        return false;
    }
    const propName: keyof TIoBrokerInOutFunction_MultiStateParameter = "readState";
    return propName in value;
}

/**
 * Combines several states in one characteristic, or reads one state and writes another. Several values arrive as an
 * array, for a conversion script to combine.
 */
export class TIoBrokerInOutFunction_MultiState extends TIoBrokerInOutFunctionBase {
    static parseParameters(parameters: any): TIoBrokerInOutFunction_MultiStateParameter[] | undefined {
        if (Array.isArray(parameters)) {
            return parameters.filter(isMultiStateParameter);
        } else if (typeof parameters === "string") {
            return [{ readState: parameters }];
        }
        return undefined;
    }

    static create(adapter: ioBroker.Adapter, parameters: any): IInOutFunction | undefined {
        const stateNames = TIoBrokerInOutFunction_MultiState.parseParameters(parameters);
        if (stateNames === undefined) {
            return undefined;
        }
        return new TIoBrokerInOutFunction_MultiState(adapter, stateNames);
    }

    constructor(
        protected adapter: ioBroker.Adapter,
        protected stateProperties: TIoBrokerInOutFunction_MultiStateParameter[],
    ) {
        super(adapter, "TIoBrokerInOutFunctionMultiState");
        for (const state of stateProperties) {
            this.addSubscriptionRequest(state.readState);
        }
    }

    protected recalculateHomekitValues(
        _stateName: string,
    ): ioBroker.StateValue | (ioBroker.StateValue | undefined)[] | undefined {
        const hkValues = this.stateProperties.map(state => this.stateCache.get(state.readState)?.val);
        return hkValues.length === 1 ? hkValues[0] : hkValues;
    }

    private updateSingleIOBrokerValue(state: TIoBrokerInOutFunction_MultiStateParameter, newValue: any): Promise<void> {
        if (newValue === undefined) {
            return Promise.resolve();
        }

        return new Promise<void>((resolve, reject) => {
            const stateName = state.writeState || state.readState;
            this.log.debug(`writing state to ioBroker [${stateName}]: ${JSON.stringify(newValue)}`);
            this.adapter.setForeignState(stateName, newValue, false, error => {
                if (error) {
                    this.log.error(`setForeignState error [${stateName}] to [${JSON.stringify(newValue)}]: ${error}`);
                    reject(error);
                }
                resolve();
            });
        });
    }

    protected updateIOBrokerValue(plainIoValue: any, callback: () => void): void {
        const ioValueArray = Array.isArray(plainIoValue) ? plainIoValue : [plainIoValue];
        const promiseArray = this.stateProperties.map((state, index) => {
            const newValueForThisState = ioValueArray[index];
            return this.updateSingleIOBrokerValue(state, newValueForThisState);
        });
        Promise.all(promiseArray)
            .then(() => {
                this.log.debug("wrote all states successfully to ioBroker");
                callback();
            })
            .catch(e => {
                this.log.error(`could not write all states to ioBroker: ${JSON.stringify(e)}`);
                callback();
            });
    }
}

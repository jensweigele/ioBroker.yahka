import type { IInOutFunction, IInOutChangeNotify } from "./base";
import { TIoBrokerInOutFunctionBase } from "./base";

export interface TIoBrokerInOutFunction_Homematic_Dimmer_Parameter {
    levelState: string;
    restoreToPreviousLevel?: boolean;
    defaultSwitchOnLevel?: number;
}

/** True when the parameters name the level state of a dimmer. */
export function isHomematic_Dimmer_Parameter(value: any): value is TIoBrokerInOutFunction_Homematic_Dimmer_Parameter {
    if (value === undefined || value === null || typeof value !== "object") {
        return false;
    }
    return "levelState" in value;
}

/**
 * Shared by "On" and "Brightness" of a Homematic dimmer, which has only one level state for both. Remembers the last
 * level above 0.
 */
export class TIoBrokerInOutFunction_Homematic_Dimmer_Base extends TIoBrokerInOutFunctionBase {
    // only `val` is set before the first level above 0 was seen
    protected lastOnLevel: Partial<ioBroker.State> = {
        val: undefined,
        ack: false,
        ts: undefined,
        lc: undefined,
        from: undefined,
    };

    static parseParameters(parameters: any): TIoBrokerInOutFunction_Homematic_Dimmer_Parameter | undefined {
        if (!isHomematic_Dimmer_Parameter(parameters)) {
            return undefined;
        }
        return parameters;
    }

    constructor(
        adapter: ioBroker.Adapter,
        functionName: string,
        protected parameters: TIoBrokerInOutFunction_Homematic_Dimmer_Parameter,
    ) {
        super(adapter, `${functionName}[${parameters.levelState}]`);
        this.addSubscriptionRequest(parameters.levelState);
    }

    private warnedMissingStates = new Set<string>();

    /** Passes on a changed level. A missing state is reported once instead of stopping the adapter. */
    subscriptionEvent(stateName: string, ioState: ioBroker.State, callback: IInOutChangeNotify): void {
        if (ioState == null) {
            // the referenced state does not exist (or has no value yet): warn once per state, keep the cache untouched
            if (!this.warnedMissingStates.has(stateName)) {
                this.warnedMissingStates.add(stateName);
                this.log.warn(
                    `state [${stateName}] does not exist or has no value; the characteristic keeps its current value until the state has a value again`,
                );
            }
            return;
        }
        this.warnedMissingStates.delete(stateName);
        super.subscriptionEvent(stateName, ioState, callback);
    }

    protected cacheChanged(stateName: string, callback: IInOutChangeNotify): void {
        // save level if we are switching off
        if (stateName === this.parameters.levelState) {
            const cacheValue = this.stateCache.get(stateName);
            if (parseFloat(cacheValue?.val as any) > 0) {
                // a level above 0 was read from it, so there is a state
                this.lastOnLevel = cacheValue as ioBroker.State;
            }
        }
        super.cacheChanged(stateName, callback);
    }

    /**
     * Writes the level only when it is different, to avoid needless radio traffic. `current` turns the stored value
     * into what is compared.
     */
    protected writeLevel(
        newValue: any,
        callback: () => void,
        current: (stored: ioBroker.StateValue | undefined) => any,
        keepLevelAboveZero = false,
    ): void {
        const stateName = this.parameters.levelState;
        this.log.debug(`writing state to ioBroker [${stateName}]: ${JSON.stringify(newValue)}`);
        void this.adapter.getForeignState(stateName, (error, ioState) => {
            const value = current(ioState?.val);
            if (keepLevelAboveZero && value > 0) {
                this.log.debug(
                    `function should switch on but level is already not equal to 0: ${JSON.stringify(value)}`,
                );
                callback();
                return;
            }

            const valueChanged = value !== newValue;
            this.log.debug(
                `checking value change: ${JSON.stringify(value)} != ${JSON.stringify(newValue)} = ${valueChanged}`,
            );
            if (!valueChanged) {
                callback();
                return;
            }
            this.adapter.setForeignState(stateName, newValue, false, error => {
                if (error) {
                    this.log.error(`setForeignState error [${stateName}] to [${JSON.stringify(newValue)}]: ${error}`);
                }
                callback();
            });
        });
    }
}

/** Switches a Homematic dimmer on (to its previous or a configured level) and off (to 0). */
export class TIoBrokerInOutFunction_Homematic_Dimmer_On extends TIoBrokerInOutFunction_Homematic_Dimmer_Base {
    static create(adapter: ioBroker.Adapter, parameters: any): IInOutFunction | undefined {
        const params = TIoBrokerInOutFunction_Homematic_Dimmer_On.parseParameters(parameters);
        if (params === undefined) {
            return undefined;
        }
        return new TIoBrokerInOutFunction_Homematic_Dimmer_On(adapter, params);
    }

    constructor(
        protected adapter: ioBroker.Adapter,
        protected parameters: TIoBrokerInOutFunction_Homematic_Dimmer_Parameter,
    ) {
        super(adapter, "Homematic.Dimmer.On", parameters);
    }

    protected recalculateHomekitValues(_stateName: string): boolean {
        const hkValue = this.stateCache.get(this.parameters.levelState);
        return Boolean(parseFloat(hkValue?.val as any) > 0);
    }

    protected updateIOBrokerValue(plainIoValue: any, callback: () => void): void {
        this.adapter.setTimeout(() => this.executeIOBrokerValue(plainIoValue, callback), 50);
    }

    protected executeIOBrokerValue(plainIoValue: any, callback: () => void): void {
        const isSwitchingOn = Boolean(plainIoValue);

        const newOnValue =
            (this.parameters.restoreToPreviousLevel ? this.lastOnLevel?.val : this.parameters.defaultSwitchOnLevel) ||
            this.parameters.defaultSwitchOnLevel ||
            100;
        const newOffValue = 0;
        const newValue = isSwitchingOn ? newOnValue : newOffValue;

        if (isSwitchingOn && this.parameters.restoreToPreviousLevel) {
            this.log.debug(`using previous level for switching on: ${JSON.stringify(this.lastOnLevel?.val)}`);
        }

        this.writeLevel(newValue, callback, stored => parseFloat(stored as any), isSwitchingOn);
    }
}

/** Brightness of a Homematic dimmer. While it is off, HomeKit still gets the last level instead of 0. */
export class TIoBrokerInOutFunction_Homematic_Dimmer_Brightness extends TIoBrokerInOutFunction_Homematic_Dimmer_Base {
    static create(adapter: ioBroker.Adapter, parameters: any): IInOutFunction | undefined {
        const params = TIoBrokerInOutFunction_Homematic_Dimmer_On.parseParameters(parameters);
        if (params === undefined) {
            return undefined;
        }
        return new TIoBrokerInOutFunction_Homematic_Dimmer_Brightness(adapter, params);
    }

    constructor(
        protected adapter: ioBroker.Adapter,
        protected parameters: TIoBrokerInOutFunction_Homematic_Dimmer_Parameter,
    ) {
        super(adapter, "Homematic.Dimmer.Brightness", parameters);
    }

    protected recalculateHomekitValues(_stateName: string): ioBroker.StateValue | undefined {
        const hkValue = this.stateCache.get(this.parameters.levelState);
        return hkValue?.val == 0 ? this.lastOnLevel?.val : hkValue?.val;
    }

    protected updateIOBrokerValue(plainIoValue: any, callback: () => void): void {
        this.writeLevel(plainIoValue, callback, stored => stored);
    }
}

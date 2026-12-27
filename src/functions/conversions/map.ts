import type { IConversionFunction } from "./base";
import { TIOBrokerConversionBase } from "./base";

export interface IIoBrokerConversion_MapEntry {
    left: any;
    right: any;
}

export interface IIoBrokerConversion_Map_Parameters {
    mappings: IIoBrokerConversion_MapEntry[];
}

/** True when the parameters contain a mapping table. */
export function isMultiStateParameter(params: any): params is IIoBrokerConversion_Map_Parameters {
    return "mappings" in params;
}

/**
 * Replaces values using the user's table, for example `true` by `1`. Values are compared as text; one that is not in
 * the table gives undefined.
 */
export class TIoBrokerConversion_Map extends TIOBrokerConversionBase implements IConversionFunction {
    protected mappingArrayToHomeKit = new Map<string, any>();

    protected mappingArrayToIOBroker = new Map<string, any>();

    private jsonReplacer = (key: string, value: unknown): string => String(value);

    static create(adapter: ioBroker.Adapter, parameters: any): IConversionFunction | undefined {
        if (!isMultiStateParameter(parameters)) {
            return undefined;
        }

        return new TIoBrokerConversion_Map(adapter, parameters);
    }

    constructor(
        adapter: ioBroker.Adapter,
        protected parameters: IIoBrokerConversion_Map_Parameters,
    ) {
        super(adapter, "TIoBrokerConversion_Map");
        this.buildMappingArray();
    }

    buildMappingArray(): void {
        for (const mapDef of this.parameters.mappings) {
            const leftStr = JSON.stringify(mapDef.left, this.jsonReplacer);
            const rightStr = JSON.stringify(mapDef.right, this.jsonReplacer);

            this.mappingArrayToHomeKit.set(leftStr, mapDef.right);
            this.mappingArrayToIOBroker.set(rightStr, mapDef.left);
        }
    }

    toHomeKit(value: any): any {
        const ioValueStr = JSON.stringify(value, this.jsonReplacer);
        if (!this.mappingArrayToHomeKit.has(ioValueStr) && (value === 1 || value === 0)) {
            // true and false arrive as 1 and 0 when a state changes
            return this.mappingArrayToHomeKit.get(JSON.stringify(value === 1, this.jsonReplacer));
        }
        return this.mappingArrayToHomeKit.get(ioValueStr);
    }

    toIOBroker(value: any): any {
        const hkValueStr = JSON.stringify(value, this.jsonReplacer);
        return this.mappingArrayToIOBroker.get(hkValueStr);
    }
}

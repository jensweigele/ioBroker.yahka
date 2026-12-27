import type { IInOutFunction } from "./io/base";
import type { IConversionFunction } from "./conversions/base";
interface IObjectDictionary<T> {
    [name: string]: T;
}

type FactoryFunction<T> = (adapter: ioBroker.Adapter, parameters: any) => T | undefined;

export const inOutFactory: IObjectDictionary<FactoryFunction<IInOutFunction>> = {};
export const conversionFactory: IObjectDictionary<FactoryFunction<IConversionFunction>> = {};

export const functionFactory = {
    createInOutFunction: function (
        adapter: ioBroker.Adapter,
        inOutFunction: string | undefined,
        inOutParameters?: any,
    ): IInOutFunction | undefined {
        // an unset name is looked up as the key "undefined", which is not registered
        if (!((inOutFunction as string) in inOutFactory)) {
            return inOutFactory.const(adapter, inOutParameters);
        }
        return inOutFactory[inOutFunction as string](adapter, inOutParameters);
    },
    createConversionFunction: function (
        adapter: ioBroker.Adapter,
        conversionFunction: string | undefined,
        conversionParameters?: any,
    ): IConversionFunction | undefined {
        if (!((conversionFunction as string) in conversionFactory)) {
            return conversionFactory.passthrough(adapter, conversionParameters);
        }
        return conversionFactory[conversionFunction as string](adapter, conversionParameters);
    },
};

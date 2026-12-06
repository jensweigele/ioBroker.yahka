import type {
    ICharacteristicConfig,
    IHAPCharacteristicDefinition,
    IHAPMetaData,
    IServiceConfig,
} from "../../types/config";
import { clone } from "../../utils/value";

export interface ICharacteristicRowModel {
    name: string;
    charDef?: IHAPCharacteristicDefinition;
    charConfig?: ICharacteristicConfig;
    optional: boolean;
}

function isEmptyCharacteristic(charConfig: ICharacteristicConfig | undefined): boolean {
    if (charConfig?.customCharacteristic) {
        return false;
    }
    if (!charConfig) {
        return true;
    }
    if (charConfig.name === "") {
        return true;
    }
    if (charConfig.inOutFunction === "" || charConfig.inOutFunction === undefined) {
        return true;
    }
    return false;
}

/**
 * Build the rows that have to be shown for a service. This mirrors the legacy
 * `buildCharacteristicTable` implementation: configured characteristics are
 * combined with the required/optional characteristics of the service type.
 */
export function buildCharacteristicRows(
    hapMeta: IHAPMetaData,
    service: IServiceConfig,
): ICharacteristicRowModel[] {
    const serviceDef = hapMeta.services[service.type];
    const created = new Map<string, ICharacteristicRowModel>();

    for (const charConfig of service.characteristics || []) {
        let charDef = serviceDef?.characteristics[charConfig.name];
        if (!charDef && isEmptyCharacteristic(charConfig)) {
            continue;
        }
        if (!charDef) {
            charDef = hapMeta.characteristics[charConfig.name];
        }
        created.set(charConfig.name, {
            name: charConfig.name,
            charDef,
            charConfig,
            optional: charDef?.optional ?? false,
        });
    }

    if (serviceDef) {
        for (const [name, charDef] of Object.entries(serviceDef.characteristics)) {
            if (!created.has(name)) {
                created.set(name, {
                    name,
                    charDef,
                    charConfig: undefined,
                    optional: charDef?.optional ?? true,
                });
            }
        }
    }

    const rows = Array.from(created.values());
    rows.sort((a, b) => {
        if (a.optional !== b.optional) {
            return a.optional ? -1 : 1;
        }
        return a.name.localeCompare(b.name);
    });
    return rows;
}

/**
 * Clone the service and apply the given update. A characteristic config is
 * created on demand so that editing a not-yet-configured characteristic works.
 */
export function updateCharacteristic(
    service: IServiceConfig,
    name: string,
    updater: (charConfig: ICharacteristicConfig) => void,
): IServiceConfig {
    const next = clone(service);
    next.characteristics = next.characteristics || [];
    let charConfig = next.characteristics.find(entry => entry.name === name);
    if (!charConfig) {
        charConfig = { name, enabled: false };
        next.characteristics.push(charConfig);
    }
    updater(charConfig);
    return next;
}

export function removeCharacteristic(service: IServiceConfig, name: string): IServiceConfig {
    const next = clone(service);
    next.characteristics = (next.characteristics || []).filter(entry => entry.name !== name);
    return next;
}

export function appendCharacteristicIfMissing(
    service: IServiceConfig,
    name: string,
    charConfig: ICharacteristicConfig,
): IServiceConfig {
    const next = clone(service);
    next.characteristics = next.characteristics || [];
    if (!next.characteristics.some(entry => entry.name === name)) {
        next.characteristics.push(charConfig);
    }
    return next;
}

export function characteristicDisplayName(charDef?: IHAPCharacteristicDefinition): string {
    return charDef?.displayName || charDef?.name || "";
}

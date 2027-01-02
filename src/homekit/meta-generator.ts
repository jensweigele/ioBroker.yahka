import { Characteristic, Service } from "@homebridge/hap-nodejs";
import type { IDictionary } from "../shared/config/types";

// HAP's classes seen as registries by name. The community characteristics have no static UUID.
type TCharacteristicRegistry = Record<string, (new () => Characteristic) & { UUID?: string }>;
type TServiceRegistry = Record<string, new (displayName: string, subtype: string) => Service>;

// entries of `Characteristic` that are no characteristics
const characteristicExclusionList = ["super_", "Formats", "Units", "Perms", "serialize", "deserialize"];

/**
 * True for parts of Apple's new camera (iOS 27), which yahka does not offer, so the settings page must not show them.
 */
const isModernCameraPart = (uuid: string): boolean => uuid.startsWith("000080");

export interface IHAPServiceDefinition {
    type: string;
    characteristics: IDictionary<IHAPCharacteristicDefinition>;
}

export interface IHAPCharacteristicDefinition {
    uuid: string;
    name: string;
    displayName: string;
    optional: boolean;
    properties: IHAPCharacteristicProperties;
}

export interface IHAPCharacteristicProperties {
    [key: string]: any;
}

export interface IServiceDictionary {
    services: IDictionary<IHAPServiceDefinition>;
    characteristics: IDictionary<IHAPCharacteristicDefinition>;
}

/**
 * Collects all services and characteristics for the settings page, which cannot load HAP in the browser. Call
 * `importHAPCommunityTypesAndFixes()` first to include the community types.
 */
export function generateMetaDataDictionary(): IServiceDictionary {
    const availableServices = Object.keys(Service);
    const availableCharacteristics = Object.keys(Characteristic);

    const services = buildServiceDictionary(availableServices, availableCharacteristics);
    const characteristics = buildCharacteristicDictionary(availableCharacteristics);
    return {
        services,
        characteristics,
    };
}

function createCharacteristicDescriber(
    name: string,
    optional: boolean,
    char: Characteristic,
): IHAPCharacteristicDefinition {
    // how HAP handles the value internally, nothing a user can set
    const { transient: _transient, sensitive: _sensitive, ...properties } = char.props;
    return {
        uuid: char?.UUID,
        name: name,
        displayName: char?.displayName,
        optional: optional,
        properties,
    };
}

function buildServiceDictionary(
    availableServices: string[],
    availableCharacteristics: string[],
): IDictionary<IHAPServiceDefinition> {
    const serviceDictionary: IDictionary<IHAPServiceDefinition> = {};
    const serviceExclusionList = ["super_", "serialize", "deserialize"];
    const charDictionary: Record<string, string> = {};

    for (const charName of availableCharacteristics) {
        if (characteristicExclusionList.includes(charName)) {
            continue;
        }
        // only the instances of community characteristics know their UUID; of two names with one UUID the last one wins
        const charClass = (Characteristic as unknown as TCharacteristicRegistry)[charName];
        const uuid = charClass.UUID ?? new charClass().UUID;
        if (!isModernCameraPart(uuid)) {
            charDictionary[uuid] = charName;
        }
    }

    for (const serviceName of availableServices) {
        if (serviceExclusionList.includes(serviceName)) {
            continue;
        }

        const serviceDescriptor: IHAPServiceDefinition = {
            type: serviceName,
            characteristics: {},
        };

        const serviceInstance = new (Service as unknown as TServiceRegistry)[serviceName]("", "");
        if (isModernCameraPart(serviceInstance.UUID)) {
            continue;
        }
        for (const char of serviceInstance.characteristics) {
            const charName = charDictionary[char.UUID];
            if (charName === undefined) {
                continue;
            }

            serviceDescriptor.characteristics[charName] = createCharacteristicDescriber(charName, false, char);
        }

        for (const char of serviceInstance.optionalCharacteristics) {
            const charName = charDictionary[char.UUID];
            if (charName === undefined) {
                continue;
            }

            serviceDescriptor.characteristics[charName] = createCharacteristicDescriber(charName, true, char);
        }

        serviceDictionary[serviceName] = serviceDescriptor;
    }

    return serviceDictionary;
}

function buildCharacteristicDictionary(availableCharacteristics: string[]): IDictionary<IHAPCharacteristicDefinition> {
    const characteristicDictionary: IDictionary<IHAPCharacteristicDefinition> = {};
    for (const charName of availableCharacteristics) {
        if (characteristicExclusionList.includes(charName)) {
            continue;
        }

        const charInstance = new (Characteristic as unknown as TCharacteristicRegistry)[charName]();
        if (isModernCameraPart(charInstance.UUID)) {
            continue;
        }
        characteristicDictionary[charName] = createCharacteristicDescriber(charName, true, charInstance);
    }
    return characteristicDictionary;
}

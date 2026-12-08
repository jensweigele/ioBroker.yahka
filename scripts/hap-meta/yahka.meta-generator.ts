import { Characteristic, Service } from "@homebridge/hap-nodejs";
import { importHAPCommunityTypesAndFixes } from "../../src/yahka.community.types";
import { IDictionary } from "../../src/shared/yahka.configuration";

export interface IHAPCharacteristicProperties {
    [key: string]: any;
}

export interface IHAPCharacteristicDefinition {
    uuid: string;
    name: string;
    displayName: string;
    optional: boolean;
    properties: IHAPCharacteristicProperties;
}

export interface IHAPServiceDefinition {
    type: string;
    characteristics: IDictionary<IHAPCharacteristicDefinition>;
}

interface IServiceDictionary {
    services: IDictionary<IHAPServiceDefinition>;
    characteristics: IDictionary<IHAPCharacteristicDefinition>;
}

importHAPCommunityTypesAndFixes();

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
    return {
        uuid: char?.UUID,
        name,
        displayName: char?.displayName,
        optional,
        properties: char?.props,
    };
}

function buildServiceDictionary(
    availableServices: string[],
    availableCharacteristics: string[],
): IDictionary<IHAPServiceDefinition> {
    const serviceDictionary: IDictionary<IHAPServiceDefinition> = {};
    const serviceExclusionList = ["super_", "serialize", "deserialize"];
    const charDictionary: IDictionary<string> = {};

    for (const charName of availableCharacteristics) {
        if (charName === "super_") {
            continue;
        }
        charDictionary[Characteristic[charName].UUID] = charName;
    }

    for (const serviceName of availableServices) {
        if (serviceExclusionList.includes(serviceName)) {
            continue;
        }

        const serviceDescriptor: IHAPServiceDefinition = {
            type: serviceName,
            characteristics: {},
        };

        const serviceInstance = new Service[serviceName]("", "");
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
    const characteristicExclusionList = ["super_", "Formats", "Units", "Perms", "serialize", "deserialize"];
    const characteristicDictionary: IDictionary<IHAPCharacteristicDefinition> = {};
    for (const charName of availableCharacteristics) {
        if (characteristicExclusionList.includes(charName)) {
            continue;
        }

        const charInstance = new Characteristic[charName]();
        characteristicDictionary[charName] = createCharacteristicDescriber(charName, true, charInstance);
    }
    return characteristicDictionary;
}

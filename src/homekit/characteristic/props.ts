import type { Characteristic, CharacteristicProps } from "@homebridge/hap-nodejs";
import { CharacteristicEventTypes, CharacteristicWarningType, Perms } from "@homebridge/hap-nodejs";
import type { ILogger } from "../../lib/interfaces";

/**
 * Applies the user's limits and formats to a characteristic. Invalid ones are skipped with a warning, because HAP would
 * throw and the device would be lost.
 */
export function applyProps(
    hapCharacteristic: Characteristic,
    properties: unknown,
    logName: string,
    logger: ILogger,
): void {
    if (properties === null || typeof properties !== "object" || Array.isArray(properties)) {
        if (!(Array.isArray(properties) && properties.length === 0)) {
            logger.warn(`${logName} the properties are not an object and are ignored`);
        }
        return;
    }
    const props = usableProps(hapCharacteristic, properties, logName, logger);
    const snapshot = { ...hapCharacteristic.props };
    // HAP reports invalid props through the characteristic warning event; nobody listens yet (the service is not
    // attached to the accessory), so the warning would be lost
    const onWarning = (type: CharacteristicWarningType, message: string): void => {
        const text = `${logName} HAP: ${message}`;
        // HAP's own debug messages: after setProps it moves the current (default) value into the new range and reports
        // that as such, e.g. "value 0 is not contained in valid values array"
        if (type === CharacteristicWarningType.DEBUG_MESSAGE) {
            logger.debug(text);
            return;
        }
        logger.warn(text);
    };
    hapCharacteristic.on(CharacteristicEventTypes.CHARACTERISTIC_WARNING, onWarning);
    try {
        hapCharacteristic.setProps(props);
    } catch (e) {
        logger.warn(
            `${logName} the properties ${JSON.stringify(properties)} were rejected by HAP and are ignored: ${e instanceof Error ? e.message : String(e)}`,
        );
        hapCharacteristic.props = snapshot;
    } finally {
        hapCharacteristic.removeListener(CharacteristicEventTypes.CHARACTERISTIC_WARNING, onWarning);
    }
}

/** Leaves out properties that would make HAP throw. */
function usableProps(
    hapCharacteristic: Characteristic,
    properties: Partial<CharacteristicProps>,
    logName: string,
    logger: ILogger,
): Partial<CharacteristicProps> {
    const props = { ...properties };
    // the effective range: what the user supplies, else what the characteristic has
    const minValue = props.minValue ?? hapCharacteristic.props.minValue;
    const maxValue = props.maxValue ?? hapCharacteristic.props.maxValue;
    if (typeof minValue === "number" && typeof maxValue === "number" && minValue > maxValue) {
        logger.warn(
            `${logName} invalid properties: minValue ${minValue} is greater than maxValue ${maxValue}; minValue and maxValue are ignored`,
        );
        delete props.minValue;
        delete props.maxValue;
    }
    if (Array.isArray(props.validValues) && props.validValues.length === 0) {
        logger.warn(`${logName} invalid properties: validValues is empty and is ignored`);
        delete props.validValues;
    }
    // HAP leaves a bridged accessory with such permissions out of what it serves, and HomeKit would forget it
    if (props.perms && !isUsablePerms(props.perms)) {
        logger.warn(
            `${logName} invalid properties: these permissions are not valid and are ignored: ${JSON.stringify(props.perms)}`,
        );
        delete props.perms;
    }
    return props;
}

function isUsablePerms(perms: unknown): boolean {
    const valid: unknown[] = Object.values(Perms);
    return Array.isArray(perms) && perms.length > 0 && perms.every(permission => valid.includes(permission));
}

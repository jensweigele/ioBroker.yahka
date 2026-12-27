import { Characteristic, Service } from "@homebridge/hap-nodejs";
import { isConstantInOutFunction } from "../../functions/register";
import { logFirst } from "../../lib/log-first";
import { isDeviceNameOrContinuation, withFolderNames } from "../../shared/config/homekit-name";
import { sanitizeHapName } from "../compliance";
import { describeInvalid, isUsableHapValue } from "../hap-values";
import type { IFolderNaming } from "../service-names";
import type { ICharacteristicContext } from "./context";

/** What happens to a converted value before HomeKit gets it. */
export interface IHomeKitValues {
    /** true when the value must not reach HomeKit; logged once per characteristic */
    rejectInvalid(hkValue: any, where: string): boolean;
    asHomeKitName(value: any): any;
}

/** True for names and device information: HomeKit must never get them empty, so they keep their last value. */
export function keepsValueOnFailure(hapService: Service, hapCharacteristic: Characteristic): boolean {
    return hapCharacteristic.UUID === Characteristic.Name.UUID || hapService.UUID === Service.AccessoryInformation.UUID;
}

/** Last check before a value goes to HomeKit: refuses unusable values and corrects names. */
export function createHomeKitValues(
    { logger, hapCharacteristic, config, logName }: ICharacteristicContext,
    naming?: IFolderNaming,
): IHomeKitValues {
    // an undefined/null/NaN value (state missing, no map match, scale of an empty state) is not forwarded:
    // HAP 2.3 would warn and replace it (a boolean by false). The last valid value stays.
    const logInvalid = logFirst(logger, "info", "; further occurrences are logged at debug level");
    const rejectInvalid = (hkValue: any, where: string): boolean => {
        if (isUsableHapValue(hkValue)) {
            return false;
        }
        const text = `${logName} ${where}: the value ${describeInvalid(hkValue)} is not valid for HomeKit and is ignored (keeping the last valid value)`;
        logInvalid(text);
        return true;
    };

    const isNameCharacteristic =
        hapCharacteristic.UUID === Characteristic.Name.UUID ||
        hapCharacteristic.UUID === Characteristic.ConfiguredName.UUID;
    // a constant Name named like the device gets the folders; one from a live state never does
    const folders =
        hapCharacteristic.UUID === Characteristic.Name.UUID && isConstantInOutFunction(config.inOutFunction)
            ? naming
            : undefined;
    const asHomeKitName = (value: any): any => {
        // a constant like "12" arrives as a number
        if (
            folders &&
            (typeof value === "string" || typeof value === "number") &&
            isDeviceNameOrContinuation(String(value), folders.deviceName)
        ) {
            return withFolderNames(folders.groupString, String(value));
        }
        return isNameCharacteristic && typeof value === "string" ? sanitizeHapName(value) : value;
    };
    return { rejectInvalid, asHomeKitName };
}

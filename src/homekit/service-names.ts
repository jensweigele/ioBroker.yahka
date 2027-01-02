import { Characteristic, Service } from "@homebridge/hap-nodejs";
import { isConstantInOutFunction } from "../functions/register";
import type { ILogger } from "../lib/interfaces";
import { isDeviceNameOrContinuation, withFolderNames } from "../shared/config/homekit-name";
import type { Configuration } from "../shared/config/types";
import { sanitizeHapName } from "./compliance";

/** What is needed to put the folder in front of the names of a device. */
export interface IFolderNaming {
    groupString: unknown;
    deviceName: string;
}

/** Replaces a name the Home app would not accept. */
export function correctName(
    nameCharacteristic: Characteristic | undefined,
    report: (current: string, sanitized: string) => void,
): void {
    const current = nameCharacteristic?.value;
    if (typeof current !== "string") {
        return;
    }
    const sanitized = sanitizeHapName(current);
    if (sanitized !== current) {
        report(current, sanitized);
        nameCharacteristic?.updateValue(sanitized);
    }
}

/** Corrects the name of a service for the Home app. `displayName` stays, because the links between services use it. */
export function sanitizeServiceName(hapService: Service, accessoryName: string, logger: ILogger): void {
    if (!hapService.testCharacteristic(Characteristic.Name)) {
        return;
    }
    correctName(hapService.getCharacteristic(Characteristic.Name), (current, sanitized) =>
        logger.info(
            `[${accessoryName}] the name "${current}" of service ${hapService.displayName} is not a valid HomeKit name; HomeKit is told "${sanitized}"`,
        ),
    );
}

/**
 * Puts the folder in front of the service name, for example "Kitchen / Light", if the user switched that on. Names that
 * come from a state are left alone.
 */
export function addFolderNames(
    hapService: Service,
    serviceConfig: Configuration.IServiceConfig,
    naming: IFolderNaming,
): void {
    // a stored service may lack the array, and an entry may be empty
    const characteristics = Array.isArray(serviceConfig.characteristics) ? serviceConfig.characteristics : [];
    const live = characteristics.some(
        c => c?.enabled && c.name === "Name" && !isConstantInOutFunction(c.inOutFunction),
    );
    if (
        live ||
        hapService.UUID === Service.AccessoryInformation.UUID ||
        !isDeviceNameOrContinuation(hapService.displayName, naming.deviceName)
    ) {
        return;
    }
    hapService
        .getCharacteristic(Characteristic.Name)
        .updateValue(withFolderNames(naming.groupString, hapService.displayName));
}

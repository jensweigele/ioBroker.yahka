import type { Accessory } from "@homebridge/hap-nodejs";
import { Characteristic, Service } from "@homebridge/hap-nodejs";
import type { ILogger } from "../lib/interfaces";
import { correctName } from "./service-names";

/** What the user entered about the device. */
export interface IAccessoryInformation {
    manufacturer?: string;
    model?: string;
    serial?: string;
    firmware?: string;
}

/** Fills in what the Home app shows in the details of a device: manufacturer, model, serial number and firmware. */
export function setAccessoryInformation(
    accessory: Accessory,
    config: IAccessoryInformation,
    defaultFirmware?: string,
): void {
    // every accessory has its information service
    const infoService = accessory.getService(Service.AccessoryInformation) as Service;
    infoService.setCharacteristic(Characteristic.Manufacturer, config.manufacturer || "not configured");
    infoService.setCharacteristic(Characteristic.Model, config.model || "not configured");
    infoService.setCharacteristic(Characteristic.SerialNumber, config.serial || "not configured");
    const firmware = config.firmware !== undefined && config.firmware !== "" ? config.firmware : defaultFirmware;
    if (firmware !== undefined) {
        infoService.setCharacteristic(Characteristic.FirmwareRevision, firmware);
    }
}

/**
 * Corrects names the Home app would not accept, because such a device might not be added or respond. Only the shown
 * name changes, never the identity.
 */
export function sanitizeAccessoryName(accessory: Accessory, logger: ILogger): void {
    correctName(
        accessory.getService(Service.AccessoryInformation)?.getCharacteristic(Characteristic.Name),
        (current, sanitized) =>
            logger.info(
                `the name "${current}" is not a valid HomeKit name; HomeKit is told "${sanitized}" (the identity of the accessory is unchanged)`,
            ),
    );
}
